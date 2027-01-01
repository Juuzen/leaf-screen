import { liveQuery } from 'dexie'
import { useEffect } from 'react'

import { library as defaultLibrary, type Library } from '@/app/library/library'
import {
  battleStore as defaultBattleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import { liveClock, noticeSeconds, type ShowState } from '@/domain'

import { onAirId, useOnAirId } from './onAir'

type Deps = { library?: Library; battleStore?: BattleStore; showStore?: ShowStore }

/**
 * Gives successes to a clock, or takes them away, and tells the players if the clock is theirs to
 * see: the campaign's, or of what is on air. Nothing happens while the party rests.
 */
export async function stepClock(
  id: string,
  delta: number,
  {
    library = defaultLibrary,
    battleStore = defaultBattleStore,
    showStore = defaultShowStore,
  }: Deps = {},
): Promise<void> {
  if (showStore.getState().show.rest) return
  const changed = await library.stepClock(id, delta)
  if (!changed) return
  const { clock, was } = changed
  if (clock.sceneId !== null && clock.sceneId !== onAirId(showStore, battleStore)) return
  showStore.getState().dispatch({ type: 'CLOCK_CHANGED', clock: liveClock(clock), was })
}

/** Keeps the clocks of the player screen in step with the library and with what is on air. */
function useClockSync() {
  const onAir = useOnAirId()
  useEffect(() => {
    const subscription = liveQuery(() => defaultLibrary.listClocksFor(onAir)).subscribe({
      next: (clocks) =>
        defaultShowStore
          .getState()
          .dispatch({ type: 'SYNC_CLOCKS', clocks: clocks.map(liveClock) }),
      error: (error: unknown) => console.error('Clocks query failed', error),
    })
    return () => subscription.unsubscribe()
  }, [onAir])
}

/**
 * The clocks of a scene or encounter end with it: when another scene takes its place, when the
 * encounter is over. A battle only covers the scene behind it, and closing the app closes
 * nothing: it empties the stores without a command, so `changes` says nothing. Returns the stop.
 */
export function endClocksWithScenes({
  library = defaultLibrary,
  battleStore = defaultBattleStore,
  showStore = defaultShowStore,
}: Deps = {}): () => void {
  const follow = <S>(
    store: {
      subscribe: (listener: (state: S, previous: S) => void) => () => void
      changes: { subscribe: (listener: () => void) => () => void }
    },
    idOf: (state: S) => string | null,
  ) => {
    let closed: string | null = null
    const stops = [
      store.subscribe((state, previous) => {
        const before = idOf(previous)
        closed = before !== idOf(state) ? before : null
      }),
      // Runs right after the change it is about.
      store.changes.subscribe(() => {
        if (!closed) return
        library.deleteClocksOf(closed).catch((error: unknown) => {
          console.error('Could not delete the clocks of a closed scene', error)
        })
        closed = null
      }),
    ]
    return () => stops.forEach((stop) => stop())
  }
  const stopScenes = follow(showStore, (s) => s.show.live?.sceneId ?? null)
  const stopEncounters = follow(battleStore, (s) => s.battle.encounterId)
  return () => {
    stopScenes()
    stopEncounters()
  }
}

/** Under the black screen or a rest a notice would go unseen: it waits. */
const isCovered = ({ rest, blackout }: ShowState) => rest !== null || blackout.on

/** Takes the notices off the player screen on time, one after the other. Returns the stop. */
export function startClockTimer({ showStore = defaultShowStore }: Deps = {}): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const sync = () => {
    clearTimeout(timer)
    const { show } = showStore.getState()
    const [notice] = show.clocks.notices
    if (!notice || isCovered(show)) return
    timer = setTimeout(
      () => showStore.getState().dispatch({ type: 'NEXT_CLOCK_NOTICE' }),
      noticeSeconds(notice) * 1000,
    )
  }
  sync()
  const unsubscribe = showStore.subscribe(({ show }, { show: before }) => {
    if (
      show.clocks.notices[0]?.seq !== before.clocks.notices[0]?.seq ||
      isCovered(show) !== isCovered(before)
    ) {
      sync()
    }
  })
  return () => {
    unsubscribe()
    clearTimeout(timer)
  }
}

/** Everything the clocks do by themselves. Runs in the Master shell. */
export function useClocksOnAir(): void {
  useClockSync()
  useEffect(() => endClocksWithScenes(), [])
  useEffect(() => startClockTimer(), [])
}
