import { library as defaultLibrary, type Library } from '@/app/library/library'
import { showStore as defaultShowStore, type ShowStore } from '@/app/store'
import {
  isNarrativeScene,
  keepAmbient,
  keepMusic,
  setEffect,
  type AmbientRef,
  type NarrativeScene,
} from '@/domain'

/** Something the GM added on the fly: the music in progress, an ambient sound, an effect. */
export type LiveAddition =
  { kind: 'music' } | { kind: 'ambient'; id: string } | { kind: 'effect'; effect: AmbientRef }

type Deps = { library?: Library; store?: ShowStore }

/**
 * "Keep in the scene": the scene on air takes one thing added live, as it is now, and will come
 * back with it. Encounters never change from the live screen. Returns whether the scene has it.
 */
export async function keepInScene(
  added: LiveAddition,
  { library = defaultLibrary, store = defaultShowStore }: Deps = {},
): Promise<boolean> {
  const { show } = store.getState()
  // What is added over the sound of a map is not of the scene under it.
  if (show.mode !== 'scene' || !show.live || show.map?.under) return false
  const { sceneId } = show.live

  /** Read and written in one go, so that keeping two things in a row loses neither. */
  const save = (change: (scene: NarrativeScene) => Partial<NarrativeScene>) =>
    library.db.transaction('rw', library.db.scenes, async () => {
      const scene = await library.getScene(sceneId)
      if (!scene || !isNarrativeScene(scene)) return false
      await library.saveScene({ ...scene, ...change(scene) })
      return true
    })

  if (added.kind === 'effect') {
    const shown = show.effects.find((e) => e.effect === added.effect)
    if (!shown) return false
    return save(({ effects }) =>
      effects.some((e) => e.effect === shown.effect)
        ? {}
        : { effects: setEffect(effects, shown.effect, shown.opacity) },
    )
  }

  const { music, ambient } = show.audio
  const instance = added.kind === 'ambient' ? ambient.find((a) => a.id === added.id) : undefined
  const track = added.kind === 'music' ? music : instance
  if (!track) return false
  if (track.linkId !== null) return true
  const [source, { musicFadeSeconds }] = await Promise.all([
    library.getAsset(track.assetId),
    library.getShowDefaults(),
  ])
  if (!source) return false
  return save(({ audio }) => {
    if (instance) {
      if (audio.ambient.some((a) => a.id === instance.id)) return {}
      return { audio: keepAmbient(audio, instance, instance.id, source, musicFadeSeconds) }
    }
    if (audio.music.some((m) => m.assetId === track.assetId)) return {}
    return { audio: keepMusic(audio, track, crypto.randomUUID(), source, musicFadeSeconds) }
  })
}
