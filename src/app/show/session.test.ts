import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createLibrary, type Library } from '@/app/library/library'
import { createBattleStore, createShowStore } from '@/app/store'
import {
  createEmptyBattle,
  createEmptyShow,
  createNarrativeScene,
  createUnit,
  DEFAULT_SHOW_DEFAULTS,
  resolveLiveScene,
  type NarrativeScene,
} from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'
import { LibraryDb } from '@/infra/library/libraryDb'

import { enterBattle } from './battleLink'
import { openSession } from './session'

const molo = resolveLiveScene(
  {
    ...(createNarrativeScene('molo', 'Il molo') as NarrativeScene),
    areaId: 'a',
    order: 0,
    updatedAt: 0,
  },
  DEFAULT_SHOW_DEFAULTS,
)

let library: Library

/** The stores as the app finds them when it opens: read from localStorage. */
const stores = () => ({ battleStore: createBattleStore(), showStore: createShowStore() })

/** A fight over a scene, left as it was when the window went away. */
function leaveMidFight() {
  const { battleStore, showStore } = stores()
  showStore.getState().dispatch({ type: 'GO_LIVE', scene: molo })
  battleStore.getState().dispatch(
    startEncounterCommand({
      combatants: [{ id: 'c1', unitId: 'hero', name: 'Hero', side: 'ally', maxHp: 40 }],
    }),
  )
  battleStore.getState().dispatch({ type: 'DAMAGE', id: 'c1', amount: 25 })
  showStore.getState().dispatch(enterBattle(battleStore.getState().battle))
}

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  library = createLibrary(new LibraryDb(`session-${crypto.randomUUID()}`))
  await library.saveUnit(createUnit({ id: 'hero', kind: 'party', name: 'Hero', maxHp: 40 }))
})

afterEach(() => vi.unstubAllGlobals())

describe('opening the app', () => {
  it('starts with nothing on air, and the party keeps the PV of the fight', async () => {
    leaveMidFight()
    const reopened = stores()
    await openSession({ ...reopened, library })

    expect(reopened.battleStore.getState().battle).toEqual(createEmptyBattle())
    expect(reopened.showStore.getState().show).toEqual(createEmptyShow())
    expect((await library.getUnits(['hero'])).get('hero')).toMatchObject({ hp: 15 })
    // Nor does it come back with the next reload.
    expect(stores().showStore.getState().show.live).toBeNull()
  })

  it('a reload goes on from where it was', async () => {
    await openSession({ ...stores(), library })
    leaveMidFight()
    const reloaded = stores()
    await openSession({ ...reloaded, library })

    expect(reloaded.battleStore.getState().battle.phase).toBe('active')
    expect(reloaded.showStore.getState().show.mode).toBe('battle')
  })

  it('a second Master, opened over the first, leaves what is on air alone', async () => {
    const held = new Set<string>()
    vi.stubGlobal('navigator', {
      locks: {
        request: (
          name: string,
          { ifAvailable }: LockOptions,
          callback: LockGrantedCallback<void>,
        ) => {
          if (!held.has(name)) {
            held.add(name)
            void callback({ name, mode: 'exclusive' })
          } else if (ifAvailable) void callback(null)
        },
      },
    })
    await openSession({ ...stores(), library })
    leaveMidFight()

    sessionStorage.clear() // another tab has its own
    const second = stores()
    await openSession({ ...second, library })
    expect(second.battleStore.getState().battle.phase).toBe('active')
    expect(second.showStore.getState().show.mode).toBe('battle')
  })

  it('opens clean also when the sheets cannot be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(library, 'writeBackParty').mockRejectedValue(new Error('full'))
    leaveMidFight()
    const reopened = stores()
    await openSession({ ...reopened, library })
    expect(reopened.battleStore.getState().battle.phase).toBe('idle')
  })
})
