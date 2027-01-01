import { describe, expect, it } from 'vitest'

import { createCombatant, createEmptyBattle, type BattleEvent, type BattleState } from '@/domain'

import { effectOf } from './effectOf'
import { planAction, sequenceMs } from './planAction'

const battle: BattleState = {
  ...createEmptyBattle(),
  phase: 'active',
  combatants: [
    createCombatant({ id: 'hero', name: 'Eroe', side: 'ally', maxHp: 40 }),
    createCombatant({ id: 'orc', name: 'Orco', side: 'enemy', maxHp: 30 }),
  ],
}

type Opening = Extract<BattleEvent, { type: 'ACTION_PERFORMED' }>
const HIT: BattleEvent = { type: 'DAMAGED', id: 'orc', amount: 12, hp: 18 }
const events = (patch: Partial<Opening> = {}): BattleEvent[] => [
  {
    type: 'ACTION_PERFORMED',
    actorId: 'hero',
    name: 'Fendente',
    effect: 'slash',
    soundAssetId: null,
    targetIds: ['orc'],
    split: { cost: 0, hits: [1] },
    ...patch,
  },
  HIT,
]
const ms = (all: BattleEvent[]) => sequenceMs(all, battle, new Map())

describe('how long the players see a change played', () => {
  it('is as long as the sequence of the action', () => {
    const plan = planAction(
      { actorId: 'hero', targetIds: ['orc'] },
      effectOf('slash', new Map()),
      battle,
    )
    expect(ms(events())).toBe(plan.totalMs)
    expect(plan.totalMs).toBeGreaterThan(1000)
  })

  it('grows with the blows, once they outlast the way back', () => {
    const blows = (n: number) =>
      events({
        targetIds: Array.from({ length: n }, () => 'orc'),
        split: { cost: 0, hits: Array.from({ length: n }, () => 1) },
      })
    expect(ms(blows(5)) - ms(blows(4))).toBe(400)
  })

  it('is nothing for a quick change, or an action of the GM with nothing to show', () => {
    expect(ms([HIT])).toBe(0)
    expect(ms([])).toBe(0)
    expect(ms(events({ actorId: null, name: '', effect: null }))).toBe(0)
  })
})
