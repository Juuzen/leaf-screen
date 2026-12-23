import {
  areStatsRevealed,
  isInCrisis,
  isKnockedOut,
  projectForPlayers,
  sortStatuses,
  type BattleState,
  type Unit,
} from '@/domain'

import {
  COMPANION_VERSION,
  type PlayerSheet,
  type Proposal,
  type PublicCombatant,
  type View,
} from './protocol'

/** Stricter than the Display's projection: what is not revealed is not sent at all. */
export function publicField(battle: BattleState): PublicCombatant[] {
  return projectForPlayers(battle).combatants.map((c) => {
    const open = areStatsRevealed(battle.presentation, c)
    return {
      id: c.id,
      name: c.name,
      side: c.side,
      statuses: sortStatuses(c.statuses),
      crisis: isInCrisis(c),
      ko: isKnockedOut(c),
      hp: open ? { value: c.hp, max: c.maxHp } : null,
      mp: open ? { value: c.mp, max: c.maxMp } : null,
    }
  })
}

/** The player's own sheet, without the GM's notes and tag. Live PV/PM while on the field. */
export function playerSheet(unit: Unit, battle: BattleState): PlayerSheet {
  const live = projectForPlayers(battle).combatants.find(
    (c) => c.unitId === unit.id && c.side === 'ally',
  )
  return {
    unitId: unit.id,
    name: unit.name,
    hp: { value: live?.hp ?? unit.hp, max: live?.maxHp ?? unit.maxHp },
    mp: { value: live?.mp ?? unit.mp, max: live?.maxMp ?? unit.maxMp },
    combatantId: live?.id ?? null,
    statuses: live ? sortStatuses(live.statuses) : [],
    character: unit.character,
    abilities: unit.abilities,
  }
}

export function viewFor(
  unitId: string | null,
  {
    units,
    battle,
    proposals,
    taken,
  }: {
    units: readonly Unit[]
    battle: BattleState
    proposals: readonly Proposal[]
    taken: ReadonlySet<string>
  },
): View {
  const unit = units.find((u) => u.id === unitId)
  return {
    v: COMPANION_VERSION,
    type: 'VIEW',
    roster: units.map((u) => ({ unitId: u.id, name: u.name, taken: taken.has(u.id) })),
    sheet: unit ? playerSheet(unit, battle) : null,
    phase: battle.phase,
    field: publicField(battle),
    proposals: unit ? proposals.filter((p) => p.unitId === unit.id).slice(-5) : [],
  }
}
