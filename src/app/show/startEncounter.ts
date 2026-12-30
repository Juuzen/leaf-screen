import { library as defaultLibrary, type Library } from '@/app/library/library'
import {
  battleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import {
  createEmptyBattle,
  isResting,
  partyLeavingField,
  resolveAudio,
  resolveIntro,
  resolveOutcomes,
  sceneCombatants,
  type Encounter,
  type UnitId,
} from '@/domain'

import { rememberArea } from './session'

export type StartEncounterResult = { ok: boolean; missing: number }

/**
 * "Manda in onda" of an encounter, with the characters the GM chose: they bring the PV/PM stored on their sheets,
 * enemies enter numbered and at full strength, and the battle takes the screen (see
 * linkBattleToShow). `missing` counts the sheets that no longer exist. Not over the black of a
 * rest, as for the scenes (see goLive).
 */
export async function startEncounter(
  scene: Encounter,
  partyIds: readonly UnitId[],
  {
    library = defaultLibrary,
    store = battleStore,
    showStore = defaultShowStore,
  }: { library?: Library; store?: BattleStore; showStore?: ShowStore } = {},
): Promise<StartEncounterResult> {
  // Whoever is still on the field of an ended battle takes their PV/PM to the next one.
  await library.writeBackParty(partyLeavingField(store.getState().battle, createEmptyBattle()))
  const ids = [...partyIds, ...scene.enemies.map((e) => e.unitId)]
  const units = await library.getUnits(ids)
  const { combatants, missing } = sceneCombatants(scene, partyIds, units, () => crypto.randomUUID())
  const defaults = await library.getShowDefaults()
  const tracks = await library.audioSources(scene.audio)
  const introFile = scene.intro ? await library.getAsset(scene.intro.assetId) : undefined
  const transition = scene.transition ?? defaults.transition
  if (isResting(showStore.getState().show)) return { ok: false, missing: 0 }
  const result = store.getState().dispatch({
    type: 'START_ENCOUNTER',
    encounterId: scene.id,
    name: scene.name,
    backgroundAssetId: scene.backgroundAssetId,
    audio: resolveAudio(scene.audio, tracks, defaults.musicFadeSeconds),
    fadeSeconds: scene.fadeSeconds ?? defaults.fadeSeconds,
    outcomes: resolveOutcomes(scene.outcomes, defaults.outcomes),
    intro: resolveIntro(scene.intro, introFile, defaults.musicFadeSeconds),
    effects: scene.effects,
    transition: transition === 'none' ? null : transition,
    combatants,
  })
  // Encounters in no area have a section of their own: the Regia has nowhere to open.
  if (result.ok && scene.areaId !== null) rememberArea(scene.areaId)
  return { ok: result.ok, missing: missing.length }
}
