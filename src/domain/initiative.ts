import { z } from 'zod'

import type { BattleState } from './battle'
import {
  CombatantIdSchema,
  isKnockedOut,
  SideSchema,
  type Combatant,
  type CombatantId,
  type Side,
} from './combatant'

const TurnSchema = z.object({ side: SideSchema, id: CombatantIdSchema })
export type Turn = z.infer<typeof TurnSchema>

/**
 * Who goes first, and who has acted. The order to come is never stored: it follows from this
 * and from who is on the field (see `turnOrder`), so whoever falls or joins changes it at once.
 */
export const InitiativeSchema = z.object({
  first: SideSchema,
  round: z.int().min(1),
  /** The turns taken in this round, in order. */
  taken: z.array(TurnSchema),
  /** The round just over: shown full for a moment, and its last turn can still be freed. */
  lastRound: z.array(TurnSchema).nullable(),
})
export type Initiative = z.infer<typeof InitiativeSchema>

type Field = Pick<BattleState, 'combatants' | 'initiative'>

const other = (side: Side): Side => (side === 'ally' ? 'enemy' : 'ally')

/** The turns somebody still has in this round; none while down. */
function turnsLeft({ initiative }: Field, c: Combatant): number {
  if (!initiative || isKnockedOut(c)) return 0
  return Math.max(0, c.turns - initiative.taken.filter((t) => t.id === c.id).length)
}

/** A place in the round: `id` is who took it, null while it is still to come. */
export type TurnSlot = { side: Side; id: CombatantId | null }

/**
 * The whole round: the turns taken, then those left. The sides alternate, starting with the
 * one that won the initiative; when one has no turns left, the other goes on alone.
 */
export function turnOrder(field: Field): TurnSlot[] {
  const { initiative, combatants } = field
  if (!initiative) return []
  const left = { ally: 0, enemy: 0 }
  for (const c of combatants) left[c.side] += turnsLeft(field, c)

  const slots: TurnSlot[] = [...initiative.taken]
  const last = initiative.taken.at(-1)
  let next = last ? other(last.side) : initiative.first
  while (left.ally + left.enemy > 0) {
    const side = left[next] > 0 ? next : other(next)
    left[side] -= 1
    slots.push({ side, id: null })
    next = other(side)
  }
  return slots
}

/** The side that acts now; null without an initiative, or with nobody left to act. */
export function currentSide(field: Field): Side | null {
  return turnOrder(field).find((slot) => slot.id === null)?.side ?? null
}

export type TurnBlock = 'down' | 'otherSide' | 'finished'

/** Why somebody cannot take the current turn; null when they can. */
export function turnBlock(field: Field, id: CombatantId): TurnBlock | null {
  const c = field.combatants.find((x) => x.id === id)
  if (!c || isKnockedOut(c)) return 'down'
  if (currentSide(field) !== c.side) return 'otherSide'
  return turnsLeft(field, c) > 0 ? null : 'finished'
}

/** Gives the current turn to somebody, if it can be theirs; otherwise nothing changes. */
export function takeTurn(state: BattleState, id: CombatantId): BattleState {
  const { initiative } = state
  const c = state.combatants.find((x) => x.id === id)
  if (!initiative || !c || turnBlock(state, id) !== null) return state
  const taken = [...initiative.taken, { side: c.side, id }]
  return { ...state, initiative: { ...initiative, taken } }
}

/** With every turn taken (or lost), the next round begins. */
export function settleRound(state: BattleState): BattleState {
  const { initiative } = state
  if (!initiative || initiative.taken.length === 0 || currentSide(state) !== null) return state
  const { first, round, taken } = initiative
  return { ...state, initiative: { first, round: round + 1, taken: [], lastRound: taken } }
}

/** Whether there is a turn `freeLastTurn` can empty. */
export const canFreeTurn = ({ taken, lastRound }: Initiative): boolean =>
  taken.length > 0 || lastRound !== null

/** Empties the last place filled, going back to the round just over if this one has none. */
export function freeLastTurn(initiative: Initiative): Initiative {
  const { taken, lastRound, round } = initiative
  if (taken.length > 0) return { ...initiative, taken: taken.slice(0, -1) }
  if (!lastRound) return initiative
  return { ...initiative, round: round - 1, taken: lastRound.slice(0, -1), lastRound: null }
}
