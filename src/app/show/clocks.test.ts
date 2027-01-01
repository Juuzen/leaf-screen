import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore, createShowStore, type BattleStore, type ShowStore } from '@/app/store'
import { createEncounter, createNarrativeScene, liveClock, type Encounter } from '@/domain'
import { LibraryDb } from '@/infra/library/libraryDb'

import { endClocksWithScenes, startClockTimer, stepClock } from './clocks'
import { enterBattle } from './battleLink'
import { goLive } from './liveScene'
import { clearStage } from './session'
import { startEncounter } from './startEncounter'

let library: Library
let battleStore: BattleStore
let showStore: ShowStore
let stop = () => {}
let dbCount = 0

const add = (name: string, sceneId: string | null = null, done = 0) =>
  library.addClock({ name, description: '', total: 6, done, sceneId })
const names = async () => (await library.listClocks()).map((c) => c.name).sort()
const deps = () => ({ library, battleStore, showStore })
const notices = () => showStore.getState().show.clocks.notices

beforeEach(async () => {
  library = createLibrary(new LibraryDb(`test-clocks-${++dbCount}`))
  battleStore = createBattleStore({ storage: null })
  showStore = createShowStore({ storage: null })
  for (const id of ['molo', 'cripta']) await library.addScene(createNarrativeScene(id, id), null)
  await library.addScene(createEncounter('agguato', 'agguato'), null)
})

afterEach(async () => {
  stop()
  stop = () => {}
  vi.useRealTimers()
  await library.db.delete()
})

describe('stepClock', () => {
  it('tells the players of a campaign clock, with nothing on air', async () => {
    const { id } = await add('Assedio')
    await stepClock(id, 1, deps())
    expect(notices()).toMatchObject([{ was: 0, clock: { name: 'Assedio', done: 1 } }])
  })

  it('says nothing of a scene that is not on air', async () => {
    const { id } = await add('Rituale', 'cripta')
    await stepClock(id, 1, deps())
    expect((await library.listClocks())[0]!.done).toBe(1)
    expect(notices()).toEqual([])
    await goLive('cripta', { library, store: showStore, battleStore })
    await stepClock(id, 1, deps())
    expect(notices()).toHaveLength(1)
  })

  it('stays between none and all the successes', async () => {
    const { id } = await add('Assedio', null, 6)
    await stepClock(id, 1, deps())
    expect(notices()).toEqual([])
    await stepClock(id, -9, deps())
    expect((await library.listClocks())[0]!.done).toBe(0)
  })

  it('does nothing while the party rests', async () => {
    const { id } = await add('Assedio')
    const rest = { startedAt: 0, endsAt: 1, message: true, fade: null }
    showStore.getState().dispatch({ type: 'START_REST', rest })
    await stepClock(id, 1, deps())
    expect((await library.listClocks())[0]!.done).toBe(0)
  })
})

describe('the clocks of a scene', () => {
  const send = (id: string) => goLive(id, { library, store: showStore, battleStore })
  const fight = async () =>
    startEncounter((await library.getScene('agguato')) as Encounter, [], {
      library,
      store: battleStore,
      showStore,
    })

  beforeEach(async () => {
    await add('campagna')
    await add('del molo', 'molo')
    await add("dell'agguato", 'agguato')
    stop = endClocksWithScenes(deps())
    await send('molo')
  })

  it('end when another scene takes its place', async () => {
    await send('molo')
    expect(await names()).toContain('del molo')
    await send('cripta')
    await vi.waitFor(async () => expect(await names()).toEqual(['campagna', "dell'agguato"]))
  })

  it('outlive a battle over it; those of the encounter end with the encounter', async () => {
    await fight()
    showStore.getState().dispatch(enterBattle(battleStore.getState().battle))
    showStore.getState().dispatch({ type: 'EXIT_BATTLE' })
    expect(await names()).toHaveLength(3)
    battleStore.getState().dispatch({ type: 'END_ENCOUNTER' })
    await vi.waitFor(async () => expect(await names()).toEqual(['campagna', 'del molo']))
  })

  it('outlive the closing of the app', async () => {
    await fight()
    await clearStage(deps())
    await send('cripta')
    await fight()
    expect(await names()).toHaveLength(3)
  })
})

describe('startClockTimer', () => {
  const change = (id: string, done: number) =>
    showStore.getState().dispatch({
      type: 'CLOCK_CHANGED',
      clock: liveClock({
        id,
        name: id,
        description: '',
        total: 6,
        done,
        sceneId: null,
        createdAt: 0,
        updatedAt: 0,
      }),
      was: done - 1,
    })
  const waiting = () => notices().map((n) => n.clock.id)

  beforeEach(() => {
    vi.useFakeTimers()
    stop = startClockTimer({ showStore })
  })

  it('shows one notice after the other, longer when a clock completes', () => {
    change('a', 1)
    change('b', 6)
    vi.advanceTimersByTime(4000)
    expect(waiting()).toEqual(['b'])
    vi.advanceTimersByTime(4000)
    expect(waiting()).toEqual(['b'])
    vi.advanceTimersByTime(1500)
    expect(waiting()).toEqual([])
  })

  it('starts over when the same clock changes again', () => {
    change('a', 1)
    vi.advanceTimersByTime(3000)
    change('a', 2)
    vi.advanceTimersByTime(3000)
    expect(waiting()).toEqual(['a'])
    vi.advanceTimersByTime(1000)
    expect(waiting()).toEqual([])
  })

  it('waits for the black screen to lift', () => {
    showStore.getState().dispatch({ type: 'SET_BLACKOUT', on: true })
    change('a', 1)
    vi.advanceTimersByTime(60_000)
    expect(waiting()).toEqual(['a'])
    showStore.getState().dispatch({ type: 'SET_BLACKOUT', on: false })
    vi.advanceTimersByTime(4000)
    expect(waiting()).toEqual([])
  })
})
