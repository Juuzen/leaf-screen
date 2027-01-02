import { waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore, type BattleStore } from '@/app/store'
import { createShowStore, type ShowStore } from '@/app/store/showStore'
import {
  centreMap,
  createDefaultSoundSettings,
  createWorldMap,
  neighboursOf,
  travelPlace,
  withPicture,
  type WorldMap,
} from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'
import { LibraryDb } from '@/infra/library/libraryDb'

import {
  approveTravel,
  beginTravel,
  continueTravel,
  keepTravel,
  resumeTravel,
  setTravelPath,
  startTravelTimer,
  stopTravel,
  tellTravel,
} from './travel'

let library: Library
let store: ShowStore
let battleStore: BattleStore
let map: WorldMap
let dbCount = 0
const deps = () => ({ library, store, battleStore })
const show = () => store.getState().show
const travel = () => show().travel
/** The map with the party in the middle, as near as it is now. */
const around = (x: number) =>
  centreMap({ width: 1920, height: 1080 }, map.picture!, { x, y: 550 }, show().map!.view.zoom)
const place = async () => (await library.getWorldParty()).place

beforeEach(async () => {
  library = createLibrary(new LibraryDb(`test-travel-${++dbCount}`))
  store = createShowStore({ storage: null })
  battleStore = createBattleStore({ storage: null })
  const base = createWorldMap('Terre note')
  const land = withPicture(base, { assetId: 'terre.png', width: 1000, height: 1000 })
  map = await library.addMap({
    ...base,
    ...land,
    grid: { ...land.grid, shape: 'square', size: 100 },
    cells: { '4,5': 2, '3,5': 4 },
  })
  await library.updateWorldParty({ marker: 'ship', place: { mapId: map.id, x: 550, y: 550 } })
})
afterEach(async () => {
  await library.db.delete()
})

/** Two cells to the left, approved. */
const depart = async () => {
  await beginTravel(deps())
  setTravelPath(
    [
      { x: 550, y: 550 },
      { x: 450, y: 550 },
      { x: 350, y: 550 },
    ],
    deps(),
  )
  await approveTravel(deps())
}

describe('the cells of a journey', () => {
  it('are known to the fog from when the party is in them', async () => {
    const visited = async () => Object.keys((await library.getMap(map.id))!.visited).sort()
    await depart()
    expect(await visited()).toEqual(['5,5'])
    await tellTravel('none', deps())
    expect(await visited()).toEqual(['4,5', '5,5'])
    // Another outcome for the same day is no other cell.
    await tellTravel('danger', deps())
    expect(await visited()).toEqual(['4,5', '5,5'])
  })
})

describe('a journey begins', () => {
  it('on the map the party is on, around it', async () => {
    expect(await beginTravel(deps())).toBe(true)
    expect(show().map?.mapId).toBe(map.id)
    expect(show().map!.view.zoom).toBeGreaterThan(1)
    expect(show().map!.view).toEqual(around(550))
    expect(travel()).toMatchObject({ phase: 'planning', cells: [{ x: 550, y: 550 }] })
  })

  it('not without the party on a map, nor during a battle', async () => {
    battleStore.getState().dispatch(startEncounterCommand())
    expect(await beginTravel(deps())).toBe(false)
    battleStore.getState().dispatch({ type: 'END_ENCOUNTER' })
    await library.updateWorldParty({ place: null })
    expect(await beginTravel(deps())).toBe(false)
    expect(travel()).toBeNull()
  })

  it('from the middle of its cell, whatever the grid was when it was put there', async () => {
    await library.updateWorldParty({ place: { mapId: map.id, x: 520, y: 590 } })
    await beginTravel(deps())
    expect(neighboursOf(map.grid, map.picture!, travelPlace(travel()!))).toHaveLength(4)
  })

  it('only with somewhere to go', async () => {
    await beginTravel(deps())
    await approveTravel(deps())
    expect(travel()?.phase).toBe('planning')
  })
})

describe('the days go by', () => {
  it('a roll and a cell at a time, to the end', async () => {
    await depart()
    expect(travel()).toMatchObject({ phase: 'rolling', day: 1, level: 2 })
    await tellTravel('danger', deps())
    expect(travel()).toMatchObject({ phase: 'outcome', outcomes: ['danger'] })
    expect(await library.getWorldParty()).toMatchObject({
      place: { mapId: map.id, x: 450, y: 550 },
      left: true,
    })
    expect(show().map!.view).toEqual(around(450))
    await continueTravel(deps())
    expect(travel()).toMatchObject({ phase: 'rolling', day: 2, level: 4 })
    await tellTravel('discovery', deps())
    await continueTravel(deps())
    expect(travel()).toBeNull()
    // The map stays as it is, with the party where it has arrived.
    expect(show().map?.mapId).toBe(map.id)
    expect(await place()).toMatchObject({ x: 350, y: 550 })
  })

  it('stopped, the party is in the cell it has reached', async () => {
    await depart()
    await tellTravel('none', deps())
    await continueTravel(deps())
    await stopTravel(deps())
    expect(travel()).toBeNull()
    expect(await place()).toMatchObject({ x: 450, y: 550 })
  })

  it('wait while something else is on air, and go on with the next roll', async () => {
    await depart()
    await tellTravel('danger', deps())
    store.getState().dispatch({ type: 'CLOSE_MAP' })
    expect(travel()?.phase).toBe('outcome')
    battleStore.getState().dispatch(startEncounterCommand())
    expect(await resumeTravel(deps())).toBe(false)
    expect(travel()?.phase).toBe('outcome')
    battleStore.getState().dispatch({ type: 'END_ENCOUNTER' })
    expect(await resumeTravel(deps())).toBe(true)
    expect(travel()).toMatchObject({ phase: 'rolling', day: 2 })
    expect(show().map?.mapId).toBe(map.id)
  })
})

describe('what a journey does by itself', () => {
  let stop: () => void
  beforeEach(() => {
    stop = startTravelTimer(deps())
  })
  afterEach(() => stop())
  /** The party is already there, and what follows is about to happen. */
  const hurry = (goesOnAt: number | null = null) =>
    store.getState().dispatch({
      type: 'SET_TRAVEL',
      travel: { ...travel()!, arrivesAt: Date.now(), goesOnAt },
    })
  const later = () => new Promise((resolve) => setTimeout(resolve, 60))

  it('a day with nothing to tell ends, unless the map is not in sight', async () => {
    await depart()
    await tellTravel('none', deps())
    store.getState().dispatch({ type: 'SET_BLACKOUT', on: true })
    hurry(Date.now())
    await later()
    expect(travel()?.phase).toBe('outcome')
    store.getState().dispatch({ type: 'SET_BLACKOUT', on: false })
    await waitFor(() => expect(travel()).toMatchObject({ phase: 'rolling', day: 2 }))
  })

  it('so does the last one, and the journey with it', async () => {
    await depart()
    await tellTravel('danger', deps())
    await continueTravel(deps())
    await tellTravel('none', deps())
    hurry(Date.now())
    await waitFor(() => expect(travel()).toBeNull())
  })

  it('the music of an outcome starts when the party is there, and ends with the day', async () => {
    const blob = new Blob(['x'], { type: 'audio/ogg' })
    const dread = await library.addAsset({ name: 'Paura', blob, role: 'music', durationMs: 9000 })
    const sounds = createDefaultSoundSettings()
    await library.saveSoundSettings({
      ...sounds,
      travel: { ...sounds.travel, danger: { assetId: dread.id, loop: true } },
    })
    await depart()
    await tellTravel('danger', deps())
    await later()
    expect(show().audio.music).toBeNull()
    hurry()
    await waitFor(() => expect(show().audio.music).toMatchObject({ assetId: dread.id, loop: true }))
    await continueTravel(deps())
    expect(show().audio.music).toBeNull()
  })
})

describe('the map is edited under a journey', () => {
  it('another difficulty is another die; another grid, or no map, ends it', async () => {
    await depart()
    keepTravel({ ...map, cells: { '4,5': 3 } }, deps())
    expect(travel()?.level).toBe(3)
    keepTravel({ ...map, name: 'Altre terre' }, deps())
    expect(travel()).not.toBeNull()
    keepTravel({ ...map, grid: { ...map.grid, size: 80 } }, deps())
    expect(travel()).toBeNull()

    await depart()
    keepTravel(undefined, deps())
    expect(travel()).toBeNull()
  })
})
