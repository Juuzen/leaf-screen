import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore, createShowStore, type BattleStore, type ShowStore } from '@/app/store'
import {
  createEncounter,
  createNarrativeScene,
  createUnit,
  DEFAULT_REST,
  DEFAULT_SHOW_DEFAULTS,
  type Encounter,
  type LiveRest,
  type RestSettings,
} from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'
import { LibraryDb } from '@/infra/library/libraryDb'

import { goLive } from './liveScene'
import { startRest, startRestTimer } from './rest'
import { startEncounter } from './startEncounter'

let library: Library
let battleStore: BattleStore
let showStore: ShowStore
let dbCount = 0

const rest = () => showStore.getState().show.rest
const begin = () => startRest({ library, battleStore, showStore })
const settings = (changes: Partial<RestSettings>) =>
  library.saveShowDefaults({ ...DEFAULT_SHOW_DEFAULTS, rest: { ...DEFAULT_REST, ...changes } })
const addMusic = async (durationMs: number | null) => {
  const blob = new Blob(['x'], { type: 'audio/ogg' })
  return (await library.addAsset({ name: 'Ninna nanna', blob, role: 'music', durationMs })).id
}
const lyra = async () => (await library.getUnits(['lyra'])).get('lyra')

beforeEach(async () => {
  library = createLibrary(new LibraryDb(`test-rest-${++dbCount}`))
  battleStore = createBattleStore({ storage: null })
  showStore = createShowStore({ storage: null })
  await library.saveUnit(
    createUnit({ id: 'lyra', kind: 'party', name: 'Lyra', maxHp: 40, hp: 12, maxMp: 30, mp: 3 }),
  )
})

afterEach(async () => {
  await library.db.delete()
})

describe('startRest', () => {
  it('gives the party its PV and PM back, and tells the players', async () => {
    expect(await begin()).toBe(true)
    expect(await lyra()).toMatchObject({ hp: 40, mp: 30 })
    expect(rest()).toMatchObject({ message: true, fade: null })
    expect(rest()!.endsAt - rest()!.startedAt).toBe(5000)
  })

  it('with the fade, lasts as long as the music chosen', async () => {
    await settings({ fade: true, musicAssetId: await addMusic(8000) })
    expect(await begin()).toBe(true)
    expect(rest()).toMatchObject({ message: false, fade: { durationSeconds: 8, inSeconds: 3 } })
    expect(rest()!.endsAt - rest()!.startedAt).toBe(8000)
  })

  it('touches nobody when it cannot fade', async () => {
    await settings({ fade: true, musicAssetId: await addMusic(null) })
    expect(await begin()).toBe(false)
    expect(await lyra()).toMatchObject({ hp: 12, mp: 3 })
    expect(rest()).toBeNull()
  })

  it('waits for the battle to be over, and for the rest already on', async () => {
    battleStore.getState().dispatch(startEncounterCommand())
    expect(await begin()).toBe(false)
    expect(await lyra()).toMatchObject({ hp: 12 })

    battleStore.getState().dispatch({ type: 'END_ENCOUNTER' })
    await begin()
    const first = rest()
    expect(await begin()).toBe(false)
    expect(rest()).toBe(first)
  })
})

describe('while the party rests', () => {
  const send = async () => {
    const area = await library.createArea('Porto')
    await library.addScene(createNarrativeScene('molo', 'Il molo'), area.id)
    return goLive('molo', { library, store: showStore, battleStore })
  }
  const fight = async () => {
    const encounter = { ...createEncounter('agguato', 'Agguato'), partyUnitIds: ['lyra'] }
    const scene = (await library.addScene(encounter as Encounter, null)) as Encounter
    return startEncounter(scene, { library, store: battleStore, showStore })
  }

  it('on black, no scene nor encounter goes on air', async () => {
    await settings({ fade: true, musicAssetId: await addMusic(8000) })
    await begin()
    const before = showStore.getState().show
    expect(await send()).toBe(false)
    expect(await fight()).toMatchObject({ ok: false })
    expect(showStore.getState().show).toBe(before)
    expect(battleStore.getState().battle.phase).toBe('idle')
  })

  it('with the message alone, they take its place', async () => {
    await begin()
    expect(await send()).toBe(true)
    expect(rest()).toBeNull()
    await begin()
    expect(await fight()).toMatchObject({ ok: true })
  })
})

describe('the end of the rest', () => {
  const live = (endsAt: number): LiveRest => ({
    startedAt: Date.now(),
    endsAt,
    message: true,
    fade: null,
  })
  const put = (seconds: number) =>
    showStore.getState().dispatch({ type: 'START_REST', rest: live(Date.now() + seconds * 1000) })

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('comes by itself, on time after a reload too', () => {
    const stop = startRestTimer({ showStore })
    put(10)
    vi.advanceTimersByTime(6000)
    stop()
    const stopAgain = startRestTimer({ showStore })
    vi.advanceTimersByTime(3999)
    expect(rest()).not.toBeNull()
    vi.advanceTimersByTime(1)
    expect(rest()).toBeNull()
    stopAgain()
  })

  it('comes at once if its time went by while the Master was closed', () => {
    put(10)
    vi.advanceTimersByTime(60_000)
    const stop = startRestTimer({ showStore })
    vi.advanceTimersByTime(0)
    expect(rest()).toBeNull()
    stop()
  })
})
