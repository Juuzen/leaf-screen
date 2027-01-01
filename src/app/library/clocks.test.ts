import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createNarrativeScene } from '@/domain'
import { LibraryDb } from '@/infra/library/libraryDb'

import { createLibrary, type Library } from './library'

let library: Library
let dbCount = 0
const add = (name: string, sceneId: string | null = null) =>
  library.addClock({ name, description: '', total: 6, done: 3, sceneId })
const names = async () => (await library.listClocks()).map((c) => c.name)

beforeEach(() => {
  library = createLibrary(new LibraryDb(`test-clock-library-${++dbCount}`))
})
afterEach(async () => {
  await library.db.delete()
})

describe('the clocks of the library', () => {
  it('lists those of the campaign and of one scene', async () => {
    await add('campagna')
    await add('molo', 'molo')
    await add('cripta', 'cripta')
    const of = async (id: string | null) => (await library.listClocksFor(id)).map((c) => c.name)
    expect(await of('molo')).toEqual(['campagna', 'molo'])
    expect(await of(null)).toEqual(['campagna'])
  })

  it('moves a clock, and shortens it with its successes', async () => {
    const { id } = await add('a')
    await library.editClock(id, { sceneId: 'molo', total: 2 })
    expect((await library.listClocks())[0]).toMatchObject({ sceneId: 'molo', total: 2, done: 2 })
  })

  it('follows its scene: copied with it, deleted with it', async () => {
    const area = await library.createArea('Porto')
    await library.addScene(createNarrativeScene('molo', 'Molo'), area.id)
    await add('campagna')
    await add('molo', 'molo')
    const copy = await library.duplicateScene('molo', 'Molo 2')
    expect(await library.listClocksFor(copy!.id)).toHaveLength(2)
    await library.deleteScene('molo')
    expect(await names()).toEqual(['campagna', 'molo'])
    await library.deleteArea(area.id, 'delete')
    expect(await names()).toEqual(['campagna'])
  })

  it('opens a library made before the clocks (v9)', async () => {
    const name = `test-clock-library-old-${dbCount}`
    const old = new Dexie(name)
    old.version(9).stores({
      units: 'id, kind, name',
      areas: 'id, order',
      scenes: 'id, areaId, [areaId+order], name',
      assets: 'id, role, kind, name',
      assetBlobs: 'id',
      effects: 'id, name',
      settings: 'key',
    })
    await old.table('settings').put({ key: 'x', value: 1 })
    old.close()
    const upgraded = createLibrary(new LibraryDb(name))
    expect(await upgraded.listClocks()).toEqual([])
    expect(await upgraded.db.settings.get('x')).toEqual({ key: 'x', value: 1 })
    await upgraded.db.delete()
  })
})
