import { useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent } from 'react'
import { create } from 'zustand'

import { useCustomEffects } from '@/app/library/assetHooks'
import { battleStore as defaultBattleStore, type BattleChange, type BattleStore } from '@/app/store'
import { autoOutcome, type SideOutcome } from '@/domain'
import { sequenceMs } from '@/features/display'

type AutoEnd = {
  /** The ending on its way, and when it comes (epoch ms). */
  pending: { kind: SideOutcome; at: number } | null
  /** The GM is choosing how to end the battle: the ending waits. */
  held: boolean
}
export const useAutoEndStore = create<AutoEnd>(() => ({ pending: null, held: false }))

type Deps = {
  battleStore?: BattleStore
  /** How long the players see a change played. */
  sequenceMs: (change: BattleChange) => number
}

/**
 * Ends a battle once a whole side is down, a little after the players have seen it happen. Only
 * a side that falls while fighting counts: a party that comes in already down, a battle resumed
 * or a reload leave the ending to the GM. The Display never answers back, so the Master works
 * out by itself how long the animations take. Returns the stop.
 */
export function startAutoEnd({
  battleStore = defaultBattleStore,
  sequenceMs: lengthOf,
}: Deps): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let before = battleStore.getState().battle
  /** When the last animation sent so far is over: they play one after the other. */
  let busyUntil = 0

  const cancel = () => {
    clearTimeout(timer)
    if (useAutoEndStore.getState().pending) useAutoEndStore.setState({ pending: null })
  }
  const schedule = (kind: SideOutcome) => {
    clearTimeout(timer)
    const { outcomes } = battleStore.getState().battle
    const at = Math.max(Date.now(), busyUntil) + outcomes[kind].delaySeconds * 1000
    useAutoEndStore.setState({ pending: { kind, at } })
    if (useAutoEndStore.getState().held) return
    timer = setTimeout(() => {
      const outcome = { kind, text: '' }
      battleStore.getState().dispatch({ type: 'END_BATTLE', outcome, now: Date.now() })
    }, at - Date.now())
  }

  const stopChanges = battleStore.changes.subscribe((change) => {
    const playing = lengthOf(change)
    busyUntil = Math.max(Date.now(), busyUntil) + playing
    const previous = before
    before = change.state
    const kind = autoOutcome(change.state)
    if (!kind) cancel()
    else if (previous.phase === 'active' && kind !== autoOutcome(previous)) schedule(kind)
    else if (playing > 0 && useAutoEndStore.getState().pending) schedule(kind)
  })
  const stopHeld = useAutoEndStore.subscribe(({ held, pending }, previous) => {
    if (held === previous.held || !pending) return
    if (held) clearTimeout(timer)
    else schedule(pending.kind)
  })
  return () => {
    stopChanges()
    stopHeld()
    cancel()
  }
}

/** Runs while the Master is open, whatever the page. */
export function useAutoEnd(): void {
  const made = useCustomEffects()
  const still = useReducedMotion() ?? false
  const lengthOf = useEffectEvent(({ state, events }: BattleChange) =>
    still ? 0 : sequenceMs(events, state, new Map(made?.map((e) => [e.id, e]))),
  )
  useEffect(() => startAutoEnd({ sequenceMs: (change) => lengthOf(change) }), [])
}
