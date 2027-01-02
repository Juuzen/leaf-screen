import { liveQuery } from 'dexie'
import { useEffect } from 'react'
import { useStore } from 'zustand'

import { library as defaultLibrary, type Library } from '@/app/library/library'
import {
  battleStore as defaultBattleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import { isResting, resolveMap, WHOLE_MAP, type MapSnapshot, type MapView } from '@/domain'

type Deps = { library?: Library; store?: ShowStore }

/** What a map of the library would put on air now; null without a picture, or without the map. */
async function snapshotOf(mapId: string, library: Library): Promise<MapSnapshot | null> {
  const [map, defaults, party] = await Promise.all([
    library.getMap(mapId),
    library.getShowDefaults(),
    library.getWorldParty(),
  ])
  if (!map) return null
  return resolveMap(map, defaults, await library.audioSources(map.audio), party)
}

/**
 * "Manda in onda" of a map: it opens over the scene, and over black when there is none. Not while
 * a battle is on, even behind a scene, nor during a rest. Returns whether it opened.
 */
export async function openMap(
  mapId: string,
  view: MapView = WHOLE_MAP,
  {
    library = defaultLibrary,
    store = defaultShowStore,
    battleStore = defaultBattleStore,
  }: Deps & { battleStore?: BattleStore } = {},
): Promise<boolean> {
  const map = await snapshotOf(mapId, library)
  const busy = battleStore.getState().battle.phase !== 'idle' || isResting(store.getState().show)
  if (!map || busy) return false
  store.getState().dispatch({ type: 'OPEN_MAP', map, view })
  return true
}

/**
 * Keeps the open map in step with the library: what the GM edits, shows or hides, and where the
 * party goes, is on the player screen at once. A map deleted meanwhile stays as it was. Runs in the
 * Master shell.
 */
export function useLiveMapRefresh({
  library = defaultLibrary,
  store = defaultShowStore,
}: Deps = {}): void {
  const mapId = useStore(store, (s) => s.show.map?.mapId ?? null)

  useEffect(() => {
    if (!mapId) return
    let last = ''
    const subscription = liveQuery(() => snapshotOf(mapId, library)).subscribe({
      next: (map) => {
        // The query runs again for any change to the maps, the files or the settings.
        const now = JSON.stringify(map)
        if (!map || now === last) return
        last = now
        store.getState().dispatch({ type: 'REFRESH_MAP', map })
      },
      error: (error: unknown) => console.error('Live map query failed', error),
    })
    return () => subscription.unsubscribe()
  }, [mapId, library, store])
}
