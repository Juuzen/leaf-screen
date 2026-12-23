import { beforeEach, describe, expect, it } from 'vitest'

import { createBattleStore, type BattleStore } from '@/app/store'
import {
  combatantFromUnit,
  createCombatant,
  createEmptyBattle,
  type Character,
  type Unit,
} from '@/domain'

import { defaultOutcomes } from './proposal'
import {
  COMPANION_VERSION,
  parseMasterMessage,
  type MasterMessage,
  type PhoneRequest,
  type View,
} from './protocol'
import { openRoom, type Room, type RoomTransport } from './room'
import { sampleUnits } from './samples'

function fakeTransport() {
  let listener: Parameters<RoomTransport['subscribe']>[0] | null = null
  const inbox = new Map<string, MasterMessage[]>()
  return {
    raw: [] as string[],
    transport: {
      send(peer: string, text: string) {
        sent.push(text)
        const m = parseMasterMessage(text)
        if (!m) throw new Error(`Invalid message ${text}`)
        inbox.set(peer, [...(inbox.get(peer) ?? []), m])
      },
      subscribe(l) {
        listener = l
        return () => {
          listener = null
        }
      },
    } satisfies RoomTransport,
    say: (peer: string, m: PhoneRequest) =>
      listener?.onMessage(peer, JSON.stringify({ v: COMPANION_VERSION, ...m })),
    raws: (peer: string, text: string) => listener?.onMessage(peer, text),
    leave: (peer: string) => listener?.onClose(peer),
    last: (peer: string) => inbox.get(peer)?.at(-1),
    view: (peer: string) => inbox.get(peer)?.findLast((m): m is View => m.type === 'VIEW') as View,
  }
}
let sent: string[] = []

const TOKEN_A = 'a'.repeat(20)
const TOKEN_B = 'b'.repeat(20)
/** Faces of a d8 then a d8 (the sword: DEX + MIG). */
const faces = (...values: number[]) => {
  const queue = values.map((x) => (x - 1) / 8)
  return () => queue.shift() ?? 0
}

describe('the room', () => {
  let units: Unit[]
  let battle: BattleStore
  let phones: ReturnType<typeof fakeTransport>
  let room: Room
  let saved: Map<string, string>
  let dice: number[]
  const memory = () => ({
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
  })

  const open = () => {
    const roll = faces(...dice)
    room = openRoom({
      transport: phones.transport,
      battleStore: battle,
      storage: memory(),
      random: roll,
      changeCharacter: async (id, change) => {
        units = units.map((u) =>
          u.id === id && u.character ? { ...u, character: change(u.character as Character) } : u,
        )
        room.setUnits(units)
      },
    })
    room.setUnits(units)
  }
  const hero = () => units[0] as Unit
  const sword = () => hero().abilities[0]!.id
  const fire = () => hero().abilities[1]!.id
  const enemy = (id: string) => battle.getState().battle.combatants.find((c) => c.id === id)!
  const join = () => {
    phones.say('p1', { type: 'HELLO', token: TOKEN_A })
    phones.say('p1', { type: 'CLAIM', unitId: hero().id })
  }
  const strike = (targetIds = ['g1'], abilityId = sword(), requestId = 'r1') =>
    phones.say('p1', { type: 'INTENT', requestId, abilityId, targetIds })
  const mine = () => phones.view('p1').proposals.at(-1)!

  beforeEach(() => {
    sent = []
    saved = new Map()
    dice = [3, 7]
    units = sampleUnits()
    units[0] = { ...hero(), notes: 'SEGRETO DEL GM' }
    battle = createBattleStore({ storage: null })
    phones = fakeTransport()
    battle.setState({
      battle: {
        ...createEmptyBattle(),
        phase: 'active',
        combatants: [
          createCombatant(combatantFromUnit(hero(), 'h')),
          createCombatant({ id: 'g1', name: 'Goblin 1', side: 'enemy', maxHp: 137, maxMp: 91 }),
          createCombatant({ id: 'g2', name: 'Goblin 2', side: 'enemy', maxHp: 30 }),
        ],
      },
    })
    open()
  })

  it('gives a character to one phone at a time, until the GM frees it', () => {
    join()
    phones.say('p2', { type: 'HELLO', token: TOKEN_B })
    phones.say('p2', { type: 'CLAIM', unitId: hero().id })
    expect(phones.last('p2')).toMatchObject({ type: 'NOTICE', code: 'taken' })
    expect(phones.view('p2').sheet).toBeNull()

    room.release(hero().id)
    phones.say('p2', { type: 'CLAIM', unitId: hero().id })
    expect(phones.view('p2').sheet?.name).toBe('Asteria')
    expect(phones.view('p1').sheet).toBeNull()
  })

  it('knows a phone that comes back', () => {
    join()
    phones.leave('p1')
    expect(room.store.getState().connected).toEqual([])
    phones.say('p9', { type: 'HELLO', token: TOKEN_A })
    expect(phones.view('p9').sheet?.name).toBe('Asteria')
  })

  it('never sends the GM notes nor the numbers of an enemy that is not revealed', () => {
    join()
    strike()
    expect(sent.join()).not.toContain('SEGRETO DEL GM')
    expect(sent.join()).not.toContain('"max":137')
    battle.getState().dispatch({ type: 'SET_REVEAL_STATS', id: 'g1', reveal: true })
    expect(phones.view('p1').field.find((c) => c.id === 'g1')?.hp).toEqual({ value: 137, max: 137 })
  })

  it('hides the field while there is no battle', () => {
    battle.setState({ battle: { ...battle.getState().battle, phase: 'idle' } })
    join()
    expect(phones.view('p1').field).toEqual([])
    strike()
    expect(phones.last('p1')).toMatchObject({ code: 'notNow' })
  })

  it('goes from the intention to the damage, through the GM', async () => {
    join()
    strike()
    expect(mine()).toMatchObject({ status: 'rolled', amount: 13 }) // High Roll 7 + 6
    phones.say('p1', { type: 'SUBMIT', proposalId: mine().id })
    expect(mine().status).toBe('pending')
    expect(enemy('g1').hp).toBe(137)

    const problem = await room.approve(mine().id, defaultOutcomes(mine()))
    expect(problem).toBeNull()
    expect(enemy('g1').hp).toBe(124)
    expect(mine().status).toBe('approved')
  })

  it('lets the GM have the last word on each target', async () => {
    dice = [3, 7]
    join()
    strike(['g1', 'g2'], fire())
    const p = mine()
    const amount = p.amount as number
    phones.say('p1', { type: 'SUBMIT', proposalId: p.id })
    const [first, second] = defaultOutcomes(p)
    await room.approve(p.id, [
      { ...first!, affinity: 'resistant' },
      { ...second!, missed: true },
    ])
    expect(enemy('g1').hp).toBe(137 - Math.floor(amount / 2))
    expect(enemy('g2').hp).toBe(30)
    expect(enemy('h').mp).toBe(45 - 20)
  })

  it('spends a Fabula Point to roll again or to call a bond, once each tap', async () => {
    room.stop()
    dice = [2, 3, 8]
    open()
    join()
    strike()
    phones.say('p1', { type: 'TRAIT', proposalId: mine().id, dice: [0] })
    phones.say('p1', { type: 'TRAIT', proposalId: mine().id, dice: [0] })
    await Promise.resolve()
    await Promise.resolve()
    expect(mine().roll?.dice.map((d) => d.value)).toEqual([8, 3])
    expect(phones.view('p1').sheet?.character?.fabulaPoints).toBe(2)

    phones.say('p1', { type: 'BOND', proposalId: mine().id, bond: 0 })
    await Promise.resolve()
    await Promise.resolve()
    expect(mine().roll?.bond).toBe(2)
    expect(phones.view('p1').sheet?.character?.fabulaPoints).toBe(1)
  })

  it('misses everyone on a fumble, and pays all the same', async () => {
    room.stop()
    dice = [1, 1]
    open()
    join()
    strike(['g2'], fire())
    phones.say('p1', { type: 'TRAIT', proposalId: mine().id, dice: [0] })
    expect(phones.last('p1')).toMatchObject({ code: 'cannotInvoke' })
    phones.say('p1', { type: 'SUBMIT', proposalId: mine().id })
    await room.approve(mine().id, defaultOutcomes(mine()))
    expect(enemy('g2').hp).toBe(30)
    expect(enemy('h').mp).toBe(35)
  })

  it('rolls once for a request sent twice, and only one roll at a time', () => {
    join()
    strike()
    const first = mine()
    strike()
    expect(phones.view('p1').proposals).toEqual([first])
    strike(['g1'], sword(), 'r2')
    expect(phones.last('p1')).toMatchObject({ code: 'busy' })
  })

  it('checks a proposal again when the GM approves it', async () => {
    join()
    strike(['g1'], fire())
    phones.say('p1', { type: 'SUBMIT', proposalId: mine().id })
    const p = mine()
    battle.getState().dispatch({ type: 'SET_MP', id: 'h', mp: 3 })
    expect(await room.approve(p.id, defaultOutcomes(p))).toBe('notEnoughMp')
    battle.getState().dispatch({ type: 'SET_MP', id: 'h', mp: 45 })
    battle.getState().dispatch({ type: 'REMOVE_COMBATANT', id: 'g1' })
    expect(await room.approve(p.id, defaultOutcomes(p))).toBe('targetGone')
    expect(mine().status).toBe('pending')
  })

  it('plays an ability that changes no number: the rest is up to the GM', async () => {
    join()
    strike(['h'], hero().abilities[2]!.id)
    const p = mine()
    expect(p).toMatchObject({ status: 'pending', roll: null, amount: null })
    expect(await room.approve(p.id, defaultOutcomes(p))).toBeNull()
    expect(enemy('h').mp).toBe(35)
  })

  it('resolves an ability of several blows, even on the same target', async () => {
    units = units.map((u, i) =>
      i === 0
        ? { ...u, abilities: u.abilities.map((a, n) => (n === 0 ? { ...a, iterations: 3 } : a)) }
        : u,
    )
    room.setUnits(units)
    join()
    strike(['g1', 'g1'])
    expect(phones.last('p1')).toMatchObject({ code: 'badTargets' })
    strike(['g1', 'g1', 'g2'], sword(), 'r2')
    const p = mine()
    phones.say('p1', { type: 'SUBMIT', proposalId: p.id })
    await room.approve(p.id, defaultOutcomes(p))
    expect([enemy('g1').hp, enemy('g2').hp]).toEqual([111, 17])
  })

  it('finds characters and requests again after the Master reloads', () => {
    join()
    strike()
    phones.say('p1', { type: 'SUBMIT', proposalId: mine().id })
    room.stop()
    open()
    phones.say('p1', { type: 'HELLO', token: TOKEN_A })
    expect(phones.view('p1').sheet?.name).toBe('Asteria')
    expect(mine().status).toBe('pending')
  })

  it('ignores what it does not understand and what is not yours', () => {
    join()
    const before = sent.length
    phones.raws('p1', 'not json')
    phones.raws('p1', '{"v":1,"type":"INTENT"}')
    phones.raws('p1', '{"v":99,"type":"RELEASE"}')
    expect(sent.length).toBe(before)
    phones.say('p2', { type: 'HELLO', token: TOKEN_B })
    strike()
    const p = mine()
    phones.say('p2', { type: 'SUBMIT', proposalId: p.id })
    expect(phones.last('p2')).toMatchObject({ code: 'notYours' })
    expect(mine().status).toBe('rolled')
  })
})
