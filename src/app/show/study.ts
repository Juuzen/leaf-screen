import { library as defaultLibrary, type Library } from '@/app/library/library'
import {
  battleStore as defaultBattleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import {
  abilityOwnerKey,
  availableLevels,
  findCombatant,
  studyOf,
  type CombatantId,
  type StudyLevel,
} from '@/domain'

type Deps = { library?: Library; battleStore?: BattleStore; showStore?: ShowStore }

/**
 * Shows the players what they know of an enemy: at `level`, or at the one reached before in this
 * battle. A level the sheet has nothing for goes down to the nearest one. Returns whether the
 * window is on air: it needs a battle being fought, and on the screen.
 */
export async function showStudy(
  id: CombatantId,
  level?: StudyLevel,
  {
    library = defaultLibrary,
    battleStore = defaultBattleStore,
    showStore = defaultShowStore,
  }: Deps = {},
): Promise<boolean> {
  const target = () => {
    const { battle } = battleStore.getState()
    const onScreen = battle.phase === 'active' && showStore.getState().show.mode === 'battle'
    return onScreen ? findCombatant(battle, id) : undefined
  }
  const unitId = target()?.unitId
  if (unitId === undefined) return false
  const unit = unitId === null ? undefined : (await library.getUnits([unitId])).get(unitId)
  // The GM may have moved on while the library was being read.
  const combatant = target()
  if (!combatant) return false
  const { battle, dispatch } = battleStore.getState()
  const wanted = level ?? battle.studied[abilityOwnerKey(combatant)] ?? 1
  const shown = availableLevels(unit).findLast((l) => l <= wanted) ?? 1
  dispatch({ type: 'SET_STUDY_LEVEL', id, level: shown })
  showStore.getState().dispatch({ type: 'SET_STUDY', study: studyOf(combatant, unit, shown) })
  return true
}
