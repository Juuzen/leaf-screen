import { isFumble, type Ability, type Action, type ActionTarget, type BattleState } from '@/domain'

import type { Proposal } from './protocol'

/** What only the GM knows about a target. The players' numbers stay as rolled. */
export const AFFINITIES = ['normal', 'vulnerable', 'resistant', 'immune', 'absorbs'] as const
export type Affinity = (typeof AFFINITIES)[number]

export type Outcome = {
  targetId: string
  missed: boolean
  affinity: Affinity
  /** Before the affinity; null = no PV/PM change. */
  amount: number | null
}

/** Everyone hit as rolled; on a fumble, everyone missed. */
export function defaultOutcomes(p: Proposal): Outcome[] {
  const missed = p.roll !== null && isFumble(p.roll)
  return p.targetIds.map((targetId) => ({ targetId, missed, affinity: 'normal', amount: p.amount }))
}

export function mpCostOf(ability: Ability, targets: number): number {
  const cost = ability.rules?.cost
  return cost?.resource === 'mp' ? cost.amount * (cost.perTarget ? targets : 1) : 0
}
export function ipCostOf(ability: Ability, targets: number): number {
  const cost = ability.rules?.cost
  return cost?.resource === 'ip' ? cost.amount * (cost.perTarget ? targets : 1) : 0
}

export function afterAffinity(
  kind: NonNullable<Ability['kind']>,
  amount: number,
  affinity: Affinity,
): NonNullable<ActionTarget['change']> {
  if (kind !== 'damage') return { kind, amount }
  switch (affinity) {
    case 'normal':
      return { kind, amount }
    case 'vulnerable':
      return { kind, amount: amount * 2 }
    case 'resistant':
      return { kind, amount: Math.floor(amount / 2) }
    case 'immune':
      return { kind, amount: 0 }
    case 'absorbs':
      return { kind: 'heal', amount }
  }
}

export type ProposalProblem = 'actorGone' | 'targetGone' | 'notEnoughMp' | 'nothingToDo'

/** Checked again now: the field may have changed since the player rolled. */
export function buildProposedAction(
  p: Proposal,
  ability: Ability,
  outcomes: readonly Outcome[],
  battle: BattleState,
): { action: Action; problem: null } | { action: null; problem: ProposalProblem } {
  const fail = (problem: ProposalProblem) => ({ action: null, problem })
  const actor = battle.combatants.find((c) => c.id === p.actorId)
  if (!actor) return fail('actorGone')
  if (outcomes.some((o) => !battle.combatants.some((c) => c.id === o.targetId)))
    return fail('targetGone')
  const mpCost = mpCostOf(ability, outcomes.length)
  if (mpCost > actor.mp) return fail('notEnoughMp')

  const targets = outcomes.map((o, i): ActionTarget => {
    if (o.missed)
      return {
        id: o.targetId,
        change: null,
        addStatuses: [],
        removeStatuses: [],
        unchanged: 'missed',
      }
    // Blow by blow, statuses come with the last blow a target takes (as in the composer).
    const last = !outcomes.slice(i + 1).some((next) => next.targetId === o.targetId && !next.missed)
    const change =
      ability.kind === null || o.amount === null
        ? null
        : afterAffinity(ability.kind, o.amount, o.affinity)
    const addStatuses = last ? ability.statuses : []
    return {
      id: o.targetId,
      change,
      addStatuses,
      removeStatuses: [],
      ...(ability.kind === null && addStatuses.length === 0 && { unchanged: 'told' as const }),
    }
  })
  if (targets.some((t) => !t.unchanged && !t.change && t.addStatuses.length === 0))
    return fail('nothingToDo')

  return {
    problem: null,
    action: {
      actorId: actor.id,
      name: ability.name,
      effect: ability.effect,
      soundAssetId: ability.soundAssetId,
      mpCost,
      targets,
      ...(ability.iterations !== null && { sequence: true }),
    },
  }
}
