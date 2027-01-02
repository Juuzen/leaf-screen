import { AnimatePresence, motion } from 'motion/react'
import { memo, useEffect, useId, useMemo, useRef, type ReactNode, type Ref } from 'react'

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
  type MapFog,
  type MapGrid,
  type MapPicture,
  type MapSize,
  type MapSnapshot,
  type MapView,
  type PartyOnMap,
} from '@/domain'
import { FOG_COLORS, markerLoader } from '@/effects'

import { FogLayer } from './FogLayer'
import { fogLight } from './fogLight'
import { FogMask } from './FogMask'
import { CrossShape } from './MapCross'
import { PartyOnCell } from './PartyMarker'
import { TravelRoute } from './TravelRoute'
import { useWalk } from './useWalk'

/** The cross reads even where the GM makes the lines almost invisible. */
const CROSS_OPACITY = 0.9
/** How much of its cell a cross takes, from the middle. */
const CROSS_REACH = 0.27

/** How much of the fog the GM sees. */
const VEIL = 0.55
/** The fog comes and goes as the GM turns it on and off; on a map that opens it is there already. */
const FOG_FADE = { initial: { opacity: 0 }, exit: { opacity: 0 }, transition: { duration: 0.6 } }

type ArtProps = {
  picture: MapSize
  grid: MapGrid
  showGrid: boolean
  levels: MapSnapshot['levels']
}

/** The levels, the crosses and the lines. It never changes while the view does. */
const MapArt = memo(function MapArt({ picture, grid, showGrid, levels }: ArtProps) {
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

type Props = ArtProps & {
  picture: MapPicture
  view: MapView
  party: PartyOnMap | null
  /** null = the whole map is in sight. */
  fog?: MapFog | null
  /** The GM sees through the fog. */
  veil?: boolean
  /** The names on the map: the fog covers them too. */
  texts?: ReactNode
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
  /** Over the picture and its fog, moving with it. */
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
  fog = null,
  veil = false,
  texts,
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
  const land = useRef<HTMLDivElement>(null)
  // What comes from the channel is new every time, even when it says the same.
  const cells = fog && JSON.stringify([fog.open, fog.closed, fog.halo, grid, picture])
  const light = useMemo(() => {
    if (!cells) return null
    const [open, closed, halo, on, size] = JSON.parse(cells) as [
      string[],
      string[],
      number,
      MapGrid,
      MapSize,
    ]
    return fogLight({ open, closed, halo }, on, size)
  }, [cells])
  const whole = placeMap(frame, picture, WHOLE_MAP)
  const placed = placeMap(frame, picture, view)
  const percent = (part: number, all: number) => `${(part / all) * 100}%`
  const box = {
    className: `absolute top-0 left-0 origin-top-left ${
      smooth ? 'transition-transform duration-300 ease-out motion-reduce:transition-none' : ''
    }`,
    style: {
      width: percent(whole.width, frame.width),
      height: percent(whole.height, frame.height),
      transform: `translate(${percent(placed.left, whole.width)}, ${percent(placed.top, whole.height)}) scale(${view.zoom})`,
    },
  }
  const mask = fog && {
    fog,
    light,
    at: at ?? (fog.at && cellAt(grid, fog.at).centre),
    grid,
    picture,
  }
  return (
    <>
      {url && (
        <img
          src={url}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-xl"
        />
      )}
      <AnimatePresence initial={false}>
        {fog && !veil && (
          // Even blurred, the map beside itself would tell its coasts.
          <motion.div
            key="sides"
            {...FOG_FADE}
            animate={{ opacity: 1 }}
            className="absolute inset-0"
            style={{ background: FOG_COLORS[fog.style] }}
          />
        )}
      </AnimatePresence>
      <div ref={land} {...box}>
        {url && (
          <img
            src={url}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full"
            onLoad={onReady}
            onError={onReady}
          />
        )}
        {mask && !levels && texts}
      </div>
      <AnimatePresence initial={false}>
        {mask && (
          <motion.div
            key="fog"
            {...FOG_FADE}
            animate={{ opacity: veil ? VEIL : 1 }}
            className="pointer-events-none absolute inset-0"
          >
            <FogLayer {...mask} walking={walking} land={land} frame={frame}>
              <div {...box}>
                <FogMask {...mask} inverse>
                  <rect
                    width={picture.width}
                    height={picture.height}
                    fill={FOG_COLORS[mask.fog.style]}
                  />
                </FogMask>
              </div>
            </FogLayer>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={ref} {...box}>
        <MapArt picture={picture} grid={grid} showGrid={showGrid} levels={levels} />
        {/* The colours of the levels would hide the texts: there they fade with the distance. */}
        {!mask ? texts : levels && <FogMask {...mask}>{texts}</FogMask>}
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
