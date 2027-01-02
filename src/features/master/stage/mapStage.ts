import { create } from 'zustand'

import { openMap } from '@/app/show/worldMap'
import { showStore } from '@/app/store'
import { WHOLE_MAP, type MapView } from '@/domain'

import { useRegia } from './regiaStore'

/** How often, at most, the player screen is told that the GM moved the map: it glides between. */
const VIEW_EVERY_MS = 100

/** How the GM looks at the map selected in the Regia. What the players see of it is in the map. */
type MapStage = {
  view: MapView
  /** The players see what the GM frames. */
  follow: boolean
  showGrid: boolean
  showLevels: boolean
  showTexts: boolean
  /** The next click on the map puts the party there. */
  placing: boolean
}

export const useMapStage = create<MapStage>()(() => ({
  view: WHOLE_MAP,
  follow: true,
  showGrid: true,
  showLevels: true,
  showTexts: true,
  placing: false,
}))

export const setPlacing = (placing: boolean) => useMapStage.setState({ placing })

/** The map selected in the Regia, if it is the open one and the players follow it. */
function followed(): boolean {
  const { map } = showStore.getState().show
  return map !== null && map.mapId === useRegia.getState().mapId && useMapStage.getState().follow
}

let timer: ReturnType<typeof setTimeout> | undefined

function sendView() {
  if (timer !== undefined || !followed()) return
  timer = setTimeout(() => {
    timer = undefined
    // Meanwhile the map may have been closed, or another one selected.
    if (!followed()) return
    showStore.getState().dispatch({ type: 'SET_MAP_VIEW', view: useMapStage.getState().view })
  }, VIEW_EVERY_MS)
}

export function setMapView(view: MapView) {
  useMapStage.setState({ view })
  sendView()
}

/** Turned on, the players go at once where the GM is. */
export function setFollow(follow: boolean) {
  useMapStage.setState({ follow })
  sendView()
}

/** Selects a map: whole, or as the players are seeing it. */
export function selectMap(mapId: string) {
  if (useRegia.getState().mapId === mapId) return
  const { map } = showStore.getState().show
  useRegia.getState().openMap(mapId)
  useMapStage.setState({ view: map?.mapId === mapId ? map.view : WHOLE_MAP })
}

/** "Manda in onda" of the selected map: as the GM frames it, or whole. */
export function sendMap(mapId: string) {
  const { view, follow } = useMapStage.getState()
  openMap(mapId, follow ? view : WHOLE_MAP).catch((error: unknown) =>
    console.error('Could not open the map', error),
  )
}
