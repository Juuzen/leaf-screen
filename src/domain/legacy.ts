import { DEFAULT_TRACK_INFO } from './asset'
import { NO_AUDIO, resolveTrack, SILENT_PLAN, singleTrack, type AudioPlan } from './audio'
import { DEFAULT_OUTCOMES, NO_OWN_OUTCOMES } from './outcome'
import { DEFAULT_SHOW_DEFAULTS } from './showDefaults'

/**
 * Data written before phases 20, 22, 39 and 42, brought to the current shape. Shared by everything
 * that reads old data: the library database, the state kept by the Master, the .leaf files. The
 * input is unvalidated; the result still goes through its schema.
 */
type Raw = Record<string, unknown>

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null

/** Three fades become one: the crossfade, the one heard most, else whichever was set. */
function upgradeAudio(audio: unknown): unknown {
  if (!isRaw(audio) || 'fadeSeconds' in audio) return audio
  const { fadeInSeconds, fadeOutSeconds, crossfadeSeconds, ...rest } = audio
  return { ...rest, fadeSeconds: crossfadeSeconds ?? fadeInSeconds ?? fadeOutSeconds ?? null }
}

/** A scene of the library, or the snapshot of the one on air: they changed the same way. */
export function upgradeScene(scene: unknown): unknown {
  if (!isRaw(scene)) return scene
  const { transitionSeconds, ...rest } = scene
  const next: Raw = { ...rest, fadeSeconds: rest.fadeSeconds ?? transitionSeconds ?? null }
  if ('audio' in next) next.audio = upgradeAudio(next.audio)
  return next
}

export function upgradeShowDefaults(value: unknown): unknown {
  if (!isRaw(value) || 'musicFadeSeconds' in value) return value
  return {
    ...(value.transitionSeconds !== undefined && { fadeSeconds: value.transitionSeconds }),
    ...(value.crossfadeSeconds !== undefined && { musicFadeSeconds: value.crossfadeSeconds }),
  }
}

// ── Phase 22: several tracks per scene ───────────────────────────────────────

/** One track that loops, as the only music and the default one. */
function oneTrack(assetId: unknown, fadeSeconds: unknown): unknown {
  if (typeof assetId !== 'string') return NO_AUDIO
  return singleTrack(assetId, typeof fadeSeconds === 'number' ? { fadeSeconds } : {})
}

/** A scene or an encounter of the library with its single track. */
export function upgradeSceneAudio(scene: unknown): unknown {
  if (!isRaw(scene) || (isRaw(scene.audio) && 'music' in scene.audio)) return scene
  const { musicAssetId, ...rest } = scene
  const { assetId, fadeSeconds } = isRaw(scene.audio)
    ? scene.audio
    : { assetId: musicAssetId, fadeSeconds: undefined }
  return { ...rest, audio: oneTrack(assetId, fadeSeconds) }
}

/** The same, already resolved: the scene on air, or the battle on the field. */
export function upgradeAudioPlan(assetId: unknown, fadeSeconds: unknown): AudioPlan {
  if (typeof assetId !== 'string') return SILENT_PLAN
  const fade =
    typeof fadeSeconds === 'number' ? fadeSeconds : DEFAULT_SHOW_DEFAULTS.musicFadeSeconds
  const source = { durationMs: null, track: DEFAULT_TRACK_INFO }
  return {
    ...SILENT_PLAN,
    music: [resolveTrack(assetId, source, fade, { id: 'music', settings: {} })],
    defaultMusicId: 'music',
  }
}

// ── Phase 39: each ending has its own time ───────────────────────────────────

/** The one time all the endings shared becomes the time of each. */
function splitSeconds(value: unknown, outcomes: Record<string, object>): unknown {
  if (!isRaw(value) || !('outcomeSeconds' in value)) return value
  const { outcomeSeconds: seconds, ...rest } = value
  if ('outcomes' in rest) return rest
  const each = Object.entries(outcomes).map(([kind, look]) => [kind, { ...look, seconds }])
  return { ...rest, outcomes: Object.fromEntries(each) }
}

/** An encounter of the library; null still means "as in the settings". */
export const upgradeEncounterOutcomes = (scene: unknown) => splitSeconds(scene, NO_OWN_OUTCOMES)

/** The settings, or the battle on the field: they changed the same way. */
export const upgradeOutcomes = (value: unknown) => splitSeconds(value, DEFAULT_OUTCOMES)

// ── Phase 42: the party is chosen when an encounter goes on air ──────────────

/** The party an encounter had, and where it stood, are gone: the formation is one for all. */
export function upgradeEncounterParty(scene: unknown): unknown {
  if (!isRaw(scene) || !('partyUnitIds' in scene)) return scene
  const { partyUnitIds: _party, layout, ...rest } = scene
  if (!isRaw(layout)) return rest
  const enemies = Object.entries(layout).filter(([key]) => !key.startsWith('party:'))
  return { ...rest, layout: Object.fromEntries(enemies) }
}
