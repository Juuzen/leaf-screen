import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore, createShowStore, type BattleStore, type ShowStore } from '@/app/store'
import { combatantFromUnit, createProfile, createUnit, type Unit } from '@/domain'
import { LibraryDb } from '@/infra/library/libraryDb'

import { linkBattleToShow } from './battleLink'
import { showStudy } from './study'

let library: Library
let battleStore: BattleStore
let showStore: ShowStore
let stop: () => void
let dbCount = 0

const wyrm: Unit = createUnit({
  id: 'wyrm',
  kind: 'enemy',
  name: 'Viverna',
  maxHp: 100,
  profile: createProfile(),
})
const deps = () => ({ library, battleStore, showStore })
const study = () => showStore.getState().show.study

beforeEach(async () => {
  library = createLibrary(new LibraryDb(`test-study-${++dbCount}`))
  battleStore = createBattleStore({ storage: null })
  showStore = createShowStore({ storage: null })
  stop = linkBattleToShow({ battleStore, showStore, library })
  await library.saveUnit(wyrm)
  const { dispatch } = battleStore.getState()
  dispatch({ type: 'ADD_COMBATANT', combatant: combatantFromUnit(wyrm, 'w1', 'Viverna 1') })
  dispatch({ type: 'ADD_COMBATANT', combatant: combatantFromUnit(wyrm, 'w2', 'Viverna 2') })
  dispatch({
    type: 'ADD_COMBATANT',
    combatant: { id: 'q', name: 'Ombra', side: 'enemy', maxHp: 9 },
  })
})

afterEach(async () => {
  stop()
  // The end of a battle reads its music from here: let it finish before the database goes.
  await library.getSoundSettings()
  await library.getShowDefaults()
  await library.db.delete()
})

describe('showStudy', () => {
  it('waits for the battle to be on the screen', async () => {
    expect(await showStudy('w1', 1, deps())).toBe(false)
    expect(study()).toBeNull()
  })

  it('remembers the level reached, for every copy of the sheet', async () => {
    battleStore.getState().dispatch({ type: 'START_BATTLE' })
    expect(await showStudy('w1', undefined, deps())).toBe(true)
    expect(study()).toMatchObject({ name: 'Viverna', level: 1 })
    await showStudy('w1', 2, deps())
    showStore.getState().dispatch({ type: 'SET_STUDY', study: null })
    await showStudy('w2', undefined, deps())
    expect(study()).toMatchObject({ combatantId: 'w2', level: 2 })
  })

  it('stops at the levels there is something to show for', async () => {
    battleStore.getState().dispatch({ type: 'START_BATTLE' })
    await showStudy('w1', 3, deps())
    expect(study()?.level).toBe(2)
    await showStudy('q', 3, deps())
    expect(study()).toMatchObject({ name: 'Ombra', level: 1 })
  })

  it('shows nothing if the battle ends while the sheet is being read', async () => {
    battleStore.getState().dispatch({ type: 'START_BATTLE' })
    const pending = showStudy('w1', 1, deps())
    battleStore.getState().dispatch({ type: 'END_BATTLE', outcome: { kind: 'flee', text: '' } })
    expect(await pending).toBe(false)
    expect(study()).toBeNull()
  })

  it('closes when the battle ends, so the banner is seen', async () => {
    battleStore.getState().dispatch({ type: 'START_BATTLE' })
    await showStudy('w1', 1, deps())
    battleStore.getState().dispatch({ type: 'END_BATTLE', outcome: { kind: 'flee', text: '' } })
    expect(study()).toBeNull()
    expect(showStore.getState().show.mode).toBe('battle')
  })
})
