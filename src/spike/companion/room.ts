import { z } from 'zod'
import { createStore, type StoreApi } from 'zustand/vanilla'

import type { BattleStore } from '@/app/store'
import {
  amountOf,
  invokeBond,
  invokeTrait,
  rollCheck,
  type Ability,
  type Character,
  type Random,
  type Unit,
} from '@/domain'

import {
  buildProposedAction,
  ipCostOf,
  mpCostOf,
  type Outcome,
  type ProposalProblem,
} from './proposal'
import {
  COMPANION_VERSION,
  parsePhoneMessage,
  ProposalSchema,
  type MasterMessage,
  type Notice,
  type PhoneMessage,
  type Proposal,
} from './protocol'
import { viewFor } from './view'

/** Unlike SyncTransport, it knows whom it talks to: every player gets a view of their own. */
export type RoomTransport = {
  send: (peerId: string, text: string) => void
  subscribe: (listener: {
    onMessage: (peerId: string, text: string) => void
    onClose: (peerId: string) => void
  }) => () => void
}

const SavedRoomSchema = z.object({
  /** Phone token → character. */
  claims: z.record(z.string(), z.string()),
  proposals: z.array(ProposalSchema),
})
export type RoomState = z.infer<typeof SavedRoomSchema> & { connected: string[] }

type Deps = {
  transport: RoomTransport
  battleStore: BattleStore
  /** Changes one character sheet; the new units come back through `setUnits`. */
  changeCharacter: (unitId: string, change: (c: Character) => Character) => Promise<void>
  storage: Pick<Storage, 'getItem' | 'setItem'>
  random?: Random
  now?: () => number
  newId?: () => string
}

const ROOM_KEY = 'leaf-screen.spike-companion'
const KEPT_PROPOSALS = 40

export type Room = {
  store: StoreApi<RoomState>
  setUnits: (units: readonly Unit[]) => void
  /** The GM frees a character, whoever has it. */
  release: (unitId: string) => void
  approve: (proposalId: string, outcomes: readonly Outcome[]) => Promise<ProposalProblem | null>
  reject: (proposalId: string) => void
  stop: () => void
}

/** The Master's side: who plays whom, what they ask for, what the GM still has to answer. */
export function openRoom({
  transport,
  battleStore,
  changeCharacter,
  storage,
  random = Math.random,
  now = Date.now,
  newId = () => crypto.randomUUID(),
}: Deps): Room {
  let units: readonly Unit[] = []
  const peers = new Map<string, string>() // peer → token
  const store = createStore<RoomState>()(() => ({ ...load(storage), connected: [] }))

  const save = (changes: Partial<RoomState>) => {
    store.setState(changes)
    const { claims, proposals } = store.getState()
    storage.setItem(ROOM_KEY, JSON.stringify({ claims, proposals }))
  }
  const send = (peerId: string, message: MasterMessage) =>
    transport.send(peerId, JSON.stringify(message))
  const notice = (peerId: string, code: Notice) =>
    send(peerId, { v: COMPANION_VERSION, type: 'NOTICE', code })

  const lastSent = new Map<string, string>()
  const publish = (only?: string) => {
    const { claims, proposals } = store.getState()
    const { battle } = battleStore.getState()
    const taken = new Set(Object.values(claims))
    for (const [peerId, token] of peers) {
      if (only !== undefined && peerId !== only) continue
      const text = JSON.stringify(
        viewFor(claims[token] ?? null, { units, battle, proposals, taken }),
      )
      if (only === undefined && lastSent.get(peerId) === text) continue
      lastSent.set(peerId, text)
      transport.send(peerId, text)
    }
    const connected = [...new Set([...peers.values()].flatMap((t) => claims[t] ?? []))]
    if (connected.join() !== store.getState().connected.join()) store.setState({ connected })
  }

  const setProposal = (next: Proposal) =>
    save({ proposals: store.getState().proposals.map((p) => (p.id === next.id ? next : p)) })
  const abilityOf = (p: Proposal): Ability | undefined =>
    units.find((u) => u.id === p.unitId)?.abilities.find((a) => a.id === p.abilityId)

  /** Fabula Points being written: a second tap must not spend the same one. */
  const spending = new Set<string>()

  function onIntent(peerId: string, unit: Unit, m: Extract<PhoneMessage, { type: 'INTENT' }>) {
    const { proposals } = store.getState()
    if (proposals.some((p) => p.requestId === m.requestId)) return publish(peerId)
    const { battle } = battleStore.getState()
    const actor = battle.combatants.find((c) => c.unitId === unit.id && c.side === 'ally')
    if (battle.phase !== 'active' || !actor || actor.hp === 0) return notice(peerId, 'notNow')
    // One undecided roll at a time, or a player could keep the best of many.
    if (proposals.some((p) => p.unitId === unit.id && p.status === 'rolled'))
      return notice(peerId, 'busy')

    const ability = unit.abilities.find((a) => a.id === m.abilityId)
    const rules = ability?.rules
    if (!ability || !rules || !unit.character) return notice(peerId, 'notNow')
    const right =
      m.targetIds.every((id) => battle.combatants.some((c) => c.id === id)) &&
      (ability.iterations === null
        ? new Set(m.targetIds).size === m.targetIds.length && m.targetIds.length <= rules.maxTargets
        : m.targetIds.length === ability.iterations)
    if (!right) return notice(peerId, 'badTargets')
    const count = m.targetIds.length
    if (mpCostOf(ability, count) > actor.mp || ipCostOf(ability, count) > unit.character.ip)
      return notice(peerId, 'notEnough')

    const roll = rules.check
      ? rollCheck(rules.check, unit.character.attributes, actor.statuses, random)
      : null
    const proposal: Proposal = {
      id: newId(),
      requestId: m.requestId,
      unitId: unit.id,
      actorId: actor.id,
      abilityId: ability.id,
      targetIds: m.targetIds,
      roll,
      amount: amountOf(rules, roll),
      // Nothing to change without a check: straight to the GM.
      status: roll ? 'rolled' : 'pending',
      at: now(),
    }
    save({ proposals: [...proposals, proposal].slice(-KEPT_PROPOSALS) })
    publish()
  }

  async function onInvoke(
    peerId: string,
    unit: Unit,
    m: Extract<PhoneMessage, { type: 'TRAIT' | 'BOND' }>,
  ) {
    const p = store.getState().proposals.find((x) => x.id === m.proposalId && x.unitId === unit.id)
    const rules = p && abilityOf(p)?.rules
    if (!p || !rules || p.status !== 'rolled' || !p.roll || !unit.character)
      return notice(peerId, 'cannotInvoke')
    if (unit.character.fabulaPoints < 1) return notice(peerId, 'noFabula')
    if (spending.has(unit.id)) return
    const roll =
      m.type === 'TRAIT'
        ? invokeTrait(p.roll, m.dice, random)
        : invokeBond(p.roll, unit.character.bonds[m.bond]?.feelings.length ?? 0)
    if (!roll) return notice(peerId, 'cannotInvoke')
    spending.add(unit.id)
    try {
      await changeCharacter(unit.id, (c) => ({ ...c, fabulaPoints: c.fabulaPoints - 1 }))
      setProposal({ ...p, roll, amount: amountOf(rules, roll) })
      publish()
    } finally {
      spending.delete(unit.id)
    }
  }

  function onMessage(peerId: string, text: string) {
    const m = parsePhoneMessage(text)
    if (!m) return
    if (m.type === 'PING') return send(peerId, { v: COMPANION_VERSION, type: 'PONG', at: m.at })
    if (m.type === 'HELLO') {
      peers.set(peerId, m.token)
      publish(peerId)
      return publish() // the others need to know nothing, the GM's list does
    }
    const token = peers.get(peerId)
    if (token === undefined) return
    const { claims } = store.getState()
    if (m.type === 'CLAIM') {
      if (!units.some((u) => u.id === m.unitId)) return notice(peerId, 'notNow')
      if (Object.entries(claims).some(([t, unitId]) => unitId === m.unitId && t !== token))
        return notice(peerId, 'taken')
      save({ claims: { ...claims, [token]: m.unitId } })
      return publish()
    }
    if (m.type === 'RELEASE') {
      const { [token]: _, ...others } = claims
      save({ claims: others })
      return publish()
    }
    const unit = units.find((u) => u.id === claims[token])
    if (!unit) return notice(peerId, 'notYours')
    if (m.type === 'INTENT') return onIntent(peerId, unit, m)
    if (m.type === 'SUBMIT') {
      const p = store.getState().proposals.find((x) => x.id === m.proposalId)
      if (p?.unitId !== unit.id) return notice(peerId, 'notYours')
      if (p.status !== 'rolled' || spending.has(unit.id)) return
      setProposal({ ...p, status: 'pending' })
      return publish()
    }
    void onInvoke(peerId, unit, m)
  }

  const stopTransport = transport.subscribe({
    onMessage,
    onClose(peerId) {
      peers.delete(peerId)
      lastSent.delete(peerId)
      publish()
    },
  })
  const stopBattle = battleStore.subscribe((s, before) => {
    if (s.battle !== before.battle) publish()
  })

  return {
    store,
    setUnits(next) {
      units = next
      publish()
    },
    release(unitId) {
      const { claims } = store.getState()
      save({ claims: Object.fromEntries(Object.entries(claims).filter(([, u]) => u !== unitId)) })
      publish()
    },
    async approve(proposalId, outcomes) {
      const p = store.getState().proposals.find((x) => x.id === proposalId)
      const ability = p && abilityOf(p)
      if (!p || !ability || p.status !== 'pending') return 'actorGone'
      const { battle, dispatch } = battleStore.getState()
      const built = buildProposedAction(p, ability, outcomes, battle)
      if (!built.action) return built.problem
      if (!dispatch({ type: 'PERFORM_ACTION', action: built.action }).ok) return 'nothingToDo'
      setProposal({ ...p, status: 'approved' })
      publish()
      const ip = ipCostOf(ability, outcomes.length)
      if (ip > 0) await changeCharacter(p.unitId, (c) => ({ ...c, ip: Math.max(0, c.ip - ip) }))
      return null
    },
    reject(proposalId) {
      const p = store.getState().proposals.find((x) => x.id === proposalId)
      if (!p || (p.status !== 'pending' && p.status !== 'rolled')) return
      setProposal({ ...p, status: 'rejected' })
      publish()
    },
    stop() {
      stopTransport()
      stopBattle()
    },
  }
}

function load(storage: Deps['storage']): z.infer<typeof SavedRoomSchema> {
  try {
    const saved = SavedRoomSchema.safeParse(JSON.parse(storage.getItem(ROOM_KEY) ?? 'null'))
    if (saved.success) return saved.data
  } catch {
    // Not JSON: start afresh.
  }
  return { claims: {}, proposals: [] }
}
