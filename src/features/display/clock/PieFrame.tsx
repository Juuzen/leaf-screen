import type { Style } from '@/shared/theme/theme'

import { pointAt, TAU } from './pieShape'

const range = (count: number) => Array.from({ length: count }, (_, i) => i)
const at = (angle: number, radius: number) =>
  pointAt(angle, radius)
    .map((n) => n.toFixed(2))
    .join(' ')
const LINE = { fill: 'none', className: 'clock-line' } as const

function Classic() {
  return (
    <>
      <circle r="50" strokeWidth="3.5" {...LINE} />
      <circle r="54.5" strokeWidth="1.5" strokeOpacity="0.35" {...LINE} />
    </>
  )
}

function High() {
  return (
    <>
      <circle r="48.5" strokeWidth="1.5" {...LINE} />
      <circle r="52.5" strokeWidth="1" strokeOpacity="0.6" {...LINE} />
      {range(4).map((i) => (
        <g key={i} transform={`rotate(${i * 90})`}>
          <path d="M0-59 4.5-52.5 0-46-4.5-52.5Z" className="clock-metal" />
          <path
            transform="rotate(45)"
            d="M-13-51C-8-59-2-57-2-53.5M13-51C8-59 2-57 2-53.5"
            strokeWidth="1.6"
            strokeLinecap="round"
            {...LINE}
          />
        </g>
      ))}
    </>
  )
}

function Techno() {
  const octagon = (radius: number) =>
    `M${range(8)
      .map((i) => at(((i + 0.5) * TAU) / 8, radius))
      .join('L')}Z`
  return (
    <>
      <path d={octagon(52)} strokeWidth="1.3" strokeOpacity="0.7" {...LINE} />
      <path
        d={octagon(57)}
        strokeWidth="3"
        pathLength={80}
        strokeDasharray="4 6"
        strokeDashoffset="2"
        {...LINE}
      />
      {range(8).map((i) => (
        <path key={i} transform={`rotate(${i * 45})`} d="M0-48V-54" strokeWidth="2" {...LINE} />
      ))}
    </>
  )
}

function Natural() {
  const vine = (from: number, to: number) =>
    `M${at(from * TAU, 50.5)}A50.5 50.5 0 0 1 ${at(to * TAU, 50.5)}`
  return (
    <>
      <path
        d={vine(0.02, 0.44) + vine(0.52, 0.94)}
        strokeWidth="2"
        strokeLinecap="round"
        {...LINE}
      />
      {[0.12, 0.2, 0.62, 0.7].map((turn, i) => (
        <path
          key={turn}
          transform={`translate(${at(turn * TAU, 50.5)}) rotate(${turn * 360 + (i % 2 ? 28 : -28)}) scale(0.8)`}
          d="M0 0C3-6 10-7 15-1 10 4 4 4 0 0Z"
          className="clock-metal"
        />
      ))}
    </>
  )
}

function Steampunk() {
  const teeth = range(12)
    .map((i) => {
      const angle = (i * TAU) / 12
      return [
        at(angle - 0.13, 52.5),
        at(angle - 0.09, 58),
        at(angle + 0.09, 58),
        at(angle + 0.13, 52.5),
      ].join('L')
    })
    .join('L')
  return (
    <>
      <path
        fillRule="evenodd"
        d={`M${teeth}ZM46.5 0A46.5 46.5 0 1 0-46.5 0 46.5 46.5 0 1 0 46.5 0Z`}
        className="clock-metal"
      />
      {range(12).map((i) => {
        const [x, y] = pointAt(((i + 0.5) * TAU) / 12, 49.8)
        return <circle key={i} cx={x} cy={y} r="1.3" className="clock-deep" />
      })}
    </>
  )
}

const FRAMES = {
  classic: Classic,
  high: High,
  techno: Techno,
  natural: Natural,
  steampunk: Steampunk,
} satisfies Record<Style, () => React.ReactNode>

/** What goes around a pie, in the smooth finish. */
export function PieFrame({ style }: { style: Style }) {
  const Frame = FRAMES[style]
  return <Frame />
}

/** The screw in the middle of the gear. */
export function PieHub() {
  return (
    <>
      <circle r="8" strokeWidth="2" className="clock-metal clock-screw" />
      <path d="M-4.5-2 4.5 2" strokeWidth="2" className="clock-screw" />
    </>
  )
}
