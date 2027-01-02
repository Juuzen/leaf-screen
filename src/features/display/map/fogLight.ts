import { cellsOf, cellsPath, type CellKey, type MapFog, type MapGrid, type MapSize } from '@/domain'

/** The pixels of a cell, and the most there can be across the map: its edges are soft anyway. */
const CELL_PIXELS = 10
const MAX_SIDE = 512
/** How far the edges of some cells are rounded, in cells: the corners of a row become a line. */
const ROUND = 0.38
/** How much larger they are drawn first, for the rounding to leave a cell alone as large as it is. */
const SPARE = 0.2
/** With no cells in the half-light the edge is still a soft one. */
const SOFTEST_EDGE = 0.6

/** The two ways through a picture: along its rows, and along its columns. */
const passes = (w: number, h: number) =>
  [
    { step: 1, count: w, lineStep: w, lines: h },
    { step: w, count: h, lineStep: 1, lines: w },
  ] as const

/** Three moving averages in a row are close to a Gaussian. */
function blur(from: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2))
  let values = from
  for (const { step, count, lineStep, lines } of passes(w, h)) {
    for (let time = 0; time < 3; time++) {
      const next = new Float32Array(values.length)
      for (let line = 0; line < lines; line++) {
        const start = line * lineStep
        const at = (i: number) => values[start + Math.min(count - 1, Math.max(0, i)) * step]!
        let sum = 0
        for (let i = -r; i <= r; i++) sum += at(i)
        for (let i = 0; i < count; i++) {
          next[start + i * step] = sum / (2 * r + 1)
          sum += at(i + r + 1) - at(i - r)
        }
      }
      values = next
    }
  }
  return values
}

/**
 * How far every pixel is from the nearest one inside, in pixels: the lower envelope of parabolas
 * of Felzenszwalb and Huttenlocher, one way and then the other.
 */
export function distances(inside: (i: number) => boolean, w: number, h: number): Float32Array {
  const d = Float32Array.from({ length: w * h }, (_, i) => (inside(i) ? 0 : 1e9))
  const line = new Float32Array(Math.max(w, h))
  const roots = new Int32Array(line.length)
  const bounds = new Float32Array(line.length + 1)
  for (const { step, count, lineStep, lines } of passes(w, h)) {
    for (let l = 0; l < lines; l++) {
      const start = l * lineStep
      for (let i = 0; i < count; i++) line[i] = d[start + i * step]!
      let k = 0
      roots[0] = 0
      bounds[0] = -Infinity
      bounds[1] = Infinity
      for (let q = 1; q < count; q++) {
        const meet = () => {
          const v = roots[k]!
          return (line[q]! + q * q - line[v]! - v * v) / (2 * (q - v))
        }
        while (meet() <= bounds[k]!) k--
        const bound = meet()
        roots[++k] = q
        bounds[k] = bound
        bounds[k + 1] = Infinity
      }
      for (let q = 0, n = 0; q < count; q++) {
        while (bounds[n + 1]! < q) n++
        d[start + q * step] = (q - roots[n]!) ** 2 + line[roots[n]!]!
      }
    }
  }
  return d.map(Math.sqrt)
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/**
 * White where the map is clear without the party, grey in the half-light around it, black where the
 * fog is as thick as it can be. Its edges run around the cells, not along them: no bump between one
 * and the next. null where nothing can be drawn.
 */
export function fogLight(
  fog: Pick<MapFog, 'open' | 'closed' | 'halo'>,
  grid: MapGrid,
  picture: MapSize,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  const scale = Math.min(
    CELL_PIXELS / grid.size,
    MAX_SIDE / Math.max(picture.width, picture.height),
  )
  const w = (canvas.width = Math.max(1, Math.round(picture.width * scale)))
  const h = (canvas.height = Math.max(1, Math.round(picture.height * scale)))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  const cell = grid.size * scale
  const all = cellsOf(grid, picture)

  /** Some cells as one rounded shape: 1 inside, 0 outside, a half on its edge. */
  const shape = (keys: readonly CellKey[], spare: number) => {
    const wanted = new Set(keys)
    const path = new Path2D(
      cellsPath(
        grid,
        all.filter(({ key }) => wanted.has(key)),
      ),
    )
    context.fillStyle = 'black'
    context.fillRect(0, 0, w, h)
    context.save()
    context.scale(w / picture.width, h / picture.height)
    context.fillStyle = context.strokeStyle = 'white'
    context.lineWidth = spare * 2 * grid.size
    context.lineJoin = 'round'
    context.fill(path)
    context.stroke(path)
    context.restore()
    const { data } = context.getImageData(0, 0, w, h)
    const values = Float32Array.from({ length: w * h }, (_, i) => data[i * 4]! / 255)
    return blur(values, w, h, ROUND * cell)
  }

  const open = shape(fog.open, SPARE)
  // They give up less: one of them alone among the clear ones must not fade away.
  const closed = shape(fog.closed, SPARE / 2)
  const far = distances((i) => open[i]! > 0.5, w, h)
  const reach = Math.max(fog.halo, SOFTEST_EDGE) * cell
  const light = blur(
    far.map((d, i) => Math.max(0, 1 - d / reach) * (1 - smooth(0.1, 0.65, closed[i]!))),
    w,
    h,
    0.1 * cell,
  )
  const image = context.createImageData(w, h)
  light.forEach((v, i) => image.data.set([v * 255, v * 255, v * 255, 255], i * 4))
  context.putImageData(image, 0, 0)
  return canvas
}
