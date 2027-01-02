import { useId, useMemo, type ReactNode } from 'react'

import { MIN_FOG_FADE, type MapFog, type MapGrid, type MapPoint, type MapSize } from '@/domain'

type Props = {
  fog: MapFog
  light: HTMLCanvasElement | null
  /** Where the party is; null = not on this map. */
  at: MapPoint | null
  grid: MapGrid
  picture: MapSize
  /** What is drawn is the fog, not what it covers. */
  inverse?: boolean
  children: ReactNode
}

/** Shows its children as much as the fog lets the map be seen: smooth, without its wisps. */
export function FogMask({ fog, light, at, grid, picture, inverse = false, children }: Props) {
  const id = useId()
  const url = useMemo(() => light?.toDataURL(), [light])
  const clear = (fog.clear / 2 + 0.5) * grid.size
  const far = clear + Math.max(fog.fade, MIN_FOG_FADE) * grid.size
  const { width, height } = picture
  const lighten = { mixBlendMode: 'lighten' } as const
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}-party`}>
          <stop offset={clear / far} stopColor="white" />
          <stop offset={1} stopColor="black" />
        </radialGradient>
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
          <g style={{ isolation: 'isolate', filter: inverse ? 'invert(1)' : undefined }}>
            <rect width={width} height={height} fill="black" />
            {url && (
              <image
                href={url}
                width={width}
                height={height}
                preserveAspectRatio="none"
                style={lighten}
              />
            )}
            {at && (
              <circle cx={at.x} cy={at.y} r={far} fill={`url(#${id}-party)`} style={lighten} />
            )}
            {/* Where the fog is at its thickest something may still be seen. */}
            <rect
              width={width}
              height={height}
              fill="white"
              fillOpacity={1 - fog.opacity / 100}
              style={lighten}
            />
          </g>
        </mask>
      </defs>
      <g mask={`url(#${id})`}>{children}</g>
    </svg>
  )
}
