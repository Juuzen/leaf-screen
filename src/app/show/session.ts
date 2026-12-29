import { z } from 'zod'

import { library as defaultLibrary, type Library } from '@/app/library/library'
import {
  battleStore as defaultBattleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import { createEmptyBattle, createEmptyShow, partyLeavingField } from '@/domain'
import { STORAGE_KEYS } from '@/shared/lib/storageKeys'

type Deps = { battleStore?: BattleStore; showStore?: ShowStore; library?: Library }

/** Stops whatever is on air: the party takes its PV/PM back to the sheets, the screen is black. */
export async function clearStage({
  battleStore = defaultBattleStore,
  showStore = defaultShowStore,
  library = defaultLibrary,
}: Deps = {}): Promise<void> {
  const empty = createEmptyBattle()
  try {
    // Awaited: the window may be about to close.
    await library.writeBackParty(partyLeavingField(battleStore.getState().battle, empty))
  } catch (error) {
    console.error('Could not save party PV/PM to the sheets', error)
  }
  // In this order: the end of the battle finds no scene to bring back.
  showStore.setState({ show: createEmptyShow() })
  battleStore.setState({ battle: empty, lastError: null })
}

/**
 * Marks this window as an open Master until it closes, and tells whether it is the only one: a
 * browser can have more, in several tabs. With `wait` it queues behind the others instead.
 */
function holdMaster({ wait }: { wait: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    if (!navigator.locks) return resolve(true)
    void navigator.locks.request(STORAGE_KEYS.session, { ifAvailable: !wait }, (lock) => {
      resolve(lock !== null)
      return lock ? new Promise<void>(() => {}) : undefined
    })
  })
}

/**
 * Runs before the Master is drawn. A reload goes on from where it was; an app opened anew starts
 * with nothing on air, however it was closed. sessionStorage tells them apart: it outlives a
 * reload, not the window. A second Master takes up what the first has on air.
 */
export async function openSession(deps: Deps = {}): Promise<void> {
  const reloaded = sessionStorage.getItem(STORAGE_KEYS.session) !== null
  if (!reloaded && (await holdMaster({ wait: false }))) await clearStage(deps)
  else void holdMaster({ wait: true })
  sessionStorage.setItem(STORAGE_KEYS.session, 'open')
}

const LastAreaSchema = z.object({ areaId: z.string().min(1).nullable() })

/** The area something last went on air from; a null id stands for the scenes in no area. */
export function rememberArea(areaId: string | null): void {
  localStorage.setItem(STORAGE_KEYS.lastArea, JSON.stringify({ areaId }))
}

export function readLastArea(): { areaId: string | null } | null {
  try {
    return LastAreaSchema.parse(JSON.parse(localStorage.getItem(STORAGE_KEYS.lastArea) ?? ''))
  } catch {
    return null // never written, or not ours
  }
}
