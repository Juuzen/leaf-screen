import { describe, expect, it } from 'vitest'

import { DEFAULT_TRACK_INFO } from './asset'
import { assetsIn, mapShowDefaultsAssets } from './assetRefs'
import { DEFAULT_REST, isResting, resolveRest, type RestSettings } from './rest'
import { createNarrativeScene, type NarrativeScene } from './scene'
import { applyShowCommand, createEmptyShow, resolveLiveScene, ShowStateSchema } from './show'
import { DEFAULT_SHOW_DEFAULTS, ShowDefaultsSchema } from './showDefaults'

const lullaby = { durationMs: 90_000, track: { ...DEFAULT_TRACK_INFO, volume: 60 } }
const fading: RestSettings = { ...DEFAULT_REST, fade: true, musicAssetId: 'lullaby' }

const scene = resolveLiveScene(
  createNarrativeScene('molo', 'Il molo') as NarrativeScene,
  DEFAULT_SHOW_DEFAULTS,
)
const resting = (settings: RestSettings) => {
  const onAir = applyShowCommand(createEmptyShow(), { type: 'GO_LIVE', scene })
  const rest = resolveRest(settings, lullaby, 1000)!
  return { onAir, on: applyShowCommand(onAir, { type: 'START_REST', rest }) }
}

describe('the rest of the party', () => {
  it('without the fade is a message for a few seconds, whatever the music', () => {
    expect(resolveRest({ ...DEFAULT_REST, messageSeconds: 5 }, undefined, 1000)).toEqual({
      startedAt: 1000,
      endsAt: 6000,
      message: true,
      fade: null,
    })
  })

  it('with the fade lasts as long as its music, over a plain black screen', () => {
    expect(resolveRest({ ...fading, fadeInSeconds: 2, fadeOutSeconds: 4 }, lullaby, 1000)).toEqual({
      startedAt: 1000,
      endsAt: 91_000,
      message: false,
      fade: {
        assetId: 'lullaby',
        volume: 60,
        durationSeconds: 90,
        inSeconds: 2,
        outSeconds: 4,
      },
    })
    expect(resolveRest({ ...fading, showMessage: true }, lullaby, 0)?.message).toBe(true)
  })

  it('with the fade needs a music whose length is known', () => {
    expect(resolveRest({ ...fading, musicAssetId: null }, undefined, 0)).toBeNull()
    expect(resolveRest(fading, undefined, 0)).toBeNull()
    expect(resolveRest(fading, { ...lullaby, durationMs: null }, 0)).toBeNull()
  })

  it('comes and goes over what is on air, which stays as it is', () => {
    const { onAir, on } = resting(fading)
    expect(on).toEqual({ ...onAir, rest: on.rest })
    const over = applyShowCommand(on, { type: 'END_REST' })
    expect(over).toEqual(onAir)
    expect(applyShowCommand(over, { type: 'END_REST' })).toBe(over)
  })

  it('holds the screen only with the fade', () => {
    expect(isResting(resting(fading).on)).toBe(true)
    expect(isResting(resting(DEFAULT_REST).on)).toBe(false)
    expect(isResting(createEmptyShow())).toBe(false)
  })

  it('leaves when something else goes on air', () => {
    const { on } = resting(DEFAULT_REST)
    expect(applyShowCommand(on, { type: 'GO_LIVE', scene }).rest).toBeNull()
    expect(applyShowCommand(on, { type: 'ENTER_BATTLE' }).rest).toBeNull()
  })

  it('its music counts as used, and goes with its file', () => {
    const defaults = { ...DEFAULT_SHOW_DEFAULTS, rest: fading }
    expect(assetsIn(mapShowDefaultsAssets, defaults)).toContain('lullaby')
    expect(mapShowDefaultsAssets(defaults, () => null).rest).toEqual({
      ...fading,
      musicAssetId: null,
    })
  })

  it('is filled in where it was saved before it existed', () => {
    const { rest: _settings, ...oldDefaults } = DEFAULT_SHOW_DEFAULTS
    expect(ShowDefaultsSchema.parse(oldDefaults).rest).toEqual(DEFAULT_REST)
    const { rest: _live, ...oldShow } = createEmptyShow()
    expect(ShowStateSchema.parse(oldShow).rest).toBeNull()
  })
})
