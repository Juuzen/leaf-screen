import type { BattleState } from './battle'
import type { CombatantId } from './combatant'
import type { BattleEvent } from './events'

/** The fighters are not on the players' screen yet. */
export const isFieldHidden = (battle: Pick<BattleState, 'phase'>): boolean =>
  battle.phase === 'preparation' || battle.phase === 'intro'

/**
 * What the players are allowed to see. During preparation the
 * scene stays on their screen, so no combatant is sent at all (enemies being set up stay secret, not just
 * hidden by CSS); during the intro the field is on their screen, still empty. Once the battle has started (and after it ends, until the encounter does)
 * they see everything except what the GM's side remembers (free actions, study levels). Pure, so the Master can use it for both the sync and its preview.
 */
export function projectForPlayers(battle: BattleState): BattleState {
  // What the GM's side remembers is none of the players' business.
  const { battleAbilities, studied } = battle
  const remembers = Object.keys(battleAbilities).length + Object.keys(studied).length > 0
  const shown = remembers ? { ...battle, battleAbilities: {}, studied: {} } : battle
  if (!isFieldHidden(battle)) return shown
  return { ...shown, combatants: [] }
}

function subjectOf(event: BattleEvent): CombatantId | null {
  if ('id' in event) return event.id
  if (event.type === 'COMBATANT_ADDED' || event.type === 'COMBATANT_UPDATED') {
    return event.combatant.id
  }
  return null
}

/**
 * Drops events about combatants the players cannot see (all of them while preparing, and
 * with them any action sequence: nobody is on their screen to play it). Battle-level
 * events (start, end, presentation…) always go through; the full-state load event never does.
 */
export function projectEventsForPlayers(
  events: readonly BattleEvent[],
  next: BattleState,
): BattleEvent[] {
  return events.filter((event) => {
    if (event.type === 'BATTLE_LOADED') return false
    if (!isFieldHidden(next)) return true
    return event.type !== 'ACTION_PERFORMED' && subjectOf(event) === null
  })
}
