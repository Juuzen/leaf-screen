import { AnimatePresence } from 'motion/react'
import { memo, useEffect, useId, useMemo, type ReactNode, type Ref } from 'react'

import { useAssetUrl } from '@/app/assets/assetResolver'
import {
  BLOCKED_CELL,
  cellAt,
  cellsOf,
  cellsPath,
  looksLeft,
  MAP_LEVELS,
  placeMap,
  WHOLE_MAP,
  type LiveTravel,
  type MapGrid,
  type MapPicture,
  type MapSize,
  type MapSnapshot,
  type MapView,
  type PartyOnMap,
} from '@/domain'
import { markerLoader } from '@/effects'

import { CrossShape } from './MapCross'
import { PartyOnCell } from './PartyMarker'
import { TravelRoute } from './TravelRoute'
import { useWalk } from './useWalk'

/** The cross reads even where the GM makes the lines almost invisible. */
const CROSS_OPACITY = 0.9
/** How much of its cell a cross takes, from the middle. */
const CROSS_REACH = 0.27

type ArtProps = {
  url: string | null
  picture: MapSize
  grid: MapGrid
  showGrid: boolean
  levels: MapSnapshot['levels']
}

/** The picture, the levels, the crosses and the lines. It never changes while the view does. */
const MapArt = memo(function MapArt({ url, picture, grid, showGrid, levels }: ArtProps) {
  const crossId = useId()
  const { width, height } = picture
  const { shape, size, offsetX, offsetY } = grid
  const cells = useMemo(
    () =>
      // Only where the cells are: how the lines look does not move them.
      cellsOf({ shape, size, offsetX, offsetY } as MapGrid, { width, height }),
    [shape, size, offsetX, offsetY, width, height],
  )
  const geometry = { shape, size } as MapGrid
  const lines = useMemo(() => cellsPath({ shape, size } as MapGrid, cells), [shape, size, cells])
  const values = levels?.cells
  const color = grid.dark ? 'black' : 'white'

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {url && <image href={url} width={width} height={height} preserveAspectRatio="none" />}
      {levels &&
        MAP_LEVELS.map(({ id }, level) => {
          if (level === 0 && !levels.tintLowest) return null
          const tint = levels.tints[level]!
          return (
            <path
              key={id}
              data-testid={`map-level-${id}`}
              d={cellsPath(
                geometry,
                cells.filter((c) => (values?.[c.key] ?? 0) === level),
              )}
              fill={tint.color}
              fillOpacity={tint.opacity / 100}
            />
          )
        })}
      {showGrid && (
        <path
          data-testid="map-grid"
          d={lines}
          fill="none"
          stroke={color}
          strokeOpacity={grid.opacity / 100}
          strokeWidth={grid.line}
        />
      )}
      {levels && (
        <g fill={color} fillOpacity={CROSS_OPACITY}>
          <defs>
            <g id={crossId}>
              <CrossShape />
            </g>
          </defs>
          {cells
            .filter((c) => values?.[c.key] === BLOCKED_CELL)
            .map(({ key, centre }) => (
              <use
                key={key}
                data-testid="map-cross"
                href={`#${crossId}`}
                transform={`translate(${centre.x} ${centre.y}) scale(${size * CROSS_REACH})`}
              />
            ))}
        </g>
      )}
    </svg>
  )
})

type Props = Omit<ArtProps, 'url'> & {
  picture: MapPicture
  view: MapView
  party: PartyOnMap | null
  /** The journey on this map: then it says where the party is. */
  travel: LiveTravel | null
  /** The box it is shown in: its shape matters, not its size. */
  frame: MapSize
  /** Glides to a new view instead of jumping. */
  smooth?: boolean
  /** Told when the picture can be seen. */
  onReady?: () => void
  /** The box of the picture itself, edges included: a point of it is a point of the map. */
  ref?: Ref<HTMLDivElement>
  /** Over the picture, moving with it. */
  children?: ReactNode
}

/** A part of a map in a frame, its own picture blurred behind it where it does not reach. */
export function MapFrame({
  picture,
  grid,
  showGrid,
  levels,
  view: wanted,
  party,
  travel,
  frame,
  smooth: glides = false,
  onReady,
  ref,
  children,
}: Props) {
  const url = useAssetUrl(picture.assetId)
  const marker = party?.marker ?? null
  const { view, at, progress, walking, hop } = useWalk(travel, wanted, marker)
  // The walk moves everything by itself, a frame at a time.
  const smooth = glides && !walking
  const travelling = travel !== null
  useEffect(() => {
    // Ready before the first step. A file that does not load is told when it is drawn.
    if (travelling && marker) markerLoader(`${marker}-going`)?.().catch(() => {})
  }, [travelling, marker])
  const whole = placeMap(frame, picture, WHOLE_MAP)
  const placed = placeMap(frame, picture, view)
  const percent = (part: number, all: number) => `${(part / all) * 100}%`
  return (
    <>
      {url && (
        <img
          src={url}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-xl"
          onLoad={onReady}
          onError={onReady}
        />
      )}
      <div
        ref={ref}
        className={`absolute top-0 left-0 origin-top-left ${
          smooth ? 'transition-transform duration-300 ease-out motion-reduce:transition-none' : ''
        }`}
        style={{
          width: percent(whole.width, frame.width),
          height: percent(whole.height, frame.height),
          transform: `translate(${percent(placed.left, whole.width)}, ${percent(placed.top, whole.height)}) scale(${view.zoom})`,
        }}
      >
        <MapArt url={url} picture={picture} grid={grid} showGrid={showGrid} levels={levels} />
        {children}
        <svg
          viewBox={`0 0 ${picture.width} ${picture.height}`}
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <AnimatePresence>
            {travel && <TravelRoute key="route" travel={travel} grid={grid} progress={progress} />}
          </AnimatePresence>
        </svg>
      </div>
      <PartyOnCell
        party={
          party && {
            marker: party.marker,
            at: at ?? cellAt(grid, party).centre,
            left: travel ? looksLeft(travel) : party.left,
            travelling,
            walking,
            hop,
          }
        }
        grid={grid}
        picture={picture}
        view={view}
        frame={frame}
        smooth={smooth}
      />
    </>
  )
}
