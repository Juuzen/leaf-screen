import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createWorldMap, singleTrack, withPicture } from '@/domain'
import { LibraryDb } from '@/infra/library/libraryDb'

import { createLibrary, type Library } from './library'

let library: Library
let dbCount = 0
let time = 0

beforeEach(() => {
  library = createLibrary(new LibraryDb(`test-map-library-${++dbCount}`), () => ++time)
})
afterEach(async () => {
  await library.db.delete()
})

const seed = async () => {
  const [picture, sea] = await Promise.all([
    library.addAsset({
      name: 'Terre',
      blob: new Blob(['a'], { type: 'image/png' }),
      role: 'background',
    }),
    library.addAsset({ name: 'Mare', blob: new Blob(['b'], { type: 'audio/ogg' }), role: 'music' }),
  ])
  const base = createWorldMap('Terre note')
  const map = await library.addMap({
    ...base,
    ...withPicture(base, { assetId: picture.id, width: 2048, height: 1536 }),
    audio: singleTrack(sea.id),
  })
  return { map, picture, sea }
}

describe('the maps of the library', () => {
  it('lists them from the oldest, and deletes them', async () => {
    const first = await library.addMap(createWorldMap('Zefiro'))
    await library.addMap(createWorldMap('Abisso'))
    const names = async () => (await library.listMaps()).map((m) => m.name)
    expect(await names()).toEqual(['Zefiro', 'Abisso'])
    await library.deleteMap(first.id)
    expect(await names()).toEqual(['Abisso'])
  })

  it('two writers each keep what the other changed', async () => {
    const { map } = await seed()
    await Promise.all([
      library.updateMap(map.id, { cells: { '1,1': 3 } }),
      library.updateMap(map.id, { showLevels: true }),
    ])
    expect(await library.getMap(map.id)).toMatchObject({ cells: { '1,1': 3 }, showLevels: true })
  })

  it('stores nothing that is not a map, and brings back no deleted one', async () => {
    const { map } = await seed()
    await expect(library.updateMap(map.id, { name: '  ' })).rejects.toThrow(/name/)
    await library.deleteMap(map.id)
    await library.updateMap(map.id, { name: 'Altra' })
    expect(await library.listMaps()).toEqual([])
  })

  it('counts its files as used, and does without the ones deleted', async () => {
    const { map, picture, sea } = await seed()
    await library.updateMap(map.id, { cells: { '1,1': 3 } })
    expect(await library.assetUsage(picture.id)).toBe(1)
    expect(await library.assetUsage(sea.id)).toBe(1)
    await library.deleteAsset(sea.id)
    await library.deleteAsset(picture.id)
    expect(await library.getMap(map.id)).toMatchObject({
      picture: null,
      audio: { music: [], defaultMusicId: null },
      cells: { '1,1': 3 },
    })
  })

  it('opens a library made before the maps (v10)', async () => {
    const name = `test-map-library-old-${dbCount}`
    const old = new Dexie(name)
    old.version(10).stores({
      units: 'id, kind, name',
      areas: 'id, order',
      scenes: 'id, areaId, [areaId+order], name',
      assets: 'id, role, kind, name',
      assetBlobs: 'id',
      effects: 'id, name',
      settings: 'key',
      clocks: 'id, sceneId',
    })
    await old.table('settings').put({ key: 'x', value: 1 })
    old.close()

    const updated = createLibrary(new LibraryDb(name))
    expect(await updated.listMaps()).toEqual([])
    expect(await updated.db.settings.get('x')).toEqual({ key: 'x', value: 1 })
    await updated.addMap(createWorldMap('Terre note'))
    expect(await updated.listMaps()).toHaveLength(1)
    await updated.db.delete()
  })
})
