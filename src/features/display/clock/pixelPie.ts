import type { ClockShape, Style } from '@/shared/theme/theme'

import { edgeAt, pointAt, SHAPES, TAU } from './pieShape'

/**
 * What a square is: a slice (by number), the frame, dark lines and holes, the middle of a ring;
 * empty = nothing.
 */
type Square = number | 'metal' | 'deep' | 'core' | null

type Drawing = {
  /** What is at a point of the drawing, 120 wide and centred on 0. */
  at: (x: number, y: number) => Square
  /** Dark lines around the frame and between the slices, instead of the window showing through. */
  outlined: boolean
}

type Options = {
  style: Style
  shape: ClockShape
  slices: number
  /** Side of a square, in the drawing's units. */
  unit: number
}

/** Which slice an angle falls in, and how far from the line to the next one. */
function sliceAt(angle: number, radius: number, slices: number) {
  const across = (angle / TAU) * slices
  const index = Math.floor(across) % slices
  const part = across - Math.floor(across)
  const near = Math.min(part, 1 - part) * (TAU / slices)
  return { index, toLine: near > Math.PI / 2 ? radius : radius * Math.sin(near) }
}

const angleOf = (x: number, y: number) => (Math.atan2(x, -y) + TAU) % TAU

/** The smooth pie and its frame on a grid, for every style but Steampunk. */
function fineDrawing({ style, shape, slices, unit }: Options): Drawing {
  const { gap, hole } = SHAPES[shape]
  const half = Math.max(gap * 1.05, unit * 0.56)
  const frame = (x: number, y: number, r: number, angle: number): boolean => {
    /** Distance along the circle from the nearest of `count` marks. */
    const toMark = (count: number, offset = 0) => {
      const step = TAU / count
      const from = (((angle - offset) % step) + step) % step
      return Math.min(from, step - from) * r
    }
    const [ax, ay] = [Math.abs(x), Math.abs(y)]
    if (style === 'high') {
      const gem = Math.min(ax + Math.abs(ay - 52.5), ay + Math.abs(ax - 52.5)) < 5.8
      const ring = r > 48 && r < 48 + unit && toMark(4) > 9
      return gem || ring || (toMark(4, TAU / 8) < 2 && r > 53 && r < 58)
    }
    if (style === 'techno') {
      const octagon = Math.max(ax, ay, (ax + ay) / Math.SQRT2)
      if (octagon <= 50 || octagon >= 50 + unit * 1.1) return false
      return toMark(8, TAU / 16) < 13 || toMark(8) < 1.8
    }
    if (style === 'natural') {
      const turn = angle / TAU
      const leaf = [0.12, 0.2, 0.62, 0.7].some((t) => {
        const [lx, ly] = pointAt(t * TAU, 53)
        return Math.abs(x - lx) + Math.abs(y - ly) < 5.5
      })
      const vine = (turn > 0.02 && turn < 0.44) || (turn > 0.52 && turn < 0.94)
      return leaf || (vine && r > 49 && r < 49 + unit)
    }
    return r > 48 && r < 48 + unit * 1.15
  }
  return {
    outlined: false,
    at(x, y) {
      const r = Math.hypot(x, y)
      const angle = angleOf(x, y)
      if (r < hole) return null
      if (r > edgeAt(style, angle, slices)) return frame(x, y, r, angle) ? 'metal' : null
      const { index, toLine } = sliceAt(angle, r, slices)
      return toLine < half ? null : index
    },
  }
}

/**
 * A pie drawn for the grid: dark lines between the slices and around a thick frame. Steampunk's
 * gear, and, with no teeth, every style where there is room for little else.
 */
function boldDrawing({ style, shape, slices, unit }: Options, small: boolean): Drawing {
  const hole = SHAPES[shape].hole > 0 ? 19 : 0
  const pie = small ? 47 : 41
  const line = pie + unit * 1.1
  const frame = line + unit * (small ? 1.2 : 2.1)
  const half = unit * (small ? 0.6 : shape === 'slices' ? 1.6 : 1)
  const radius = (x: number, y: number) =>
    style === 'techno'
      ? Math.max(Math.abs(x), Math.abs(y), (Math.abs(x) + Math.abs(y)) / Math.SQRT2) * 1.03
      : Math.hypot(x, y)
  /** Eight teeth, alternately on the axes and on the diagonals. */
  const tooth = (x: number, y: number) => {
    const [ax, ay] = [Math.abs(x), Math.abs(y)]
    const diagonal = Math.min(Math.abs(x + y), Math.abs(x - y)) / Math.SQRT2
    return (
      (Math.max(ax, ay) < 57.5 && Math.min(ax, ay) < 6.5) ||
      (Math.hypot(x, y) < 58.5 && diagonal < 6.5)
    )
  }
  return {
    outlined: true,
    at(x, y) {
      const r = Math.hypot(x, y)
      const reach = radius(x, y)
      if (style === 'steampunk' && !hole && !small && r < 8)
        return r < unit * 1.1 ? 'deep' : 'metal'
      if (reach < pie) {
        if (r < hole) return r < hole - unit * 1.2 ? 'core' : 'deep'
        const { index, toLine } = sliceAt(angleOf(x, y), r, slices)
        return toLine < half ? 'deep' : index
      }
      if (reach < line) return 'deep'
      if (reach < frame) return 'metal'
      return !small && tooth(x, y) ? 'metal' : null
    },
  }
}

/** Slices fill and empty in rings of squares, from the middle: how many. */
export const BANDS = 4
/** Rings of the halo, from the pie outwards. */
const HALO = [62, 69, 76]

export type PixelPie = {
  /** Squares on a side. */
  cells: number
  outlined: boolean
  /** Paths of the squares: the frame, the lines, the middle, the halo from the inside out. */
  metal: string
  deep: string
  core: string
  halo: string[]
  /** For each slice, its squares by ring, lit from above or in shade from below. */
  slices: { bands: { flat: string; light: string; shade: string }[]; all: string }[]
}

type Pen = { squares: [number, number][] }
const pathOf = ({ squares }: Pen) => squares.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')

/** Under this size, in px, a pie has a plain frame and no number. */
export const SMALL_PIE = 50

const isBold = (style: Style, size: number) => size < SMALL_PIE || style === 'steampunk'

/** Squares on a side, and the size of the pie: whole squares of 3px, 6 if large, 2 if small. */
export function pixelGrid(style: Style, size: number): { cells: number; size: number } {
  const side = size >= 200 ? 6 : size < SMALL_PIE ? 2 : 3
  // Lines one square wide need a square on the axis, those two wide an edge.
  const odd = isBold(style, size) ? 0 : 1
  const cells = Math.round((size / side - odd) / 2) * 2 + odd
  return { cells, size: cells * side }
}

/** A pie drawn on a grid of squares, for a size in px. */
export function drawPixelPie(
  style: Style,
  shape: ClockShape,
  slices: number,
  size: number,
): PixelPie {
  const small = size < SMALL_PIE
  const { cells } = pixelGrid(style, size)
  const unit = 120 / cells
  const options = { style, shape, slices, unit }
  const drawing = isBold(style, size) ? boldDrawing(options, small) : fineDrawing(options)

  const margin = small ? 1 : Math.ceil(17 / unit)
  const span = Array.from({ length: cells + 2 * margin }, (_, i) => i - margin)
  const point = (cell: number) => (cell + 0.5) * unit - 60
  const grid = new Map(
    span.flatMap((y) => span.map((x) => [`${x},${y}`, drawing.at(point(x), point(y))] as const)),
  )
  const at = (x: number, y: number) => grid.get(`${x},${y}`) ?? null

  const pen = (): Pen => ({ squares: [] })
  const [metal, deep, core] = [pen(), pen(), pen()]
  const halo = HALO.map(pen)
  const drawn = Array.from({ length: slices }, () => ({
    all: pen(),
    bands: Array.from({ length: BANDS }, () => ({ flat: pen(), light: pen(), shade: pen() })),
  }))

  for (const y of span) {
    for (const x of span) {
      const square = at(x, y)
      const r = Math.hypot(point(x), point(y))
      if (square === 'metal') metal.squares.push([x, y])
      else if (square === 'deep') deep.squares.push([x, y])
      else if (square === 'core') core.squares.push([x, y])
      else if (square === null) {
        const beside = [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].includes('metal')
        if (drawing.outlined && beside) deep.squares.push([x, y])
        else if (!small && r > 47) halo[HALO.findIndex((to) => r < to)]?.squares.push([x, y])
      } else {
        const slice = drawn[square]!
        const band = slice.bands[Math.min(BANDS - 1, Math.floor((r / 44) * BANDS))]!
        const lit = !drawing.outlined && at(x, y - 1) !== square
        const tone = lit ? 'light' : at(x, y + 1) !== square ? 'shade' : 'flat'
        band[tone].squares.push([x, y])
        slice.all.squares.push([x, y])
      }
    }
  }
  return {
    cells,
    outlined: drawing.outlined,
    metal: pathOf(metal),
    deep: pathOf(deep),
    core: pathOf(core),
    halo: halo.map(pathOf),
    slices: drawn.map(({ all, bands }) => ({
      all: pathOf(all),
      bands: bands.map(({ flat, light, shade }) => ({
        flat: pathOf(flat),
        light: pathOf(light),
        shade: pathOf(shade),
      })),
    })),
  }
}
