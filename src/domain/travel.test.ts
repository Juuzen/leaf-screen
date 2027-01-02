import { describe, expect, it } from 'vitest'

import { createDefaultSoundSettings, DEFAULT_TRACK_INFO, SoundSettingsSchema } from './asset'
import { resolveTrack, singleTrack, type SceneAudio } from './audio'
import { cellAt, type GridShape, type MapPoint } from './mapGrid'
import { WHOLE_MAP } from './mapView'
import { createNarrativeScene, type NarrativeScene } from './scene'
import {
  applyShowCommand,
  createEmptyShow,
  resolveLiveScene,
  ShowStateSchema,
  type ShowCommand,
  type ShowState,
} from './show'
import { DEFAULT_SHOW_DEFAULTS } from './showDefaults'
import {
  fitsGrid,
  LiveTravelSchema,
  looksLeft,
  neighboursOf,
  planTravel,
  startDay,
  tellDay,
  TRAVEL_PAUSE_SECONDS,
  travelPlace,
  type LiveTravel,
} from './travel'
import {
  BLOCKED_CELL,
  createWorldMap,
  resolveMap,
  withGrid,
  withPicture,
  type WorldMap,
} from './worldMap'
import { WorldPartySchema } from './worldParty'

const picture = { assetId: 'terre.png', width: 1000, height: 1000 }
const worldMap = (shape: GridShape = 'square', audio?: SceneAudio): WorldMap => {
  const base = createWorldMap('Terre note')
  const land = withPicture(base, picture)
  return {
    ...base,
    ...land,
    ...withGrid(land, { ...land.grid, shape, size: 100 }),
    ...(audio && { audio }),
    id: 'terre',
    createdAt: 0,
    updatedAt: 0,
  }
}
const at = (x: number, y: number): MapPoint => ({ x, y })
/** Three days: to the left, up, and up again. */
const path = [at(550, 550), at(450, 550), at(450, 450), at(450, 350)]
const travel = (changes: Partial<LiveTravel> = {}): LiveTravel => ({
  ...planTravel('terre', path[0]!, false),
  cells: path,
  ...changes,
})

describe('the path of a journey', () => {
  it.each([
    ['square', 4],
    ['hexPointy', 6],
    ['hexFlat', 6],
  ] as const)('goes on to the cells that share a side, %s', (shape, count) => {
    const { grid } = worldMap(shape)
    const from = cellAt(grid, at(500, 500))
    const next = neighboursOf(grid, picture, from.centre)
    expect(next).toHaveLength(count)
    expect(next.map((cell) => cell.key)).not.toContain(from.key)
    for (const { centre } of next) {
      const back = neighboursOf(grid, picture, centre).map((cell) => cell.key)
      expect(back).toContain(from.key)
    }
  })

  it('does not leave the picture', () => {
    expect(neighboursOf(worldMap().grid, picture, at(50, 50))).toHaveLength(2)
  })

  it('no longer fits once the grid has changed', () => {
    const { grid } = worldMap()
    expect(fitsGrid(travel(), grid)).toBe(true)
    expect(fitsGrid(travel(), { ...grid, opacity: 10 })).toBe(true)
    expect(fitsGrid(travel(), { ...grid, size: 90 })).toBe(false)
  })

  it('says where the party looks; straight up, as it already did', () => {
    expect(looksLeft(travel({ day: 1 }))).toBe(true)
    expect(looksLeft(travel({ day: 3 }))).toBe(true)
    const up = { cells: path.slice(1), day: 1 }
    expect(looksLeft(travel({ ...up, left: false }))).toBe(false)
    expect(looksLeft(travel({ ...up, left: true }))).toBe(true)
  })
})

describe('the days of a journey', () => {
  it('ask for the die of the cell to enter, even one nobody can cross', () => {
    const map = { ...worldMap(), cells: { '4,5': 3, '4,4': BLOCKED_CELL } }
    const first = startDay(travel(), 1, map)
    expect(first).toMatchObject({ phase: 'rolling', day: 1, level: 3 })
    expect(travelPlace(first)).toEqual(path[0])
    expect(startDay(travel(), 2, map).level).toBe(BLOCKED_CELL)
    expect(startDay(travel(), 3, map).level).toBe(0)
  })

  it('end in the new cell; with nothing to tell, the next one comes by itself', () => {
    const rolling = startDay(travel(), 1, worldMap())
    const quiet = tellDay(rolling, 'none', 1000, 2)
    expect(quiet).toMatchObject({ phase: 'outcome', outcomes: ['none'], arrivesAt: 3000 })
    expect(quiet.goesOnAt).toBe(3000 + TRAVEL_PAUSE_SECONDS * 1000)
    expect(travelPlace(quiet)).toEqual(path[1])
    // A mistake, put right later: the party does not walk again, the GM has something to tell.
    const danger = tellDay(quiet, 'danger', 9000, 2)
    expect(danger).toMatchObject({ outcomes: ['danger'], arrivesAt: 3000, goesOnAt: null })
    // And back: the pause starts from now.
    expect(tellDay(danger, 'none', 9000, 2).goesOnAt).toBe(9000 + TRAVEL_PAUSE_SECONDS * 1000)
  })
})

// ── On air ───────────────────────────────────────────────────────────────────

const source = { durationMs: 60_000, track: DEFAULT_TRACK_INFO }
const tracks = new Map(['mare', 'mappa'].map((id) => [id, source]))
const track = (id: string) => resolveTrack(id, source, 1)
const snapshot = (audio?: SceneAudio) =>
  resolveMap(worldMap('square', audio), DEFAULT_SHOW_DEFAULTS, tracks)!
const scene = resolveLiveScene(
  {
    ...(createNarrativeScene('molo', 'Molo') as NarrativeScene),
    areaId: null,
    order: 0,
    updatedAt: 0,
    audio: singleTrack('mare'),
  },
  DEFAULT_SHOW_DEFAULTS,
  tracks,
)
const env = { random: () => 0.5, now: () => 1000 }
const apply = (state: ShowState, ...commands: ShowCommand[]) =>
  commands.reduce((s, command) => applyShowCommand(s, command, env), state)
const open = (audio?: SceneAudio) =>
  ({ type: 'OPEN_MAP', map: snapshot(audio), view: WHOLE_MAP }) as const
const told = (outcome: 'danger' | 'discovery' | 'none') =>
  ({
    type: 'SET_TRAVEL',
    travel: tellDay(startDay(travel(), 1, worldMap()), outcome, 0, 1),
  }) as const
const next: ShowCommand = { type: 'SET_TRAVEL', travel: startDay(travel(), 2, worldMap()) }
const dread = { type: 'TELL_TRAVEL', outcome: 'danger', track: track('paura') } as const
const playing = (show: ShowState) => show.audio.music?.assetId ?? null

describe('a journey on air', () => {
  const live = apply(createEmptyShow(), { type: 'GO_LIVE', scene }, open())
  const inDanger = apply(live, told('danger'), dread)

  it('moves the map with the party, and outlives the scenes opened meanwhile', () => {
    const view = { zoom: 2, x: 0.4, y: 0.6 }
    const started = apply(live, { type: 'SET_TRAVEL', travel: travel(), view })
    expect(started.map?.view).toEqual(view)
    const away = apply(started, { type: 'GO_LIVE', scene })
    expect(away).toMatchObject({ map: null, travel: { mapId: 'terre' } })
  })

  it('the music of an outcome takes over, and gives back what was playing', () => {
    expect(playing(live)).toBe('mare')
    expect(playing(inDanger)).toBe('paura')
    expect(playing(apply(inDanger, next))).toBe('mare')
    expect(playing(apply(inDanger, { type: 'SET_TRAVEL', travel: null }))).toBe('mare')
    expect(apply(inDanger, next).travel?.telling).toBeNull()
  })

  it('from an outcome to another, what was playing before the first comes back', () => {
    const wonder = {
      type: 'TELL_TRAVEL',
      outcome: 'discovery',
      track: track('meraviglia'),
    } as const
    const changed = apply(inDanger, told('discovery'), wonder)
    expect(playing(changed)).toBe('meraviglia')
    expect(playing(apply(changed, next))).toBe('mare')
    const nothing = { type: 'TELL_TRAVEL', outcome: 'none', track: null } as const
    expect(playing(apply(inDanger, told('none'), nothing))).toBe('mare')
  })

  it('leaves alone the music the GM chose meanwhile', () => {
    const chosen = apply(inDanger, { type: 'PLAY_MUSIC', track: track('canto') }, next)
    expect(playing(chosen)).toBe('canto')
  })

  it('ends with its map, or under another scene', () => {
    const closed = apply(inDanger, { type: 'CLOSE_MAP' })
    expect(playing(closed)).toBe('mare')
    expect(closed.travel).toMatchObject({ telling: null, phase: 'outcome' })
    // Back on the map there is nothing left to give back.
    expect(playing(apply(closed, open(), next))).toBe('mare')
    expect(apply(inDanger, { type: 'ENTER_BATTLE' }).travel?.telling).toBeNull()
  })

  it('over the sound of the map, gives that back, and the scene has its own when it closes', () => {
    const sea = apply(createEmptyShow(), { type: 'GO_LIVE', scene }, open(singleTrack('mappa')))
    const danger = apply(sea, told('danger'), dread)
    expect(playing(danger)).toBe('paura')
    expect(playing(apply(danger, next))).toBe('mappa')
    expect(playing(apply(danger, { type: 'CLOSE_MAP' }))).toBe('mare')
  })

  it('an outcome that is no longer the one told is not heard', () => {
    expect(apply(live, told('discovery'), dread).audio).toBe(live.audio)
    expect(apply(live, told('danger'), { type: 'CLOSE_MAP' }, dread).audio.music?.assetId).toBe(
      'mare',
    )
  })
})

describe('what was saved before the journeys', () => {
  it('has none, and no music for them', () => {
    const { travel: _, ...show } = createEmptyShow()
    expect(ShowStateSchema.parse(show).travel).toBeNull()
    const { travel: _music, ...sounds } = createDefaultSoundSettings()
    expect(SoundSettingsSchema.parse(sounds)).toEqual(createDefaultSoundSettings())
  })

  it('a party with a picture no longer there is on foot', () => {
    const place = { mapId: 'terre', x: 1, y: 2 }
    expect(WorldPartySchema.parse({ marker: 'camp', place })).toEqual({
      marker: 'travellers',
      place,
      left: false,
    })
  })

  it('a journey is read back as it was', () => {
    const day = tellDay(startDay(travel(), 1, worldMap()), 'none', 0, 1)
    expect(LiveTravelSchema.parse(JSON.parse(JSON.stringify(day)))).toEqual(day)
  })
})
