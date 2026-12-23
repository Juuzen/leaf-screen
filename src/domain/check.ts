import type { AbilityRules, Character, Die } from './character'
import type { Attribute } from './profile'
import type { StatusId } from './status'

/** SPIKE (companion): checks. Randomness comes from outside, as for the audio. */
export type Random = () => number

const WEAKENS: Record<StatusId, readonly Attribute[]> = {
  slow: ['dexterity'],
  dazed: ['insight'],
  weak: ['might'],
  shaken: ['willpower'],
  enraged: ['dexterity', 'insight'],
  poisoned: ['might', 'willpower'],
}

/** The die an attribute rolls right now: each status on it takes one size off, down to d6. */
export function currentDie(base: Die, attribute: Attribute, statuses: readonly StatusId[]): Die {
  const steps = statuses.filter((s) => WEAKENS[s].includes(attribute)).length
  return Math.max(6, base - 2 * steps) as Die
}

export type RolledDie = { attribute: Attribute; size: Die; value: number }
export type Roll = {
  dice: [RolledDie, RolledDie]
  modifier: number
  /** Strength of the bond invoked; null = none yet. */
  bond: number | null
}

const rollDie = (size: Die, random: Random) => 1 + Math.floor(random() * size)

export function rollCheck(
  check: NonNullable<AbilityRules['check']>,
  attributes: Character['attributes'],
  statuses: readonly StatusId[],
  random: Random,
): Roll {
  const die = (attribute: Attribute): RolledDie => {
    const size = currentDie(attributes[attribute], attribute, statuses)
    return { attribute, size, value: rollDie(size, random) }
  }
  const [first, second] = check.attributes
  return { dice: [die(first), die(second)], modifier: check.modifier, bond: null }
}

export const highRoll = (r: Roll) => Math.max(r.dice[0].value, r.dice[1].value)
export const rollTotal = (r: Roll) => r.dice[0].value + r.dice[1].value + r.modifier + (r.bond ?? 0)
export const isFumble = (r: Roll) => r.dice[0].value === 1 && r.dice[1].value === 1
export const isCritical = (r: Roll) => r.dice[0].value === r.dice[1].value && r.dice[0].value >= 6

/** A trait rolls one or both dice again. A fumble stands: null. */
export function invokeTrait(roll: Roll, which: readonly (0 | 1)[], random: Random): Roll | null {
  if (isFumble(roll) || which.length === 0) return null
  const again = (die: RolledDie, i: 0 | 1): RolledDie =>
    which.includes(i) ? { ...die, value: rollDie(die.size, random) } : die
  return { ...roll, dice: [again(roll.dice[0], 0), again(roll.dice[1], 1)] }
}

/** A bond adds its strength, once per check. A fumble stands: null. */
export function invokeBond(roll: Roll, strength: number): Roll | null {
  if (isFumble(roll) || roll.bond !== null || strength < 1) return null
  return { ...roll, bond: strength }
}

export function amountOf(rules: AbilityRules, roll: Roll | null): number | null {
  if (!rules.amount) return null
  const high = rules.amount.highRoll && roll ? highRoll(roll) : 0
  return Math.max(0, high + rules.amount.flat)
}
