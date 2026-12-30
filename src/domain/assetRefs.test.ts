import { describe, expect, it } from 'vitest'

import { assetsIn, mapSceneAssets, mapSoundAssets, mapUnitAssets } from './assetRefs'
import { singleTrack } from './audio'
import { createDefaultSoundSettings, type OutcomeMusic } from './asset'
import { NO_OWN_OUTCOMES } from './outcome'
import { createEncounter, createNarrativeScene, SceneSchema } from './scene'
import { createTextOverlay, DEFAULT_FONT_ID, fontAssetRef } from './text'
import { createUnit } from './unit'

const text = createTextOverlay('t', 'Porto')
const scene = SceneSchema.parse({
  ...createNarrativeScene('s', 'Porto'),
  areaId: 'a',
  order: 0,
  updatedAt: 0,
  media: { assetId: 'picture', videoAudio: false },
  audio: singleTrack('song'),
  texts: [{ ...text, style: { ...text.style, fontId: fontAssetRef('font') } }],
})
const drop = (gone: string) => (id: string) => (id === gone ? null : id)

describe('asset references', () => {
  it('lists every file of a scene', () => {
    expect(assetsIn(mapSceneAssets, scene)).toEqual(['picture', 'song', 'font'])
  })

  it('returns the same object when nothing changes', () => {
    expect(mapSceneAssets(scene, drop('other'))).toBe(scene)
    const unit = createUnit({ id: 'u', kind: 'enemy', name: 'Goblin', maxHp: 10 })
    expect(mapUnitAssets(unit, drop('other'))).toBe(unit)
    const sounds = createDefaultSoundSettings()
    expect(mapSoundAssets(sounds, drop('other'))).toBe(sounds)
  })

  it("covers the encounter's own ending music, which falls back to the general one", () => {
    const encounter = (music: OutcomeMusic | null) =>
      SceneSchema.parse({
        ...createEncounter('e', 'Agguato'),
        areaId: null,
        order: 0,
        updatedAt: 0,
        outcomes: { ...NO_OWN_OUTCOMES, victory: { text: '', seconds: null, music } },
      })
    const own = encounter({ assetId: 'fanfare', loop: true })
    expect(assetsIn(mapSceneAssets, own)).toEqual(['fanfare'])
    expect(mapSceneAssets(own, () => 'copy')).toMatchObject({
      outcomes: { victory: { music: { assetId: 'copy', loop: true } } },
    })
    expect(mapSceneAssets(own, drop('fanfare'))).toMatchObject({
      outcomes: { victory: { music: null } },
    })
    const silent = encounter({ assetId: null, loop: false })
    expect(mapSceneAssets(silent, drop('fanfare'))).toBe(silent)
  })

  it('drops a reference, falling back to the default font', () => {
    expect(mapSceneAssets(scene, drop('picture'))).toMatchObject({ media: null })
    expect(mapSceneAssets(scene, drop('font'))).toMatchObject({
      media: { assetId: 'picture' },
      texts: [{ text: 'Porto', style: { fontId: DEFAULT_FONT_ID } }],
    })
  })
})
