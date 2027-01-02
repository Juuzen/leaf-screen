import { z } from 'zod'

import {
  isFinished,
  PlayingMusicSchema,
  startMusic,
  type AudioEnv,
  type LiveAudio,
  type Track,
} from './audio'
import { cellAt, cellsOf, type MapCell, type MapGrid, type MapPoint, type MapSize } from './mapGrid'
import { MapCellValueSchema, type MapCellValue, type WorldMap } from './worldMap'

/** How a travel roll went: 1, from 2 to 5, 6 or more. The GM has the last word. */
export const TRAVEL_OUTCOMES = ['discovery', 'none', 'danger'] as const
export const TravelOutcomeSchema = z.enum(TRAVEL_OUTCOMES)
export type TravelOutcome = z.infer<typeof TravelOutcomeSchema>

/** With nothing to tell the journey goes on by itself, this long after the party arrives. */
export const TRAVEL_PAUSE_SECONDS = 5
export const MAX_TRAVEL_DAYS = 500

/** The music of an outcome, and the one it took the place of. */
const TellingSchema = z.object({
  outcome: TravelOutcomeSchema,
  run: z.int(),
  before: PlayingMusicSchema.nullable(),
})

/**
 * A journey of the party on a map of the world, a cell a day. It lasts through the scenes and the
 * battles opened meanwhile: while its map is not open, it waits.
 */
export const LiveTravelSchema = z.object({
  mapId: z.string().min(1),
  /**
   * planning: the GM picks the cells. rolling: the players roll for the cell they are about to
   * enter. outcome: they are in it, and the GM tells what happens.
   */
  phase: z.enum(['planning', 'rolling', 'outcome']),
  /** The middle of each cell, in pixels of the picture. The first is where the party starts. */
  cells: z
    .array(z.object({ x: z.number(), y: z.number() }))
    .min(1)
    .max(MAX_TRAVEL_DAYS + 1),
  /** The cell of today, by its place in `cells`. */
  day: z.int().min(1),
  /** What today's cell is. The players roll its die, even where the levels are hidden. */
  level: MapCellValueSchema,
  /** One for each day told so far, today's included. */
  outcomes: z.array(TravelOutcomeSchema),
  /** Where the party looks, before the first step that says it. */
  left: z.boolean(),
  /** When the party is in today's cell, having walked there. */
  arrivesAt: z.number(),
  /** When the journey goes on by itself; null = the GM decides. */
  goesOnAt: z.number().nullable(),
  telling: TellingSchema.nullable(),
})
export type LiveTravel = z.infer<typeof LiveTravelSchema>

type Ground = Pick<WorldMap, 'grid' | 'cells'>

// ── The path ─────────────────────────────────────────────────────────────────

/** The cells that share a side with this one, on the picture: the corners do not count. */
export function neighboursOf(grid: MapGrid, picture: MapSize, at: MapPoint): MapCell[] {
  return cellsOf(grid, picture).filter(({ centre }) => {
    const distance = Math.hypot(centre.x - at.x, centre.y - at.y)
    // In every shape of grid they are one cell apart, middle to middle.
    return distance > grid.size * 0.5 && distance < grid.size * 1.05
  })
}

/** Everything in its cell: false once the grid, or the picture, has changed under the journey. */
export const fitsGrid = ({ cells }: LiveTravel, grid: MapGrid): boolean =>
  cells.every((point) => {
    const { centre } = cellAt(grid, point)
    return Math.hypot(centre.x - point.x, centre.y - point.y) < 1
  })

export const levelAt = ({ grid, cells }: Ground, point: MapPoint): MapCellValue =>
  cells[cellAt(grid, point).key] ?? 0

// ── The days ─────────────────────────────────────────────────────────────────

/** The party stands there, and the GM has a path to choose. */
export const planTravel = (mapId: string, from: MapPoint, left: boolean): LiveTravel => ({
  mapId,
  phase: 'planning',
  cells: [{ x: from.x, y: from.y }],
  day: 1,
  level: 0,
  outcomes: [],
  left,
  arrivesAt: 0,
  goesOnAt: null,
  telling: null,
})

export const travelDays = ({ cells }: LiveTravel) => cells.length - 1
export const isLastDay = (travel: LiveTravel) => travel.day >= travelDays(travel)
export const todaysOutcome = ({ phase, outcomes }: LiveTravel): TravelOutcome | null =>
  phase === 'outcome' ? (outcomes.at(-1) ?? null) : null

/** Which of its cells the party is in. */
export const travelIndex = ({ phase, day }: LiveTravel) =>
  phase === 'planning' ? 0 : phase === 'outcome' ? day : day - 1

export const travelPlace = (travel: LiveTravel): MapPoint => travel.cells[travelIndex(travel)]!

/** Towards the cell of today, or the way it already looked when that is straight above or below. */
export function looksLeft({ cells, day, left }: LiveTravel): boolean {
  for (let i = Math.min(day, cells.length - 1); i > 0; i--) {
    const way = cells[i]!.x - cells[i - 1]!.x
    if (Math.abs(way) > 1) return way < 0
  }
  return left
}

/** The first day, or the next one: the players have a roll to make. */
export const startDay = (travel: LiveTravel, day: number, map: Ground): LiveTravel => ({
  ...travel,
  phase: 'rolling',
  day,
  level: levelAt(map, travel.cells[day]!),
  goesOnAt: null,
})

/** How the roll of today went. Told again, it was a mistake: the party does not walk twice. */
export function tellDay(
  travel: LiveTravel,
  outcome: TravelOutcome,
  now: number,
  walkSeconds: number,
): LiveTravel {
  const arrivesAt = travel.phase === 'outcome' ? travel.arrivesAt : now + walkSeconds * 1000
  return {
    ...travel,
    phase: 'outcome',
    outcomes: [...travel.outcomes.slice(0, travel.day - 1), outcome],
    arrivesAt,
    goesOnAt: outcome === 'none' ? Math.max(now, arrivesAt) + TRAVEL_PAUSE_SECONDS * 1000 : null,
  }
}

// ── The music of an outcome ──────────────────────────────────────────────────

type Sound = { audio: LiveAudio; travel: LiveTravel }

/** The music from before starts over, unless the GM has chosen another meanwhile. */
export function endTelling({ audio, travel }: Sound, env: AudioEnv): Sound {
  const { telling } = travel
  if (!telling) return { audio, travel }
  const quiet = { ...travel, telling: null }
  if (audio.music?.run !== telling.run) return { audio, travel: quiet }
  const { before } = telling
  const back = before && !isFinished(before, env.now()) ? before : null
  return { audio: startMusic(audio, back, back?.byDefault ?? false, env), travel: quiet }
}

/** An outcome with its music takes the place of what is playing; one without gives it back. */
export function startTelling(
  { audio, travel }: Sound,
  outcome: TravelOutcome,
  track: Track | null,
  env: AudioEnv,
): Sound {
  if (!track) return endTelling({ audio, travel }, env)
  const before = travel.telling ? travel.telling.before : audio.music
  const next = startMusic(audio, track, false, env)
  return { audio: next, travel: { ...travel, telling: { outcome, run: next.runs, before } } }
}
