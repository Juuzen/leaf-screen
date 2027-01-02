import { liveQuery } from 'dexie'
import { useEffect } from 'react'
import { useStore } from 'zustand'

import { library as defaultLibrary, type Library } from '@/app/library/library'
import { showStore as defaultShowStore, type BattleStore, type ShowStore } from '@/app/store'
import {
  cellAt,
  centreMap,
  fitsGrid,
  isLastDay,
  levelAt,
  looksLeft,
  MAX_MAP_ZOOM,
  MAX_TRAVEL_DAYS,
  placeMap,
  planTravel,
  resolveTrack,
  shownTravel,
  startDay,
  tellDay,
  todaysOutcome,
  travelPlace,
  WALK_SECONDS,
  WHOLE_MAP,
  type LiveTravel,
  type MapPicture,
  type MapPoint,
  type MapView,
  type ShowState,
  type TravelOutcome,
  type WorldMap,
} from '@/domain'

import { openMap } from './worldMap'

type Deps = { library?: Library; store?: ShowStore; battleStore?: BattleStore }

const SCREEN = { width: 1920, height: 1080 }
/** How large a cell is on the player screen when the journey opens: the next days are in sight. */
const CELL_ON_SCREEN = 150

const travelOf = (store: ShowStore) => store.getState().show.travel
const warn = (error: unknown) => console.error('Could not go on with the journey', error)

/** The map around the party, close enough to see where it goes. */
function viewOn({ grid }: WorldMap, picture: MapPicture, at: MapPoint): MapView {
  const fit = placeMap(SCREEN, picture, WHOLE_MAP).width / picture.width
  const zoom = Math.min(Math.max(CELL_ON_SCREEN / (grid.size * fit), 1), MAX_MAP_ZOOM)
  return centreMap(SCREEN, picture, at, zoom)
}

/**
 * "Viaggio del party": the map it is on opens around it, for the GM to choose a path. Returns
 * whether it did: not with the party on no map, nor during a battle or a rest.
 */
export async function beginTravel(deps: Deps = {}): Promise<boolean> {
  const { library = defaultLibrary, store = defaultShowStore } = deps
  if (travelOf(store)) return false
  const { place, left } = await library.getWorldParty()
  const map = place && (await library.getMap(place.mapId))
  if (!place || !map?.picture) return false
  const from = cellAt(map.grid, place).centre
  if (!(await openMap(map.id, viewOn(map, map.picture, from), deps))) return false
  store.getState().dispatch({ type: 'SET_TRAVEL', travel: planTravel(map.id, from, left) })
  return true
}

/** The cells to go through, in order, the one the party is in first. */
export function setTravelPath(
  cells: readonly MapPoint[],
  { store = defaultShowStore }: Deps = {},
): void {
  const travel = travelOf(store)
  if (travel?.phase !== 'planning' || cells.length === 0) return
  const path = cells.slice(0, MAX_TRAVEL_DAYS + 1)
  store.getState().dispatch({ type: 'SET_TRAVEL', travel: { ...travel, cells: path } })
}

/** The path as it is, and its map; null when there is no journey, or the map has gone. */
async function current({ library = defaultLibrary, store = defaultShowStore }: Deps) {
  const mapId = travelOf(store)?.mapId
  const map = mapId && (await library.getMap(mapId))
  // Read after the library: the GM may have pressed something else meanwhile.
  const travel = travelOf(store)
  if (!map || !map.picture || travel?.mapId !== map.id) return null
  return { travel, map, picture: map.picture }
}

/** The camera goes where the party is, as near as the players were seeing it. */
const follow = (store: ShowStore, picture: MapPicture, travel: LiveTravel): MapView =>
  centreMap(
    SCREEN,
    picture,
    travelPlace(travel),
    store.getState().show.map?.view.zoom ?? WHOLE_MAP.zoom,
  )

/** Where the party goes through is known from then on: the fog can stay away from it. */
async function visit({ library = defaultLibrary }: Deps, map: WorldMap, at: MapPoint) {
  const { key } = cellAt(map.grid, at)
  if (map.visited[key]) return
  await library.updateMap(map.id, ({ visited }) => ({ visited: { ...visited, [key]: true } }))
}

/** The players agree on the path: the first roll. */
export async function approveTravel(deps: Deps = {}): Promise<void> {
  const { store = defaultShowStore } = deps
  const now = await current(deps)
  if (now?.travel.phase !== 'planning' || now.travel.cells.length < 2) return
  const travel = startDay(now.travel, 1, now.map)
  const view = follow(store, now.picture, travel)
  store.getState().dispatch({ type: 'SET_TRAVEL', travel, view })
  await visit(deps, now.map, travelPlace(travel))
}

/** How the roll went: the party walks into the cell of today, and there it happens. */
export async function tellTravel(outcome: TravelOutcome, deps: Deps = {}): Promise<void> {
  const { library = defaultLibrary, store = defaultShowStore } = deps
  const { marker } = await library.getWorldParty()
  const now = await current(deps)
  if (!now || now.travel.phase === 'planning') return
  const travel = tellDay(now.travel, outcome, Date.now(), WALK_SECONDS[marker])
  const walks = now.travel.phase === 'rolling'
  const view = walks ? follow(store, now.picture, travel) : undefined
  store.getState().dispatch({ type: 'SET_TRAVEL', travel, view })
  if (!walks) return
  const { x, y } = travelPlace(travel)
  const place = { mapId: now.map.id, x, y }
  await library.updateWorldParty({ place, left: looksLeft(travel) })
  await visit(deps, now.map, place)
}

/** The next roll, or the end: the path goes and the map stays. */
const nextDay = (travel: LiveTravel, map: WorldMap): LiveTravel | null =>
  isLastDay(travel) ? null : startDay(travel, travel.day + 1, map)

export async function continueTravel(deps: Deps = {}): Promise<void> {
  const { store = defaultShowStore } = deps
  const now = await current(deps)
  if (now?.travel.phase !== 'outcome') return
  store.getState().dispatch({ type: 'SET_TRAVEL', travel: nextDay(now.travel, now.map) })
}

/** The party stays in the cell it has reached, looking where it was about to go. */
export async function stopTravel({
  library = defaultLibrary,
  store = defaultShowStore,
}: Deps = {}): Promise<void> {
  const travel = travelOf(store)
  if (!travel) return
  store.getState().dispatch({ type: 'SET_TRAVEL', travel: null })
  if (travel.phase !== 'planning') await library.updateWorldParty({ left: looksLeft(travel) })
}

/** Back on the map from a scene or an encounter: what was being told is over, so on with the next. */
export async function resumeTravel(deps: Deps = {}): Promise<boolean> {
  const { store = defaultShowStore } = deps
  const now = await current(deps)
  if (!now) return false
  const { travel, map, picture } = now
  if (!(await openMap(map.id, viewOn(map, picture, travelPlace(travel)), deps))) return false
  // At once, or the players would be told of it again.
  if (travel.phase === 'outcome') {
    store.getState().dispatch({ type: 'SET_TRAVEL', travel: nextDay(travel, map) })
  }
  return true
}

/** Under a rest or the black screen nothing moves. */
const isCovered = ({ rest, blackout }: ShowState) => rest !== null || blackout.on

/**
 * What the journey does by itself: when the party arrives the music of the outcome starts, and a
 * day with nothing to tell ends after a while. The Master decides both, as for the battles (see
 * startBattleTimer). Returns the stop.
 */
export function startTravelTimer(deps: Deps = {}): () => void {
  const { library = defaultLibrary, store = defaultShowStore } = deps
  let timers: ReturnType<typeof setTimeout>[] = []
  const at = (time: number, act: () => Promise<void>) =>
    timers.push(setTimeout(() => void act().catch(warn), Math.max(0, time - Date.now())))

  const tell = async (outcome: TravelOutcome) => {
    const { travel } = await library.getSoundSettings()
    const music = outcome === 'none' ? null : travel[outcome]
    const asset = music?.assetId ? await library.getAsset(music.assetId) : undefined
    const { musicFadeSeconds } = await library.getShowDefaults()
    const track =
      music && asset
        ? { ...resolveTrack(asset.id, asset, musicFadeSeconds), loop: music.loop }
        : null
    store.getState().dispatch({ type: 'TELL_TRAVEL', outcome, track })
  }
  const sync = () => {
    timers.forEach(clearTimeout)
    timers = []
    const { show } = store.getState()
    const travel = shownTravel(show)
    const outcome = travel && todaysOutcome(travel)
    if (!outcome || isCovered(show)) return
    if (travel.telling?.outcome !== outcome) at(travel.arrivesAt, () => tell(outcome))
    if (travel.goesOnAt !== null) at(travel.goesOnAt, () => continueTravel(deps))
  }
  sync()
  const unsubscribe = store.subscribe(({ show }, { show: before }) => {
    if (shownTravel(show) !== shownTravel(before) || isCovered(show) !== isCovered(before)) {
      sync()
    }
  })
  return () => {
    unsubscribe()
    timers.forEach(clearTimeout)
  }
}

/**
 * The map was edited under the journey. Another difficulty is another die; another grid, or no map
 * at all, leaves no path to follow.
 */
export function keepTravel(map: WorldMap | undefined, deps: Deps = {}): void {
  const { store = defaultShowStore } = deps
  const travel = travelOf(store)
  if (!travel || (map && map.id !== travel.mapId)) return
  if (!map?.picture || !fitsGrid(travel, map.grid)) {
    stopTravel(deps).catch(warn)
    return
  }
  const today = travel.cells[travel.day]
  const level = today ? levelAt(map, today) : 0
  if (travel.phase === 'rolling' && level !== travel.level) {
    store.getState().dispatch({ type: 'SET_TRAVEL', travel: { ...travel, level } })
  }
}

/** Everything the journey does by itself. Runs in the Master shell. */
export function useTravelOnAir(): void {
  const mapId = useStore(defaultShowStore, (s) => s.show.travel?.mapId ?? null)
  useEffect(() => startTravelTimer(), [])
  useEffect(() => {
    if (!mapId) return
    const subscription = liveQuery(() => defaultLibrary.getMap(mapId)).subscribe({
      next: (map) => keepTravel(map),
      error: warn,
    })
    return () => subscription.unsubscribe()
  }, [mapId])
}
