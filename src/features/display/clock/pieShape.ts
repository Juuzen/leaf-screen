import type { ClockShape, Style } from '@/shared/theme/theme'

export const TAU = Math.PI * 2
/** Radius of a pie, in a drawing 120 wide centred on 0. */
export const PIE_RADIUS = 43

/** Half the space between two slices, and the hole in the middle. */
export const SHAPES: Record<ClockShape, { gap: number; hole: number }> = {
  pie: { gap: 1.1, hole: 0 },
  slices: { gap: 2.8, hole: 0 },
  ring: { gap: 1.4, hole: 21 },
}

/** Angles run clockwise from twelve o'clock. */
export const pointAt = (angle: number, radius: number): [number, number] => [
  Math.sin(angle) * radius,
  -Math.cos(angle) * radius,
]

const turn = (angle: number, step: number) => ((angle % step) + step) % step

/** The edge of a pie: an octagon for Techno, a petal for each slice for Natural, else a circle. */
export function edgeAt(style: Style, angle: number, slices: number): number {
  if (style === 'techno') {
    const side = TAU / 8
    return (
      ((PIE_RADIUS + 1.5) * Math.cos(side / 2)) / Math.cos(turn(angle + side / 2, side) - side / 2)
    )
  }
  if (style === 'natural') {
    const across = turn((angle / TAU) * slices, 1)
    return PIE_RADIUS * (0.84 + 0.18 * Math.sin(Math.PI * across) ** 0.55)
  }
  return PIE_RADIUS
}

const path = (points: [number, number][]) =>
  `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`

/** The outline of one slice, as wide at the edge as in the middle from its neighbours. */
export function slicePath(style: Style, shape: ClockShape, index: number, slices: number): string {
  const { gap, hole } = SHAPES[shape]
  const from = (index / slices) * TAU
  const to = ((index + 1) / slices) * TAU
  const arc = (radius: number, steps: number, at: (angle: number) => number) => {
    const inset = Math.asin(gap / radius)
    return Array.from({ length: steps + 1 }, (_, i) => {
      const angle = from + inset + ((to - from - 2 * inset) * i) / steps
      return pointAt(angle, at(angle))
    })
  }
  const outer = arc(PIE_RADIUS, 40, (angle) => edgeAt(style, angle, slices))
  if (hole > 0) return path([...outer, ...arc(hole, 20, () => hole).reverse()])
  return path([...outer, pointAt((from + to) / 2, gap / Math.sin((to - from) / 2))])
}
