import { z } from 'zod'

/** `hexPointy` has a corner on top, `hexFlat` a side. */
export const GRID_SHAPES = ['square', 'hexPointy', 'hexFlat'] as const
export type GridShape = (typeof GRID_SHAPES)[number]

export const MIN_GRID_LINE = 0.5
export const MAX_GRID_LINE = 12
/** More cells than this would be slow to send and to draw: it bounds how small they can be. */
export const MAX_MAP_CELLS = 5000

/** The grid over the picture of a map. Every length is in pixels of the picture. */
export const MapGridSchema = z.object({
  shape: z.enum(GRID_SHAPES),
  /** Side of a square; distance between two opposite sides of a hexagon. */
  size: z.number().positive(),
  offsetX: z.number(),
  offsetY: z.number(),
  /** Thickness. In the picture's pixels like the rest, so it weighs the same at every zoom. */
  line: z.number().min(MIN_GRID_LINE).max(MAX_GRID_LINE),
  opacity: z.int().min(0).max(100),
  /** Dark lines, for a light picture. */
  dark: z.boolean(),
})
export type MapGrid = z.infer<typeof MapGridSchema>

export type MapSize = { width: number; height: number }
export type MapPoint = { x: number; y: number }
/** "column,row", either of which may be negative: the offset moves the first cell. */
export const CellKeySchema = z.string().regex(/^-?\d+,-?\d+$/)
export type CellKey = z.infer<typeof CellKeySchema>
export type MapCell = { key: CellKey; centre: MapPoint }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

export const minCellSize = ({ width, height }: MapSize) =>
  Math.max(8, Math.ceil(Math.sqrt((width * height) / MAX_MAP_CELLS)))

export const maxCellSize = (picture: MapSize) =>
  Math.max(minCellSize(picture), Math.floor(Math.min(picture.width, picture.height) / 2))

/** About twenty cells across, with lines as thin as they look right on that picture. */
export function defaultGrid(picture: MapSize): MapGrid {
  return {
    shape: 'hexPointy',
    size: clamp(Math.round(picture.width / 20), minCellSize(picture), maxCellSize(picture)),
    offsetX: 0,
    offsetY: 0,
    line: clamp(Math.round(picture.width / 700) / 2, MIN_GRID_LINE, MAX_GRID_LINE),
    opacity: 45,
    dark: false,
  }
}

/** Keeps a grid within what its picture can hold. */
export function clampGrid(grid: MapGrid, picture: MapSize): MapGrid {
  const size = clamp(grid.size, minCellSize(picture), maxCellSize(picture))
  return {
    ...grid,
    size,
    offsetX: clamp(grid.offsetX, -size, size),
    offsetY: clamp(grid.offsetY, -size, size),
    line: clamp(grid.line, MIN_GRID_LINE, MAX_GRID_LINE),
  }
}

/** From the centre of a hexagon to its corners. */
const radiusOf = (size: number) => size / Math.sqrt(3)
const isOdd = (n: number) => Math.abs(n % 2)

/** The distance between two columns and between two rows. */
function pitchOf({ shape, size }: MapGrid): MapPoint {
  const across = 1.5 * radiusOf(size)
  return { x: shape === 'hexFlat' ? across : size, y: shape === 'hexPointy' ? across : size }
}

function centreOf(grid: MapGrid, column: number, row: number): MapPoint {
  const { shape, size, offsetX, offsetY } = grid
  const pitch = pitchOf(grid)
  // Every other row (or column) of hexagons is shifted by half a cell.
  const shift = (n: number) => 0.5 + isOdd(n) / 2
  if (shape === 'hexPointy') {
    return {
      x: offsetX + size * (column + shift(row)),
      y: offsetY + radiusOf(size) + pitch.y * row,
    }
  }
  if (shape === 'hexFlat') {
    return {
      x: offsetX + radiusOf(size) + pitch.x * column,
      y: offsetY + size * (row + shift(column)),
    }
  }
  return { x: offsetX + size * (column + 0.5), y: offsetY + size * (row + 0.5) }
}

/** The corners of a cell, from its centre. */
function cornersOf({ shape, size }: MapGrid): MapPoint[] {
  const half = size / 2
  if (shape === 'square') {
    return [
      { x: -half, y: -half },
      { x: half, y: -half },
      { x: half, y: half },
      { x: -half, y: half },
    ]
  }
  const first = shape === 'hexPointy' ? 30 : 0
  return Array.from({ length: 6 }, (_, i) => {
    const angle = ((first + 60 * i) * Math.PI) / 180
    return { x: radiusOf(size) * Math.cos(angle), y: radiusOf(size) * Math.sin(angle) }
  })
}

const keyOf = (column: number, row: number): CellKey => `${column},${row}`

/** Every cell that touches the picture. */
export function cellsOf(grid: MapGrid, { width, height }: MapSize): MapCell[] {
  const pitch = pitchOf(grid)
  const corners = cornersOf(grid)
  // Half a pixel less: a cell that only brushes the edge is not there.
  const reachX = Math.max(...corners.map((c) => c.x)) - 0.5
  const reachY = Math.max(...corners.map((c) => c.y)) - 0.5
  const cells: MapCell[] = []
  const firstRow = Math.floor(-grid.offsetY / pitch.y) - 2
  const lastRow = (height - grid.offsetY) / pitch.y + 1
  const firstColumn = Math.floor(-grid.offsetX / pitch.x) - 2
  const lastColumn = (width - grid.offsetX) / pitch.x + 1
  for (let row = firstRow; row <= lastRow; row++) {
    for (let column = firstColumn; column <= lastColumn; column++) {
      const centre = centreOf(grid, column, row)
      const inside =
        centre.x + reachX > 0 &&
        centre.x - reachX < width &&
        centre.y + reachY > 0 &&
        centre.y - reachY < height
      if (inside) cells.push({ key: keyOf(column, row), centre })
    }
  }
  return cells
}

/** The cell under a point: of those around it, the one with the nearest centre. */
export function cellAt(grid: MapGrid, point: MapPoint): MapCell {
  const pitch = pitchOf(grid)
  const column = Math.floor((point.x - grid.offsetX) / pitch.x)
  const row = Math.floor((point.y - grid.offsetY) / pitch.y)
  let best: MapCell | null = null
  let shortest = Infinity
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = column - 1; c <= column + 1; c++) {
      const centre = centreOf(grid, c, r)
      const distance = (centre.x - point.x) ** 2 + (centre.y - point.y) ** 2
      if (distance < shortest) {
        shortest = distance
        best = { key: keyOf(c, r), centre }
      }
    }
  }
  return best!
}

/** The cells a stroke goes through: a fast pointer, seen here and there, leaves no gaps. */
export function cellsBetween(grid: MapGrid, from: MapPoint, to: MapPoint): CellKey[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const steps = Math.max(1, Math.ceil(length / (grid.size / 4)))
  const keys = new Set<CellKey>()
  for (let i = 0; i <= steps; i++) {
    const at = (a: number, b: number) => a + ((b - a) * i) / steps
    keys.add(cellAt(grid, { x: at(from.x, to.x), y: at(from.y, to.y) }).key)
  }
  return [...keys]
}

const round = (n: number) => Math.round(n * 100) / 100

/** The outline of some cells, as the data of one SVG path. */
export function cellsPath(grid: MapGrid, cells: readonly MapCell[]): string {
  const corners = cornersOf(grid)
  return cells
    .map(
      ({ centre }) =>
        `M${corners.map((c) => `${round(centre.x + c.x)} ${round(centre.y + c.y)}`).join('L')}Z`,
    )
    .join('')
}

/** Another grid over the same land: each new cell takes what the old one has under its centre. */
export function resampleCells<T>(
  cells: Readonly<Record<CellKey, T>>,
  from: MapGrid,
  to: MapGrid,
  picture: MapSize,
): Record<CellKey, T> {
  const next: Record<CellKey, T> = {}
  for (const { key, centre } of cellsOf(to, picture)) {
    const value = cells[cellAt(from, centre).key]
    if (value !== undefined) next[key] = value
  }
  return next
}
