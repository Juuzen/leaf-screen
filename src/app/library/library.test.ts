import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  NO_AUDIO,
  createNarrativeScene,
  createProfile,
  createUnit,
  NO_OWN_OUTCOMES,
  type Encounter,
} from '@/domain'
import { LibraryDb } from '@/infra/library/libraryDb'

import { createLibrary, type Library } from './library'

let lib: Library
let dbCount = 0

const lyra = createUnit({ id: 'lyra', kind: 'party', name: 'Lyra', maxHp: 40, maxMp: 30 })
const bastian = createUnit({ id: 'bastian', kind: 'party', name: 'Bastian', maxHp: 60 })
const goblin = createUnit({ id: 'gob', kind: 'enemy', name: 'Goblin', maxHp: 20, tag: 'Bestia' })

const scene: Encounter = {
  id: 'porto',
  kind: 'battle',
  fadeSeconds: null,
  outcomes: NO_OWN_OUTCOMES,
  areaId: 'area',
  order: 0,
  name: 'Agguato al porto',
  labels: [],
  enemies: [{ unitId: 'gob', count: 3 }],
  backgroundAssetId: null,
  audio: NO_AUDIO,
  intro: null,
  effects: [],
  transition: null,
  layout: {},
  updatedAt: 0,
}

describe('library', () => {
  beforeEach(() => {
    lib = createLibrary(new LibraryDb(`test-library-${++dbCount}`), () => 1000)
  })

  afterEach(async () => {
    await lib.db.delete()
  })

  it('saves sheets with a timestamp and lists them by kind, sorted by name', async () => {
    await lib.saveUnit(lyra)
    await lib.saveUnit(bastian)
    await lib.saveUnit(goblin)
    const party = await lib.listUnits('party')
    expect(party.map((u) => u.name)).toEqual(['Bastian', 'Lyra'])
    expect(party[0]?.updatedAt).toBe(1000)
    expect((await lib.listUnits('enemy')).map((u) => u.name)).toEqual(['Goblin'])
  })

  it('refuses invalid sheets and skips corrupt rows when reading', async () => {
    await expect(lib.saveUnit({ ...goblin, maxHp: 0 })).rejects.toBeInstanceOf(Error)
    await lib.db.units.put({ ...goblin, id: 'broken', name: '' })
    await lib.saveUnit(goblin)
    expect((await lib.listUnits('enemy')).map((u) => u.id)).toEqual(['gob'])
  })

  it('reads sheets saved before the profile and the text of abilities existed', async () => {
    const { profile: _profile, ...oldGoblin } = goblin
    const oldAbility = {
      id: 'claw',
      name: 'Artiglio',
      effect: 'slash',
      kind: 'damage',
      statuses: [],
      mpCostHint: null,
      amountHint: 10,
    }
    await lib.db.units.put({ ...oldGoblin, abilities: [oldAbility] } as never)
    const [read] = await lib.listUnits('enemy')
    expect(read).toMatchObject({
      profile: null,
      abilities: [{ name: 'Artiglio', text: '', check: null, target: '', duration: '' }],
    })
  })

  it('reads sheets saved before the turns of a round existed', async () => {
    const { turns: _turns, ...oldGoblin } = goblin
    await lib.db.units.put(oldGoblin as never)
    expect(await lib.listUnits('enemy')).toMatchObject([{ id: 'gob', turns: 1 }])
  })

  it('reads profiles saved before initiative, villain and gear existed', async () => {
    const {
      initiativeBonus: _i,
      villain: _v,
      phases: _p,
      multipart: _m,
      ...oldProfile
    } = createProfile()
    const rules = [{ id: 'r', name: 'Smoulder', text: 'It burns.' }]
    await lib.db.units.put({ ...goblin, profile: { ...oldProfile, rules } } as never)
    const [read] = await lib.listUnits('enemy')
    expect(read?.profile).toEqual({
      ...createProfile(),
      rules: [{ ...rules[0], section: 'special' }],
    })
  })

  it('saving a scene drops the layout of sprites no longer in it', async () => {
    const sprite = {
      transform: { x: 300, y: 600, scale: 1, rotation: 0 },
      depth: null,
      flip: false,
    }
    const saved = await lib.saveScene({
      ...scene,
      enemies: [{ unitId: 'gob', count: 1 }],
      layout: { 'enemy:gob:1': sprite, 'enemy:gob:3': sprite },
    })
    expect(Object.keys(saved.layout)).toEqual(['enemy:gob:1'])
  })

  it('deleting a sheet removes it from the scenes that used it', async () => {
    await Promise.all([lib.saveUnit(lyra), lib.saveUnit(bastian), lib.saveUnit(goblin)])
    await lib.saveScene(scene)
    await lib.deleteUnit('gob')
    const [saved] = await lib.listScenes()
    expect(saved).toMatchObject({ enemies: [], layout: {} })
  })

  it('writes party PV/PM back (clamped) and Riposo restores everyone', async () => {
    await Promise.all([lib.saveUnit(lyra), lib.saveUnit(goblin)])
    await lib.writeBackParty([
      { unitId: 'lyra', hp: 7, mp: 99 },
      { unitId: 'gob', hp: 1, mp: 0 },
    ])
    const units = await lib.getUnits(['lyra', 'gob'])
    expect(units.get('lyra')).toMatchObject({ hp: 7, mp: 30 })
    expect(units.get('gob')).toMatchObject({ hp: 20 })

    await lib.restParty()
    expect((await lib.getUnits(['lyra'])).get('lyra')).toMatchObject({ hp: 40, mp: 30 })
  })
})

describe('party formation', () => {
  beforeEach(async () => {
    lib = createLibrary(new LibraryDb(`test-library-${++dbCount}`), () => 1000)
    await lib.saveUnit(lyra)
    await lib.saveUnit(bastian)
  })
  afterEach(async () => {
    await lib.db.delete()
  })

  it('saves where the characters stand, leaving the rest of their sheets alone', async () => {
    await lib.writeBackParty([{ unitId: 'lyra', hp: 7, mp: 3 }])
    const formation = {
      transform: { x: 1500, y: 700, scale: 1, rotation: 0 },
      depth: null,
      flip: false,
    }
    await lib.saveFormations({ lyra: formation, gone: formation })
    const units = await lib.getUnits(['lyra', 'bastian', 'gone'])
    expect(units.get('lyra')).toMatchObject({ formation, hp: 7, mp: 3 })
    expect(units.get('bastian')?.formation.transform).toBeNull()
    expect(units.has('gone')).toBe(false)
  })

  it('an older copy of the sheet does not bring back an older place on the field', async () => {
    const [, open] = await lib.listUnits('party')
    const formation = { transform: null, depth: 2, flip: true }
    await lib.saveFormations({ lyra: formation })
    await lib.setFielded('lyra', false)
    await lib.saveSheet({ ...open!, name: 'Lyra la Rossa' })
    expect((await lib.getUnits(['lyra'])).get('lyra')).toMatchObject({
      name: 'Lyra la Rossa',
      formation,
      fielded: false,
    })
  })

  it('remembers who takes the field unless the GM says otherwise', async () => {
    await lib.setFielded('lyra', false)
    const party = await lib.listUnits('party')
    expect(party.map((u) => [u.name, u.fielded])).toEqual([
      ['Bastian', true],
      ['Lyra', false],
    ])
  })
})

describe('library database upgrade', () => {
  it('v3 moves mirroring from the sheets to the scenes that use them', async () => {
    const name = `test-library-upgrade-${++dbCount}`
    const v2 = new Dexie(name)
    v2.version(2).stores({
      units: 'id, kind, name',
      scenes: 'id, name',
      assets: 'id, role, kind, name',
      assetBlobs: 'id',
      effects: 'id, name',
      settings: 'key',
    })
    const { layout: _none, ...rest } = scene
    const oldScene = { ...rest, partyUnitIds: ['lyra', 'bastian'] }
    await v2.table('units').bulkPut([
      { ...lyra, flipSprite: true },
      { ...bastian, flipSprite: false },
      { ...goblin, flipSprite: true },
    ])
    await v2.table('scenes').put(oldScene)
    v2.close()

    const upgraded = createLibrary(new LibraryDb(name))
    const [saved] = await upgraded.listEncounters()
    const flipped = { transform: null, depth: null, flip: true }
    expect(saved?.layout).toEqual({
      'enemy:gob:1': flipped,
      'enemy:gob:2': flipped,
      'enemy:gob:3': flipped,
    })
    const raw = await upgraded.db.units.get('lyra')
    expect(raw).not.toHaveProperty('flipSprite')
    await upgraded.db.delete()
  })

  it('v9 takes the party out of the encounters, leaving the enemies where they stand', async () => {
    const name = `test-library-upgrade-${++dbCount}`
    const v8 = new Dexie(name)
    v8.version(8).stores({
      units: 'id, kind, name',
      areas: 'id, order',
      scenes: 'id, areaId, [areaId+order], name',
      assets: 'id, role, kind, name',
      assetBlobs: 'id',
      effects: 'id, name',
      settings: 'key',
    })
    const sprite = { transform: { x: 300, y: 600, scale: 1, rotation: 0 }, depth: 1, flip: true }
    const { labels: _none, ...old } = scene
    const { formation: _formation, fielded: _fielded, ...oldLyra } = lyra
    await v8.table('units').put(oldLyra)
    await v8.table('scenes').bulkPut([
      {
        ...old,
        partyUnitIds: ['lyra'],
        layout: { 'party:lyra': { ...sprite, flip: false }, 'enemy:gob:2': sprite },
      },
      { ...createNarrativeScene('molo', 'Il molo'), areaId: null, order: 0, updatedAt: 0 },
    ])
    v8.close()

    const upgraded = createLibrary(new LibraryDb(name))
    const raw = await upgraded.db.scenes.get('porto')
    expect(raw).not.toHaveProperty('partyUnitIds')
    expect(raw).toMatchObject({ enemies: scene.enemies, layout: { 'enemy:gob:2': sprite } })
    expect(Object.keys((raw as Encounter).layout)).toEqual(['enemy:gob:2'])
    expect(await upgraded.listEncounters()).toMatchObject([{ name: scene.name, labels: [] }])
    expect(await upgraded.getScene('molo')).toMatchObject({ kind: 'narrative' })
    // The characters start again from the automatic formation, and take the field.
    expect(await upgraded.listUnits('party')).toMatchObject([
      { formation: { transform: null }, fielded: true },
    ])
    await upgraded.db.delete()
  })
})
