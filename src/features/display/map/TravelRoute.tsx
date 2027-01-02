import { motion } from 'motion/react'
import { memo, useMemo } from 'react'

import { travelDays, type LiveTravel, type MapGrid, type MapPoint } from '@/domain'
import { useTheme } from '@/shared/theme/themeStore'

import { routePoint } from './route'

/** Dashes for each cell crossed: squares need more room to stay apart. */
const PER_CELL = { soft: 4, pixel: 3 }
/** The squares of the pixel finish, in parts of a cell. */
const SQUARES = 24
/** Once approved the line is drawn from the party on, a dash after the other. */
const DRAW_MS = 35
const MAX_DRAW_MS = 900
const RIM = 0.8

type DashProps = MapPoint & { angle: number; size: number }

function Dash({ x, y, angle, size }: DashProps) {
  const half = size * 0.06
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} strokeLinecap="round">
      <line x1={-half} x2={half} stroke="black" strokeOpacity={RIM} strokeWidth={size * 0.115} />
      <line x1={-half} x2={half} stroke="white" strokeWidth={size * 0.058} />
    </g>
  )
}

/** White squares with a dark rim, all on one grid: a turned dash would have soft edges. */
function Squares({ x, y, size, at }: MapPoint & { size: number; at: [number, number][] }) {
  const unit = size / SQUARES
  const snap = (n: number) => Math.round(n / unit) * unit
  // A little larger than they are: no light comes through between two of them.
  const side = (n: number) => unit * (n + 0.02)
  return (
    <g shapeRendering="crispEdges">
      {at.map(([a, b]) => (
        <rect
          key={`${a},${b}`}
          x={snap(x + a * unit) - unit}
          y={snap(y + b * unit) - unit}
          width={side(3)}
          height={side(3)}
          fill="black"
        />
      ))}
      {at.map(([a, b]) => (
        <rect
          key={`${a},${b}`}
          x={snap(x + a * unit)}
          y={snap(y + b * unit)}
          width={side(1)}
          height={side(1)}
          fill="white"
        />
      ))}
    </g>
  )
}

/** Four squares along the line, two thick. */
function PixelDash({ angle, ...place }: DashProps) {
  const way = (angle * Math.PI) / 180
  const flat = Math.abs(Math.cos(way)) > 0.7
  const at = new Map<string, [number, number]>()
  for (const step of [-1.65, -0.55, 0.55, 1.65]) {
    const a = Math.round(Math.cos(way) * step)
    const b = Math.round(Math.sin(way) * step)
    const thick: [number, number] = flat ? [a, b + 1] : [a + 1, b]
    at.set(`${a},${b}`, [a, b]).set(`${thick[0]},${thick[1]}`, thick)
  }
  return <Squares {...place} at={[...at.values()]} />
}

function Goal({ x, y, size }: MapPoint & { size: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="none">
      <circle r={size * 0.2} stroke="black" strokeOpacity={RIM} strokeWidth={size * 0.115} />
      <circle r={size * 0.2} stroke="white" strokeWidth={size * 0.055} />
      <circle
        r={size * 0.075}
        fill="white"
        stroke="black"
        strokeOpacity={RIM}
        strokeWidth={size * 0.03}
      />
    </g>
  )
}
const PIXEL_GOAL = [
  '.#####.',
  '#.....#',
  '#.....#',
  '#..#..#',
  '#.....#',
  '#.....#',
  '.#####.',
].flatMap((row, b) =>
  [...row].flatMap((c, a): [number, number][] => (c === '#' ? [[a - 3, b - 3]] : [])),
)

/** The dashes: those behind the party are faint, all of them while the GM is choosing. */
const Dashes = memo(function Dashes({
  travel,
  size,
  passed,
}: {
  travel: LiveTravel
  size: number
  /** How many the party has left behind. */
  passed: number
}) {
  const finish = useTheme((s) => s.finish)
  const { cells } = travel
  const planning = travel.phase === 'planning'
  const count = Math.max(0, travelDays(travel) * PER_CELL[finish] - 1)
  const dashes = useMemo(
    () => Array.from({ length: count }, (_, i) => routePoint(cells, (i + 0.5) / PER_CELL[finish])),
    [cells, count, finish],
  )
  const Shape = finish === 'pixel' ? PixelDash : Dash
  return dashes.map((dash, i) => (
    <g
      key={i}
      data-testid="travel-dash"
      className="transition-opacity duration-200"
      opacity={i < passed ? 0.32 : planning ? 0.72 : 1}
    >
      <g
        // Approved, they are drawn again.
        key={planning ? 'planned' : 'approved'}
        className="travel-dash"
        style={{
          transformOrigin: `${dash.x}px ${dash.y}px`,
          animationDelay: planning ? undefined : `${Math.min(MAX_DRAW_MS, i * DRAW_MS)}ms`,
        }}
      >
        <Shape {...dash} size={size} />
      </g>
    </g>
  ))
})

/** The path of the party over the map, in pixels of the picture, and where it ends. */
export function TravelRoute({
  travel,
  grid,
  progress,
}: {
  travel: LiveTravel
  grid: MapGrid
  progress: number
}) {
  const finish = useTheme((s) => s.finish)
  const days = travelDays(travel)
  const end = travel.cells.at(-1)!
  const End = finish === 'pixel' ? PixelGoal : Goal
  return (
    <motion.g
      data-testid="travel-route"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6 }}
    >
      <Dashes travel={travel} size={grid.size} passed={Math.round(progress * PER_CELL[finish])} />
      {days > 0 && progress < days && <End x={end.x} y={end.y} size={grid.size} />}
    </motion.g>
  )
}

function PixelGoal(place: MapPoint & { size: number }) {
  return <Squares {...place} at={PIXEL_GOAL} />
}
