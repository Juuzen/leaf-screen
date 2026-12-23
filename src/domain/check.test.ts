import { describe, expect, it } from 'vitest'

import {
  amountOf,
  currentDie,
  highRoll,
  invokeBond,
  invokeTrait,
  isCritical,
  isFumble,
  rollCheck,
  rollTotal,
  type Roll,
} from './check'
import { applyCommand } from './commands'
import { createCombatant } from './combatant'
import { createEmptyBattle } from './battle'

/** The randomness that makes a die of `size` show `value`. */
const showing = (...faces: [value: number, size: number][]) => {
  const queue = faces.map(([value, size]) => (value - 1) / size)
  return () => queue.shift() ?? 0
}
const attributes = { dexterity: 8, insight: 10, might: 8, willpower: 6 } as const
const roll = (a: number, b: number): Roll => ({
  dice: [
    { attribute: 'dexterity', size: 8, value: a },
    { attribute: 'insight', size: 10, value: b },
  ],
  modifier: 1,
  bond: null,
})

describe('checks', () => {
  it('takes a die size off for each status on the attribute, never below d6', () => {
    expect(currentDie(12, 'dexterity', ['slow'])).toBe(10)
    expect(currentDie(12, 'dexterity', ['slow', 'enraged'])).toBe(8)
    expect(currentDie(6, 'willpower', ['shaken', 'poisoned'])).toBe(6)
    expect(currentDie(12, 'might', ['slow', 'dazed'])).toBe(12)
  })

  it('rolls both attributes, adds the modifier and reads the High Roll', () => {
    const rolled = rollCheck(
      { attributes: ['dexterity', 'insight'], modifier: 2 },
      attributes,
      [],
      showing([3, 8], [9, 10]),
    )
    expect(rolled.dice.map((d) => d.value)).toEqual([3, 9])
    expect(rollTotal(rolled)).toBe(14)
    expect(highRoll(rolled)).toBe(9)
  })

  it('knows fumbles and criticals', () => {
    expect(isFumble(roll(1, 1))).toBe(true)
    expect(isCritical(roll(6, 6))).toBe(true)
    expect(isCritical(roll(5, 5))).toBe(false)
    expect(isCritical(roll(1, 1))).toBe(false)
  })

  it('a trait rolls only the chosen dice again', () => {
    const again = invokeTrait(roll(2, 9), [0], showing([7, 8]))
    expect(again?.dice.map((d) => d.value)).toEqual([7, 9])
  })

  it('a bond counts once, and nothing saves a fumble', () => {
    const helped = invokeBond(roll(2, 9), 3)
    expect(helped && rollTotal(helped)).toBe(15)
    expect(helped && invokeBond(helped, 1)).toBeNull()
    expect(invokeBond(roll(1, 1), 3)).toBeNull()
    expect(invokeTrait(roll(1, 1), [0, 1], Math.random)).toBeNull()
  })

  it('works the amount out of the High Roll', () => {
    const rules = { check: null, cost: null, maxTargets: 1, text: '' }
    expect(amountOf({ ...rules, amount: { highRoll: true, flat: 5 } }, roll(3, 9))).toBe(14)
    expect(amountOf({ ...rules, amount: { highRoll: false, flat: 40 } }, null)).toBe(40)
    expect(amountOf({ ...rules, amount: null }, roll(3, 9))).toBeNull()
  })
})

describe('a miss', () => {
  const battle = {
    ...createEmptyBattle(),
    phase: 'active' as const,
    combatants: ['a', 'b', 'c'].map((id) =>
      createCombatant({ id, name: id, side: id === 'a' ? 'ally' : 'enemy', maxHp: 20, maxMp: 20 }),
    ),
  }

  it('costs MP, touches nobody, and is told apart in the events of its target', () => {
    const result = applyCommand(battle, {
      type: 'PERFORM_ACTION',
      action: {
        actorId: 'a',
        name: 'Fendente',
        effect: null,
        soundAssetId: null,
        mpCost: 5,
        targets: [
          { id: 'b', change: null, addStatuses: [], removeStatuses: [], unchanged: 'missed' },
          {
            id: 'c',
            change: { kind: 'damage', amount: 4 },
            addStatuses: [],
            removeStatuses: [],
          },
        ],
      },
    })
    if (!result.ok) throw new Error(result.error.message)
    expect(result.state.combatants.map((c) => [c.hp, c.mp])).toEqual([
      [20, 15],
      [20, 20],
      [16, 20],
    ])
    expect(result.events).toContainEqual({ type: 'MISSED', id: 'b' })
    expect(result.events[0]).toMatchObject({ split: { cost: 1, hits: [1, 1] } })
  })
})
