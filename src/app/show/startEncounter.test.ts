import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore, type BattleStore } from '@/app/store'
import {
  createEncounter,
  createUnit,
  DEFAULT_OUTCOMES,
  DEFAULT_SHOW_DEFAULTS,
  NO_OWN_OUTCOMES,
  type Encounter,
  type NewScene,
} from '@/domain'
import { LibraryDb } from '@/infra/library/libraryDb'

import { startEncounter } from './startEncounter'

let library: Library
let store: BattleStore
let dbCount = 0

const lyra = createUnit({ id: 'lyra', kind: 'party', name: 'Lyra', maxHp: 40, hp: 18 })
const goblin = createUnit({ id: 'gob', kind: 'enemy', name: 'Goblin', maxHp: 20 })

const add = async (id: string, changes: Partial<Encounter> = {}) =>
  (await library.addScene(
    { ...createEncounter(id, id), ...changes } as NewScene,
    null,
  )) as Encounter
const battle = () => store.getState().battle
const start = (encounter: Encounter, party = ['lyra']) =>
  startEncounter(encounter, party, { library, store })

beforeEach(async () => {
  library = createLibrary(new LibraryDb(`test-start-${++dbCount}`))
  store = createBattleStore({ storage: null })
  await Promise.all([library.saveUnit(lyra), library.saveUnit(goblin)])
})

afterEach(async () => {
  await library.db.delete()
})

describe('startEncounter', () => {
  it('starts the battle with everyone in it, and counts the sheets that are gone', async () => {
    const enemies = [
      { unitId: 'gob', count: 2 },
      { unitId: 'gone', count: 1 },
    ]
    expect(await start(await add('agguato', { enemies }))).toEqual({ ok: true, missing: 1 })
    expect(battle()).toMatchObject({ phase: 'active', encounterId: 'agguato' })
    expect(battle().combatants.map((c) => [c.name, c.hp])).toEqual([
      ['Lyra', 18],
      ['Goblin 1', 20],
      ['Goblin 2', 20],
    ])
  })

  it('takes the field with whoever was chosen, in their place in the formation', async () => {
    const formation = {
      transform: { x: 1500, y: 700, scale: 1, rotation: 0 },
      depth: null,
      flip: false,
    }
    await library.saveFormations({ lyra: formation })
    const agguato = await add('agguato', { enemies: [{ unitId: 'gob', count: 1 }] })
    expect(await start(agguato, [])).toEqual({ ok: true, missing: 0 })
    expect(battle().combatants.map((c) => c.name)).toEqual(['Goblin'])
    store.getState().dispatch({ type: 'END_ENCOUNTER' })
    await start(agguato, ['lyra'])
    expect(battle().combatants[0]).toMatchObject({
      name: 'Lyra',
      placement: formation.transform,
    })
  })

  it('each ending is as the encounter says, else as in the settings', async () => {
    const vinto = { ...DEFAULT_OUTCOMES.victory, text: 'Vinto', seconds: 20 }
    const general = { ...DEFAULT_OUTCOMES, victory: vinto }
    await library.saveShowDefaults({ ...DEFAULT_SHOW_DEFAULTS, outcomes: general })
    await start(await add('uno'))
    expect(battle().outcomes).toEqual(general)
    store.getState().dispatch({ type: 'END_ENCOUNTER' })
    const victory = { ...NO_OWN_OUTCOMES.victory, seconds: 5 }
    await start(await add('due', { outcomes: { ...NO_OWN_OUTCOMES, victory } }))
    expect(battle().outcomes.victory).toEqual({ ...vinto, seconds: 5 })
  })

  it('right after an ended battle, the party comes in with the PV it had left', async () => {
    await start(await add('uno'))
    const { dispatch } = store.getState()
    dispatch({ type: 'DAMAGE', id: battle().combatants[0]!.id, amount: 11 })
    dispatch({ type: 'END_BATTLE', outcome: { kind: 'victory', text: '' }, now: 0 })
    await start(await add('due'))
    expect(battle()).toMatchObject({ encounterId: 'due', combatants: [{ name: 'Lyra', hp: 7 }] })
  })

  it('leaves the battle in progress alone', async () => {
    await start(await add('uno'))
    expect((await start(await add('due'))).ok).toBe(false)
    expect(battle().encounterId).toBe('uno')
  })
})
