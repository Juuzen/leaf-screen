import { z } from 'zod'

import { AssetIdSchema, type AssetId } from './asset'
import {
  AudioPlanSchema,
  defaultTrack,
  LiveAudioSchema,
  NO_AUDIO,
  resolveAudio,
  SceneAudioSchema,
  type AudioPlan,
  type TrackSource,
} from './audio'
import { PictureFadeSchema } from './fades'
import {
  DEFAULT_FOG,
  FogMarksSchema,
  FogSchema,
  MapFogSchema,
  resolveFog,
  VisitedCellsSchema,
} from './fog'
import {
  CellKeySchema,
  clampGrid,
  defaultGrid,
  MapGridSchema,
  resampleCells,
  type CellKey,
  type MapGrid,
  type MapPoint,
  type MapSize,
} from './mapGrid'
import { MAX_MAP_TEXT_SIZE, MAX_MAP_TEXTS, MapTextSchema, MIN_MAP_TEXT_SIZE } from './mapText'
import { MapViewSchema } from './mapView'
import type { ShowDefaults } from './showDefaults'
import { DEFAULT_WORLD_PARTY, PartyMarkerSchema, partyOn, type WorldParty } from './worldParty'

export const MAX_MAP_NAME = 60
export const MAX_MAP_DESCRIPTION = 2000

/** How dangerous it is to travel there, and the die of the travel roll. */
export const MAP_LEVELS = [
  { id: 'minimal', die: 'd6' },
  { id: 'low', die: 'd8' },
  { id: 'medium', die: 'd10' },
  { id: 'high', die: 'd12' },
  { id: 'veryHigh', die: 'd20' },
] as const
export type MapLevelId = (typeof MAP_LEVELS)[number]['id']

/** What a cell can be: a level, by its place in MAP_LEVELS, or a place nobody can cross. */
export const BLOCKED_CELL = MAP_LEVELS.length
export const MapCellValueSchema = z.int().min(0).max(BLOCKED_CELL)
export type MapCellValue = z.infer<typeof MapCellValueSchema>

export const MIN_TINT_OPACITY = 10

export const MapTintSchema = z.object({
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  opacity: z.int().min(MIN_TINT_OPACITY).max(100),
})
export type MapTint = z.infer<typeof MapTintSchema>

/** What the cells of a map are, and how they look. */
const levelsShape = {
  /** Only the cells that are not of the lowest level, which is what a cell is at first. */
  cells: z.record(CellKeySchema, MapCellValueSchema),
  /** One for each of MAP_LEVELS. A cell nobody can cross has a cross in place of a colour. */
  tints: z.array(MapTintSchema).length(MAP_LEVELS.length),
  /** Off, the cells of the lowest level show the map as it is. */
  tintLowest: z.boolean(),
}

/** One hue, light to dark: green, amber and red belong to PV, Crisis and KO. */
const DEFAULT_TINTS: MapTint[] = [
  { color: '#f1e2ff', opacity: 30 },
  { color: '#d0a5f7', opacity: 55 },
  { color: '#a967e6', opacity: 55 },
  { color: '#7a2fc0', opacity: 55 },
  { color: '#47107a', opacity: 60 },
]

/** The picture, with the size its grid is measured on. */
export const MapPictureSchema = z.object({
  assetId: AssetIdSchema,
  width: z.int().min(1),
  height: z.int().min(1),
})
export type MapPicture = z.infer<typeof MapPictureSchema>

/** A map of the world: a picture, a grid, and how dangerous each of its cells is. */
export const WorldMapSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(MAX_MAP_NAME),
  /** For the GM alone. */
  description: z.string().max(MAX_MAP_DESCRIPTION),
  picture: MapPictureSchema.nullable(),
  grid: MapGridSchema,
  ...levelsShape,
  texts: z.array(MapTextSchema).max(MAX_MAP_TEXTS).default([]),
  fog: FogSchema.default(DEFAULT_FOG),
  marks: FogMarksSchema.default({}),
  visited: VisitedCellsSchema.default({}),
  /** What the players see over the picture. The levels always bring the grid with them. */
  showGrid: z.boolean(),
  showLevels: z.boolean(),
  showName: z.boolean().default(true),
  showParty: z.boolean().default(true),
  /** All of them at once: each text has its own switch too. */
  showTexts: z.boolean().default(true),
  showFog: z.boolean().default(false),
  audio: SceneAudioSchema,
  createdAt: z.number(),
  updatedAt: z.number(),
})
export type WorldMap = z.infer<typeof WorldMapSchema>
export type NewWorldMap = Omit<WorldMap, 'id' | 'createdAt' | 'updatedAt'>

/** What a map without a picture measures its grid on; the first picture replaces it. */
const NO_PICTURE = { width: 1920, height: 1080 }

export function createWorldMap(name: string): NewWorldMap {
  return {
    name,
    description: '',
    picture: null,
    grid: defaultGrid(NO_PICTURE),
    cells: {},
    tints: DEFAULT_TINTS,
    tintLowest: false,
    texts: [],
    fog: DEFAULT_FOG,
    marks: {},
    visited: {},
    showGrid: true,
    showLevels: false,
    showName: true,
    showParty: true,
    showTexts: true,
    showFog: false,
    audio: NO_AUDIO,
  }
}

/** What is told cell by cell: it goes where its place goes. */
export type MapCells = Pick<WorldMap, 'cells' | 'marks' | 'visited'>
type Land = Pick<WorldMap, 'picture' | 'grid'> & MapCells

/** The same place on another picture of the same map. */
export function movePoint({ x, y }: MapPoint, from: MapSize | null, to: MapSize): MapPoint {
  if (!from) return { x: Math.min(x, to.width), y: Math.min(y, to.height) }
  const k = to.width / from.width
  return { x: x * k, y: y * k }
}

/** Changes the grid; what is on each place of the map stays there. */
export function withGrid(land: Land, grid: MapGrid): Pick<WorldMap, 'grid'> & MapCells {
  const picture = land.picture ?? NO_PICTURE
  const next = clampGrid(grid, picture)
  const { shape, size, offsetX, offsetY } = land.grid
  const sameCells =
    next.shape === shape &&
    next.size === size &&
    next.offsetX === offsetX &&
    next.offsetY === offsetY
  const moved = <T>(cells: Record<CellKey, T>) =>
    sameCells ? cells : resampleCells(cells, land.grid, next, picture)
  return {
    grid: next,
    cells: moved(land.cells),
    marks: moved(land.marks),
    visited: moved(land.visited),
  }
}

/**
 * Another picture. The grid and the texts grow or shrink with it: a larger copy of the map keeps
 * everything in its place.
 */
export function withPicture(
  land: Land & Pick<WorldMap, 'texts'>,
  picture: MapPicture | null,
): Land & Pick<WorldMap, 'texts'> {
  if (!picture) return { ...land, picture }
  const { grid } = land
  const k = land.picture ? picture.width / land.picture.width : 1
  const sized = (px: number) => Math.min(Math.max(px, MIN_MAP_TEXT_SIZE), MAX_MAP_TEXT_SIZE)
  const texts = land.texts.map((text) => ({
    ...text,
    ...movePoint(text, land.picture, picture),
    sizePx: sized(text.sizePx * k),
  }))
  if (!land.picture) {
    const { shape, opacity, dark } = grid
    const next = { ...defaultGrid(picture), shape, opacity, dark }
    return { picture, cells: {}, marks: {}, visited: {}, grid: next, texts }
  }
  const scaled = {
    ...grid,
    size: grid.size * k,
    offsetX: grid.offsetX * k,
    offsetY: grid.offsetY * k,
    line: grid.line * k,
  }
  return { picture, texts, ...withGrid({ ...land, picture, grid: scaled }, scaled) }
}

export function paintCells(
  cells: WorldMap['cells'],
  keys: readonly CellKey[],
  value: MapCellValue,
): WorldMap['cells'] {
  if (keys.every((key) => (cells[key] ?? 0) === value)) return cells
  const next = { ...cells }
  for (const key of keys) {
    if (value === 0) delete next[key]
    else next[key] = value
  }
  return next
}

// ── On air ───────────────────────────────────────────────────────────────────

/** A map as the players may see it: what the GM hides from them is not there at all. */
export const MapSnapshotSchema = z.object({
  mapId: z.string().min(1),
  name: z.string(),
  showName: z.boolean(),
  picture: MapPictureSchema,
  grid: MapGridSchema,
  showGrid: z.boolean(),
  /** null = hidden. */
  levels: z.object(levelsShape).nullable(),
  texts: z.array(MapTextSchema),
  /** null = hidden, or not on this map. */
  party: z
    .object({ marker: PartyMarkerSchema, x: z.number(), y: z.number(), left: z.boolean() })
    .nullable(),
  /** null = the whole map is in sight. */
  fog: MapFogSchema.nullable().default(null),
  audio: AudioPlanSchema,
  fadeSeconds: PictureFadeSchema,
})
export type MapSnapshot = z.infer<typeof MapSnapshotSchema>

/** The map open over the scene. */
export const LiveMapSchema = MapSnapshotSchema.extend({
  view: MapViewSchema,
  /** Tells a map from the one it replaces, and which of the two is in front. */
  run: z.int().min(0),
  /** The sound that was playing when that of the map took over; null while the scene is heard. */
  under: LiveAudioSchema.nullable(),
})
export type LiveMap = z.infer<typeof LiveMapSchema>

/** null for a map without a picture: there is nothing to show. */
export function resolveMap(
  map: WorldMap,
  defaults: ShowDefaults,
  tracks: ReadonlyMap<AssetId, TrackSource> = new Map(),
  party: WorldParty = DEFAULT_WORLD_PARTY,
): MapSnapshot | null {
  if (!map.picture) return null
  const { id, name, picture, grid, cells, tints, tintLowest, showGrid, showLevels } = map
  const here = partyOn(party, id)
  return {
    mapId: id,
    name,
    showName: map.showName,
    picture,
    grid,
    showGrid: showGrid || showLevels,
    levels: showLevels ? { cells, tints, tintLowest } : null,
    texts: map.showTexts ? map.texts.filter((text) => text.visible) : [],
    party: map.showParty ? here : null,
    fog: map.showFog ? resolveFog(map, here) : null,
    audio: resolveAudio(map.audio, tracks, defaults.musicFadeSeconds),
    fadeSeconds: defaults.fadeSeconds,
  }
}

/** The sound of a map takes over only if something of it starts by itself. */
export const hasOwnSound = (plan: AudioPlan): boolean =>
  defaultTrack(plan) !== null || plan.ambient.length > 0
