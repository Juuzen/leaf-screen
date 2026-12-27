import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createShowStore, type ShowStore } from '@/app/store/showStore'
import {
  createNarrativeScene,
  resolveTrack,
  singleTrack,
  type AssetMeta,
  type NarrativeScene,
} from '@/domain'
import { LibraryDb } from '@/infra/library/libraryDb'

import { keepInScene } from './keepInScene'
import { goLive, refreshLive } from './liveScene'

let library: Library
let store: ShowStore
let theme: AssetMeta
let rain: AssetMeta
let dbCount = 0

const addTrack = (name: string) =>
  library.addAsset({ name, blob: new Blob(['x'], { type: 'audio/ogg' }), role: 'music' })
const molo = async () => (await library.getScene('molo')) as NarrativeScene
const show = () => store.getState().show
/** Music, an ambient sound and an effect, all added on the fly. */
function addAll() {
  const { dispatch } = store.getState()
  const music = { ...resolveTrack(theme.id, theme, 2), volume: 30 }
  dispatch({ type: 'PLAY_MUSIC', track: music })
  dispatch({
    type: 'ADD_AMBIENT',
    id: 'drops',
    track: { ...resolveTrack(rain.id, rain, 2), pauses: null },
  })
  dispatch({ type: 'SET_EFFECTS', effects: [{ effect: 'fx:fog', opacity: 60 }] })
}

beforeEach(async () => {
  library = createLibrary(new LibraryDb(`test-keep-${++dbCount}`))
  store = createShowStore({ storage: null })
  theme = await addTrack('Tema')
  rain = await addTrack('Pioggia')
  await library.addScene(createNarrativeScene('molo', 'Molo'), null)
  await goLive('molo', { library, store })
})

afterEach(async () => {
  await library.db.delete()
})

describe('keepInScene', () => {
  it('keeps one thing at a time, as it is now', async () => {
    addAll()
    expect(await keepInScene({ kind: 'effect', effect: 'fx:fog' }, { library, store })).toBe(true)
    expect(await molo()).toMatchObject({
      effects: [{ effect: 'fx:fog', opacity: 60 }],
      audio: { music: [], ambient: [] },
    })
    await keepInScene({ kind: 'music' }, { library, store })
    await keepInScene({ kind: 'ambient', id: 'drops' }, { library, store })
    const { audio } = await molo()
    expect(audio.music).toMatchObject([{ assetId: theme.id, settings: { volume: 30 } }])
    expect(audio.defaultMusicId).toBe(audio.music[0]?.id)
    expect(audio.ambient).toMatchObject([{ id: 'drops', assetId: rain.id }])

    // What was playing goes on, and is now the scene's own.
    const { run } = show().audio.music!
    await refreshLive({ library, store })
    expect(show().audio.music).toMatchObject({ run, linkId: audio.defaultMusicId })
    expect(show().audio.ambient).toMatchObject([{ id: 'drops', linkId: 'drops' }])
  })

  it('leaves alone the music the scene starts with', async () => {
    const other = await addTrack('Altro')
    await library.saveScene({ ...(await molo()), audio: singleTrack(other.id) })
    await refreshLive({ library, store })
    addAll()
    await keepInScene({ kind: 'music' }, { library, store })
    const { audio } = await molo()
    expect(audio.music.map((m) => m.assetId)).toEqual([other.id, theme.id])
    expect(audio.defaultMusicId).toBe('music')
  })

  it('loses nothing when two things are kept at once', async () => {
    addAll()
    store.getState().dispatch({
      type: 'SET_EFFECTS',
      effects: [
        { effect: 'fx:fog', opacity: 60 },
        { effect: 'fx:rain', opacity: 100 },
      ],
    })
    await Promise.all([
      keepInScene({ kind: 'effect', effect: 'fx:fog' }, { library, store }),
      keepInScene({ kind: 'effect', effect: 'fx:rain' }, { library, store }),
    ])
    expect((await molo()).effects.map((e) => e.effect)).toEqual(['fx:fog', 'fx:rain'])
  })

  it('keeps a thing once, and nothing during a battle or when the scene is gone', async () => {
    addAll()
    const keep = () => keepInScene({ kind: 'music' }, { library, store })
    await keep()
    // Pressed twice: it is in the scene, which is what the GM wanted.
    expect(await keep()).toBe(true)
    expect((await molo()).audio.music).toHaveLength(1)

    const fog = { kind: 'effect', effect: 'fx:fog' } as const
    await library.deleteScene('molo')
    expect(await keepInScene(fog, { library, store })).toBe(false)
    expect(await library.getScene('molo')).toBeUndefined()

    store.getState().dispatch({ type: 'ENTER_BATTLE' })
    addAll()
    expect(await keep()).toBe(false)
  })
})
