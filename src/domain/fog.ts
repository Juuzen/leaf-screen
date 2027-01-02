import { z } from 'zod'

import { CellKeySchema, type CellKey, type MapPoint } from './mapGrid'

/** What the fog of a map looks like. */
export const FOG_STYLES = ['mist', 'clouds', 'dark', 'parchment', 'aether'] as const
export const FogStyleSchema = z.enum(FOG_STYLES)
export type FogStyle = z.infer<typeof FogStyleSchema>

export const MAX_FOG_CELLS = 12
export const MIN_FOG_FADE = 1
export const MIN_FOG_OPACITY = 10

const lookShape = {
  style: FogStyleSchema,
  /** How far the party sees beyond its own cell, in half cells. */
  clear: z.int().min(0).max(MAX_FOG_CELLS),
  /** In how many cells, from there, the fog gets as thick as it can. */
  fade: z.int().min(MIN_FOG_FADE).max(MAX_FOG_CELLS),
  /** How many cells around those that stay clear are in the half-light. */
  halo: z.int().min(0).max(MAX_FOG_CELLS),
  /** Where it is thickest, as a percentage. */
  opacity: z.int().min(MIN_FOG_OPACITY).max(100),
}

/** The fog of a map, which hides it far from the party. */
export const FogSchema = z.object({
  ...lookShape,
  /** The cells the party went through on its journeys stay clear. */
  keep: z.boolean(),
})
export type Fog = z.infer<typeof FogSchema>

export const DEFAULT_FOG: Fog = {
  style: 'mist',
  clear: 2,
  fade: 3,
  halo: 1,
  opacity: 100,
  keep: true,
}

/** `open`: always clear. `closed`: clear only near the party, even if it has been there. */
export const FogMarkSchema = z.enum(['open', 'closed'])
export type FogMark = z.infer<typeof FogMarkSchema>

/** What the GM decided cell by cell; the others follow the party. */
export const FogMarksSchema = z.record(CellKeySchema, FogMarkSchema)
export type FogMarks = z.infer<typeof FogMarksSchema>

/** The cells the party went through. */
export const VisitedCellsSchema = z.record(CellKeySchema, z.literal(true))
export type VisitedCells = z.infer<typeof VisitedCellsSchema>

/** The fog as it is drawn. */
export const MapFogSchema = z.object({
  ...lookShape,
  /** Clear wherever the party is. */
  open: z.array(CellKeySchema),
  closed: z.array(CellKeySchema),
  /** Where the party is, even if its marker is hidden; null = not on this map. */
  at: z.object({ x: z.number(), y: z.number() }).nullable(),
})
export type MapFog = z.infer<typeof MapFogSchema>

/** null gives the cells back to the party. */
export function markCells(
  marks: FogMarks,
  keys: readonly CellKey[],
  mark: FogMark | null,
): FogMarks {
  if (keys.every((key) => (marks[key] ?? null) === mark)) return marks
  const next = { ...marks }
  for (const key of keys) {
    if (mark) next[key] = mark
    else delete next[key]
  }
  return next
}

export function resolveFog(
  { fog, marks, visited }: { fog: Fog; marks: FogMarks; visited: VisitedCells },
  party: MapPoint | null,
): MapFog {
  const { keep, ...look } = fog
  const marked = (mark: FogMark) => Object.keys(marks).filter((key) => marks[key] === mark)
  const seen = keep ? Object.keys(visited).filter((key) => !marks[key]) : []
  return {
    ...look,
    open: [...marked('open'), ...seen],
    closed: marked('closed'),
    at: party && { x: party.x, y: party.y },
  }
}
