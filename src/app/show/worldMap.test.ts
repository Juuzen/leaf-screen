import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore, type BattleStore } from '@/app/store'
import { createShowStore, type ShowStore } from '@/app/store/showStore'
import { createWorldMap, withPicture, type WorldMap } from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'
import { LibraryDb } from '@/infra/library/libraryDb'

import { openMap, useLiveMapRefresh } from './worldMap'

let library: Library
let store: ShowStore
let battleStore: BattleStore
let map: WorldMap
let dbCount = 0
const open = () => openMap(map.id, undefined, { library, store, battleStore })
const shown = () => store.getState().show.map

beforeEach(async () => {
  library = createLibrary(new LibraryDb(`test-live-map-${++dbCount}`))
  store = createShowStore({ storage: null })
  battleStore = createBattleStore({ storage: null })
  const base = createWorldMap('Terre note')
  const picture = { assetId: 'terre.png', width: 2048, height: 1536 }
  map = await library.addMap({ ...base, ...withPicture(base, picture) })
})
afterEach(async () => {
  await library.db.delete()
})

describe('a map goes on air', () => {
  it('only with a picture', async () => {
    const bare = await library.addMap(createWorldMap('Da disegnare'))
    expect(await openMap(bare.id, undefined, { library, store, battleStore })).toBe(false)
    expect(await open()).toBe(true)
    expect(shown()).toMatchObject({ mapId: map.id, view: { zoom: 1 } })
  })

  it('not while a battle is on, even behind a scene', async () => {
    battleStore.getState().dispatch(startEncounterCommand())
    expect(await open()).toBe(false)
    expect(shown()).toBeNull()
  })

  it('follows its edits, and stays as it was when it is deleted', async () => {
    await open()
    const { unmount } = renderHook(() => useLiveMapRefresh({ library, store }))
    await library.updateMap(map.id, { showLevels: true, cells: { '2,2': 4 } })
    await waitFor(() => expect(shown()?.levels?.cells).toEqual({ '2,2': 4 }))
    await library.updateWorldParty({ place: { mapId: map.id, x: 5, y: 6 } })
    await waitFor(() => expect(shown()?.party).toMatchObject({ marker: 'travellers', x: 5, y: 6 }))
    // Gone to another map.
    await library.updateWorldParty({ place: { mapId: 'isole', x: 5, y: 6 } })
    await waitFor(() => expect(shown()?.party).toBeNull())
    await library.deleteMap(map.id)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(shown()?.levels?.cells).toEqual({ '2,2': 4 })
    unmount()
  })
})
