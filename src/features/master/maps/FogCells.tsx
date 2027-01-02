import { cellsOf, cellsPath, type FogMarks, type MapGrid, type MapSize } from '@/domain'

const EYE = 'M-.9 0C-.5-.6.5-.6.9 0 .5.6-.5.6-.9 0Z'
/** The thickness of an outline, and how large an eye is, in cells. */
const LINE = 1 / 24
const EYE_SIZE = 0.24

/** The cells the GM marked by hand: an open eye, or a barred one. */
export function FogCells({
  marks,
  grid,
  picture,
}: {
  marks: FogMarks
  grid: MapGrid
  picture: MapSize
}) {
  const all = cellsOf(grid, picture)
  const line = grid.size * LINE
  return (
    <svg
      viewBox={`0 0 ${picture.width} ${picture.height}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {(['open', 'closed'] as const).map((mark) => {
        const cells = all.filter(({ key }) => marks[key] === mark)
        const closed = mark === 'closed'
        return (
          <g key={mark} data-testid={`fog-${mark}`}>
            <path
              d={cellsPath(grid, cells)}
              fill={closed ? 'black' : 'white'}
              fillOpacity={closed ? 0.5 : 0.16}
              stroke="white"
              strokeWidth={line}
              strokeDasharray={closed ? `${line * 3} ${line * 2}` : undefined}
            />
            {cells.map(({ key, centre }) => (
              <g
                key={key}
                transform={`translate(${centre.x} ${centre.y}) scale(${grid.size * EYE_SIZE})`}
                fill="none"
                stroke="white"
                strokeWidth={0.2}
                strokeLinecap="round"
              >
                <path d={EYE} />
                <circle r={0.2} fill="white" />
                {closed && <path d="M-.75-.75.75.75" />}
              </g>
            ))}
          </g>
        )
      })}
    </svg>
  )
}
