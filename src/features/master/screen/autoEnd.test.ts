import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createBattleStore, type BattleStore } from '@/app/store'
import { DEFAULT_OUTCOMES, type BattleCommand } from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'

import { startAutoEnd, useAutoEndStore } from './autoEnd'

const ANIMATION_MS = 2000

const lyra = { id: 'lyra', name: 'Lyra', side: 'ally', maxHp: 40 } as const
const orc = { id: 'orc', name: 'Orco', side: 'enemy', maxHp: 30 } as const
const wolf = { id: 'wolf', name: 'Lupo', side: 'enemy', maxHp: 30 } as const

let battle: BattleStore
let stop: () => void

const dispatch = (command: BattleCommand) => {
  const result = battle.getState().dispatch(command)
  if (!result.ok) throw new Error(result.error.message)
}
const phase = () => battle.getState().battle.phase
const outcome = () => battle.getState().battle.outcome
const pending = () => useAutoEndStore.getState().pending
const pass = (ms: number) => vi.advanceTimersByTime(ms)
const start = (changes: Parameters<typeof startEncounterCommand>[0] = {}) =>
  dispatch(startEncounterCommand({ combatants: [lyra, orc], ...changes }))
/** An action that takes its targets down, animated; `quick` is a change from the field card. */
const strike = (...ids: string[]) =>
  dispatch({
    type: 'PERFORM_ACTION',
    action: {
      actorId: null,
      name: 'Colpo',
      effect: null,
      soundAssetId: null,
      mpCost: 0,
      targets: ids.map((id) => ({
        id,
        change: { kind: 'damage', amount: 99 },
        addStatuses: [],
        removeStatuses: [],
      })),
    },
  })
const quick = (id: string) => dispatch({ type: 'DAMAGE', id, amount: 99 })

beforeEach(() => {
  vi.useFakeTimers()
  battle = createBattleStore({ storage: null })
  stop = startAutoEnd({
    battleStore: battle,
    sequenceMs: ({ events }) => (events[0]?.type === 'ACTION_PERFORMED' ? ANIMATION_MS : 0),
  })
})
afterEach(() => {
  stop()
  useAutoEndStore.setState({ pending: null, held: false })
  vi.useRealTimers()
})

describe('a battle that ends by itself', () => {
  it('waits for the last animation, then for the time set', () => {
    start()
    strike('orc')
    expect(pending()).toEqual({ kind: 'victory', at: Date.now() + 5000 })
    pass(4999)
    expect(phase()).toBe('active')
    pass(1)
    expect(outcome()).toEqual({ kind: 'victory', text: '' })
    expect(pending()).toBeNull()
  })

  it('takes the words and the time of its ending', () => {
    const defeat = { ...DEFAULT_OUTCOMES.defeat, text: 'Il villaggio brucia', delaySeconds: 0 }
    start({ outcomes: { ...DEFAULT_OUTCOMES, defeat } })
    quick('lyra')
    pass(0)
    expect(outcome()).toEqual({ kind: 'defeat', text: 'Il villaggio brucia' })
  })

  it('actions wait for each other on the player screen, and so does the ending', () => {
    start({ combatants: [lyra, orc, wolf] })
    strike('wolf')
    strike('orc')
    pass(6999)
    expect(phase()).toBe('active')
    pass(1)
    expect(phase()).toBe('ended')
  })

  it('one more action puts it off, a change nobody sees does not', () => {
    start({ combatants: [lyra, orc] })
    quick('orc')
    pass(1000)
    dispatch({ type: 'SET_PRESENTATION', changes: { revealAllEnemyStats: true } })
    expect(pending()?.at).toBe(Date.now() + 2000)
    strike('orc')
    pass(4999)
    expect(phase()).toBe('active')
    pass(1)
    expect(phase()).toBe('ended')
  })

  it('goes on with a reinforcement, a heal, or the word of the GM', () => {
    const calls: BattleCommand[] = [
      { type: 'DEPLOY', combatants: [wolf] },
      { type: 'HEAL', id: 'orc', amount: 1 },
      { type: 'SET_AUTO_END', kind: 'victory', auto: false },
    ]
    for (const command of calls) {
      start()
      quick('orc')
      pass(1000)
      dispatch(command)
      expect(pending()).toBeNull()
      pass(60_000)
      expect(phase()).toBe('active')
      dispatch({ type: 'END_ENCOUNTER' })
    }
  })

  it('waits for the GM when it is off, or while the GM is choosing an ending', () => {
    const victory = { ...DEFAULT_OUTCOMES.victory, auto: false }
    start({ outcomes: { ...DEFAULT_OUTCOMES, victory } })
    quick('orc')
    pass(60_000)
    expect(phase()).toBe('active')
    dispatch({ type: 'END_ENCOUNTER' })

    start()
    quick('orc')
    pass(2000)
    useAutoEndStore.setState({ held: true })
    pass(60_000)
    expect(phase()).toBe('active')
    // From the top, once the choice is given up.
    useAutoEndStore.setState({ held: false })
    pass(2999)
    expect(phase()).toBe('active')
    pass(1)
    expect(phase()).toBe('ended')
  })

  it('does not end one that begins with the party already down', () => {
    const down = { ...lyra, hp: 0 }
    start({ combatants: [down, orc] })
    pass(60_000)
    expect(phase()).toBe('active')
    dispatch({ type: 'END_ENCOUNTER' })

    const intro = { assetId: 'horn', volume: 100, fadeSeconds: 0, durationSeconds: 8 }
    start({ combatants: [down, orc], intro })
    dispatch({ type: 'END_INTRO' })
    pass(60_000)
    expect(phase()).toBe('active')
  })

  it('does not end again a battle the GM resumed, until a side falls again', () => {
    start()
    quick('orc')
    pass(3000)
    dispatch({ type: 'RESUME_BATTLE' })
    pass(60_000)
    expect(phase()).toBe('active')

    dispatch({ type: 'HEAL', id: 'orc', amount: 5 })
    quick('orc')
    pass(3000)
    expect(phase()).toBe('ended')
  })

  it('is a defeat when both sides fall together', () => {
    start()
    strike('orc', 'lyra')
    pass(5000)
    expect(outcome()?.kind).toBe('defeat')
  })
})
