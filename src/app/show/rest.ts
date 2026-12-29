import { useEffect } from 'react'

import { library as defaultLibrary, type Library } from '@/app/library/library'
import {
  battleStore as defaultBattleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import { resolveRest } from '@/domain'

type Deps = { library?: Library; battleStore?: BattleStore; showStore?: ShowStore }

/**
 * "Riposo": the whole party back to full PV and PM, and the players told as the settings say.
 * Not during a battle, whose end would write the sheets over, nor twice at once. Returns
 * whether the party rests.
 */
export async function startRest({
  library = defaultLibrary,
  battleStore = defaultBattleStore,
  showStore = defaultShowStore,
}: Deps = {}): Promise<boolean> {
  const { rest: settings } = await library.getShowDefaults()
  const music = settings.musicAssetId ? await library.getAsset(settings.musicAssetId) : undefined
  const busy =
    battleStore.getState().battle.phase !== 'idle' || showStore.getState().show.rest !== null
  if (busy || !resolveRest(settings, music, 0)) return false
  await library.restParty()
  // From now: the music starts when the Display hears of it.
  const rest = resolveRest(settings, music, Date.now())!
  showStore.getState().dispatch({ type: 'START_REST', rest })
  return true
}

/**
 * Ends the rest on time. The Master decides it, as for the battles (see startBattleTimer).
 * Returns the stop.
 */
export function startRestTimer({ showStore = defaultShowStore }: Deps = {}): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const sync = () => {
    clearTimeout(timer)
    const { rest } = showStore.getState().show
    if (!rest) return
    const wait = Math.max(0, rest.endsAt - Date.now())
    timer = setTimeout(() => showStore.getState().dispatch({ type: 'END_REST' }), wait)
  }
  sync()
  const unsubscribe = showStore.subscribe((state, previous) => {
    if (state.show.rest !== previous.show.rest) sync()
  })
  return () => {
    unsubscribe()
    clearTimeout(timer)
  }
}

export function useRestTimer(): void {
  useEffect(() => startRestTimer(), [])
}
