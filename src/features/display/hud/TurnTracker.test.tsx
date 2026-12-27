import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  applyCommand,
  createCombatant,
  createEmptyBattle,
  type BattleCommand,
  type BattleState,
} from '@/domain'

import { BattleScene } from '../scene/BattleScene'
import { FULL_ROUND_MS } from './TurnTracker'

const run = (state: BattleState, ...commands: BattleCommand[]): BattleState =>
  commands.reduce((s, command) => {
    const result = applyCommand(s, command)
    if (!result.ok) throw new Error(result.error.message)
    return result.state
  }, state)

const active: BattleState = {
  ...createEmptyBattle(),
  phase: 'active',
  combatants: [
    createCombatant({ id: 'lyra', name: 'Lyra', side: 'ally', maxHp: 40 }),
    createCombatant({ id: 'wyrm', name: 'Viverna', side: 'enemy', maxHp: 90, turns: 2 }),
  ],
}
const battle = run(active, { type: 'SET_INITIATIVE', first: 'ally' })
const turn = (id: string): BattleCommand => ({ type: 'TAKE_TURN', id })

const tracker = () => screen.queryByRole('list', { name: 'Ordine dei turni' })
const slots = () => within(tracker()!).getAllByRole('listitem')
const labels = () => slots().map((li) => li.getAttribute('aria-label'))

describe('TurnTracker', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('shows whose turn it is, and who has acted', () => {
    const { rerender } = render(<BattleScene battle={battle} />)
    expect(slots().map((li) => li.textContent)).toEqual(['P', 'N', 'N'])
    expect(labels()).toEqual(['Tocca al party', 'Nemici', 'Nemici'])
    expect(slots()[0]).toHaveAttribute('aria-current', 'step')

    rerender(<BattleScene battle={run(battle, turn('lyra'))} />)
    expect(labels()).toEqual(['Lyra ha agito', 'Tocca ai nemici', 'Nemici'])
  })

  it('is there only with an initiative, in a battle in progress', () => {
    const { rerender } = render(<BattleScene battle={active} />)
    expect(tracker()).toBeNull()
    const ended = run(battle, {
      type: 'END_BATTLE',
      outcome: { kind: 'victory', text: '' },
      now: 0,
    })
    rerender(<BattleScene battle={ended} />)
    expect(tracker()).toBeNull()
  })

  it('keeps the full round up for a moment before the next one', () => {
    const almost = run(battle, turn('lyra'), turn('wyrm'))
    const { rerender } = render(<BattleScene battle={almost} />)
    rerender(<BattleScene battle={run(almost, turn('wyrm'))} />)
    expect(labels()).toEqual(['Lyra ha agito', 'Viverna ha agito', 'Viverna ha agito'])
    act(() => vi.advanceTimersByTime(FULL_ROUND_MS))
    expect(labels()).toEqual(['Tocca al party', 'Nemici', 'Nemici'])
  })

  it('keeps the place of somebody who has left', () => {
    const left = run(battle, turn('lyra'), { type: 'REMOVE_COMBATANT', id: 'lyra' })
    render(<BattleScene battle={left} />)
    expect(labels()[0]).toBe('Turno svolto')
  })
})
