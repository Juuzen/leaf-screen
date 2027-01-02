import type { LiveTravel } from '@/domain'

/** For the GM, while choosing the path: the day of each cell, or the days when it comes back. */
export function TravelDays({ travel, size }: { travel: LiveTravel; size: number }) {
  const days = new Map<string, { x: number; y: number; text: string }>()
  travel.cells.slice(1).forEach(({ x, y }, i) => {
    const key = `${x},${y}`
    const before = days.get(key)
    days.set(key, { x, y, text: before ? `${before.text}·${i + 1}` : `${i + 1}` })
  })
  return [...days].map(([key, { x, y, text }]) => {
    const width = size * (0.3 + text.length * 0.16)
    return (
      <g key={key} transform={`translate(${x} ${y})`}>
        <rect
          x={-width / 2}
          y={size * -0.23}
          width={width}
          height={size * 0.46}
          rx={size * 0.23}
          fill="black"
          stroke="white"
          strokeWidth={size * 0.03}
        />
        <text
          textAnchor="middle"
          y={size * 0.105}
          fontSize={size * 0.3}
          fontWeight={700}
          fill="white"
        >
          {text}
        </text>
      </g>
    )
  })
}
