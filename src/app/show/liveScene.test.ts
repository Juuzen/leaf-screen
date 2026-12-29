import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore } from '@/app/store'
import {
  createShowStore,
  SHOW_STORAGE_KEY,
  SHOW_STORAGE_VERSION,
  type ShowStore,
} from '@/app/store/showStore'
import {
  createEmptyShow,
  singleTrack,
  DEFAULT_FRAMING,
  createEncounter,
  createNarrativeScene,
  createTextOverlay,
  DEFAULT_SHOW_DEFAULTS,
  type NarrativeScene,
  type ShowState,
} from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'
import { LibraryDb } from '@/infra/library/libraryDb'

import { linkBattleToShow } from './battleLink'
import { goLive, refreshLive, useLiveSceneRefresh } from './liveScene'

let lib: Library
let store: ShowStore
let dbCount = 0

beforeEach(() => {
  lib = createLibrary(new LibraryDb(`test-live-${++dbCount}`))
  store = createShowStore({ storage: null })
})

afterEach(async () => {
  await lib.db.delete()
})

async function addMolo(): Promise<NarrativeScene> {
  const blob = new Blob(['x'], { type: 'audio/ogg' })
  const tema = await lib.addAsset({ name: 'tema', blob, role: 'music' })
  const area = await lib.createArea('Porto')
  const scene = (await lib.addScene(
    createNarrativeScene('molo', 'Il molo'),
    area.id,
  )) as NarrativeScene
  return lib.saveScene({
    ...scene,
    media: { assetId: 'molo.png', videoAudio: false, framing: DEFAULT_FRAMING },
    texts: [{ ...createTextOverlay('title', 'Porto di Nerea'), autoShow: true }],
    audio: singleTrack(tema.id, { fadeSeconds: 0 }),
  })
}

describe('goLive', () => {
  it('sends a narrative scene on air with its timings resolved', async () => {
    await addMolo()
    await lib.saveShowDefaults({ ...DEFAULT_SHOW_DEFAULTS, fadeSeconds: 3 })
    expect(await goLive('molo', { library: lib, store })).toBe(true)
    const { show } = store.getState()
    expect(show.audio.music).toMatchObject({ byDefault: true, fadeSeconds: 0 })
    expect(show).toMatchObject({ mode: 'scene', cue: 1, textVisibility: { title: true } })
    expect(show.live).toMatchObject({
      sceneId: 'molo',
      media: { assetId: 'molo.png' },
      audio: { music: [{ volume: 100, loop: true, fadeSeconds: 0 }] },
      fadeSeconds: 3,
    })
  })

  it('refuses battle scenes and missing ones', async () => {
    const area = await lib.createArea('Porto')
    await lib.addScene(createEncounter('agguato', 'Agguato'), area.id)
    expect(await goLive('agguato', { library: lib, store })).toBe(false)
    expect(await goLive('nope', { library: lib, store })).toBe(false)
    expect(store.getState().show.cue).toBe(0)
  })

  describe('over a battle', () => {
    const fight = async () => {
      await addMolo()
      const area = await lib.createArea('Foresta')
      await lib.addScene(createNarrativeScene('radura', 'La radura'), area.id)
      const battleStore = createBattleStore({ storage: null })
      const stop = linkBattleToShow({ battleStore, showStore: store, library: lib })
      await goLive('radura', { library: lib, store, battleStore })
      battleStore.getState().dispatch(startEncounterCommand())
      return { battleStore, stop }
    }

    it('closes it, and goes to the scene without passing by the one before', async () => {
      const { battleStore, stop } = await fight()
      const seen: string[] = []
      store.changes.subscribe((show) => seen.push(`${show.mode} ${show.live?.name}`))
      expect(await goLive('molo', { library: lib, store, battleStore })).toBe(true)
      expect(seen).toEqual(['scene Il molo'])
      expect(battleStore.getState().battle).toMatchObject({ phase: 'idle', outcome: null })
      stop()
    })

    it('leaves it alone when the scene is not there any more', async () => {
      const { battleStore, stop } = await fight()
      expect(await goLive('nope', { library: lib, store, battleStore })).toBe(false)
      expect(battleStore.getState().battle.phase).toBe('active')
      expect(store.getState().show.mode).toBe('battle')
      stop()
    })
  })
})

describe('keeping the live scene up to date', () => {
  it('follows edits of the live scene and of the defaults, without a new cue', async () => {
    const molo = await addMolo()
    await goLive('molo', { library: lib, store })

    await lib.saveScene({ ...molo, name: 'Il molo, di notte' })
    await lib.saveShowDefaults({ ...DEFAULT_SHOW_DEFAULTS, fadeSeconds: 9 })
    await refreshLive({ library: lib, store })
    expect(store.getState().show).toMatchObject({
      cue: 1,
      live: { name: 'Il molo, di notte', fadeSeconds: 9 },
    })
  })

  it('changes nothing when nothing the players see changed, or the scene is gone', async () => {
    await addMolo()
    await goLive('molo', { library: lib, store })
    const changes = vi.fn<(show: ShowState) => void>()
    store.changes.subscribe(changes)

    await refreshLive({ library: lib, store })
    await lib.deleteScene('molo')
    await refreshLive({ library: lib, store })
    expect(changes).not.toHaveBeenCalled()
    expect(store.getState().show.live?.name).toBe('Il molo')
  })

  it('happens on its own while the Master is open', async () => {
    const molo = await addMolo()
    await goLive('molo', { library: lib, store })
    const { unmount } = renderHook(() => useLiveSceneRefresh({ library: lib, store }))

    await lib.saveScene({ ...molo, name: 'Il faro' })
    await waitFor(() => expect(store.getState().show.live?.name).toBe('Il faro'))
    unmount()
  })
})

describe('show store', () => {
  function memoryStorage() {
    const data = new Map<string, string>()
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      data,
    }
  }

  it('remembers what is on air across a reload of the Master', async () => {
    await addMolo()
    const storage = memoryStorage()
    const first = createShowStore({ storage })
    await goLive('molo', { library: lib, store: first })
    first.getState().dispatch({ type: 'SET_BLACKOUT', on: true })

    const reloaded = createShowStore({ storage })
    expect(reloaded.getState().show).toEqual(first.getState().show)
  })

  it('starts from black when the save is of an older version', () => {
    const storage = memoryStorage()
    const show = { ...createEmptyShow(), mode: 'battle' }
    storage.setItem(SHOW_STORAGE_KEY, JSON.stringify({ state: { show }, version: 4 }))
    expect(createShowStore({ storage }).getState().show).toEqual(createEmptyShow())
  })

  it('keeps what was on air before the rest of the party existed', async () => {
    await addMolo()
    const storage = memoryStorage()
    await goLive('molo', { library: lib, store: createShowStore({ storage }) })
    const saved = JSON.parse(storage.getItem(SHOW_STORAGE_KEY)!)
    delete saved.state.show.rest
    storage.setItem(SHOW_STORAGE_KEY, JSON.stringify(saved))
    expect(createShowStore({ storage }).getState().show).toMatchObject({
      live: { sceneId: 'molo' },
      rest: null,
    })
  })

  it('starts empty when the stored value is corrupt', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const storage = memoryStorage()
    storage.setItem(
      SHOW_STORAGE_KEY,
      JSON.stringify({ state: { show: { mode: 'party' } }, version: SHOW_STORAGE_VERSION }),
    )
    expect(createShowStore({ storage }).getState().show.live).toBeNull()
  })

  it('publishes changes, not commands that change nothing', () => {
    const changes = vi.fn<(show: ShowState) => void>()
    store.changes.subscribe(changes)
    store.getState().dispatch({ type: 'EXIT_BATTLE' })
    store.getState().dispatch({ type: 'ENTER_BATTLE' })
    expect(changes).toHaveBeenCalledOnce()
    expect(changes).toHaveBeenCalledWith(expect.objectContaining({ mode: 'battle' }))
  })
})
