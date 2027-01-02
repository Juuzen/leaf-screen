import { Minus, Plus, Scan } from 'lucide-react'
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import {
  cellAt,
  cellsBetween,
  cellsPath,
  MAX_MAP_ZOOM,
  neighboursOf,
  panMap,
  WHOLE_MAP,
  zoomMap,
  type CellKey,
  type FogMarks,
  type LiveTravel,
  type MapCell,
  type MapCellValue,
  type MapFog,
  type MapPicture,
  type MapPoint,
  type MapSize,
  type MapText,
  type MapView,
  type PartyOnMap,
  type WorldMap,
} from '@/domain'
import { MapFrame, MapTexts } from '@/features/display'

import { FogCells } from './FogCells'
import { TravelDays } from './TravelDays'

const ZOOM_STEP = 1.25
/** How far the arrows move the map: a part of the frame's width. */
const PAN_STEP = 0.05
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
}

const ZOOM_BUTTON =
  'control inline-flex h-8 min-w-8 items-center justify-center gap-1.5 bg-field px-2 text-sm font-medium text-soft ring-1 ring-edge hover:bg-raised hover:text-ink-strong focus-visible:outline-focus disabled:text-dim disabled:hover:bg-field'

/** How far an arrow moves a text, and with Shift: parts of the picture's width. */
const TEXT_STEP = 0.001
const TEXT_LONG_STEP = 0.01

export type TextHandles = {
  selectedId: string | null
  onSelect: (id: string) => void
  onMove: (id: string, to: MapPoint) => void
}

type Props = {
  name: string
  picture: MapPicture
  map: Pick<WorldMap, 'grid' | 'cells' | 'tints' | 'tintLowest'>
  showGrid: boolean
  showLevels: boolean
  view: MapView
  onView: (view: MapView) => void
  /** The shape it is shown in: that of the picture, or of the players' screen. */
  frame: MapSize
  /** Pressing and dragging paints the cells instead of moving the map. */
  onPaint?: (cells: CellKey[]) => void
  texts: readonly MapText[]
  /** The texts can be taken and moved. */
  textHandles?: TextHandles
  /** null = no fog. The GM sees through it. */
  fog?: MapFog | null
  /** The cells marked for the fog are in sight: then the texts are under it, as for the players. */
  marks?: FogMarks
  party: PartyOnMap | null
  /** The journey on this map, if there is one. */
  travel: LiveTravel | null
  /** The path can be made longer or shorter: told its cells. */
  onPath?: (cells: MapPoint[]) => void
  /** The next click picks a cell, whatever else a press does: told its centre. */
  onPick?: (centre: MapPoint) => void
  /** Beside the zoom, under the map: told what the cell under the pointer is. */
  children: (hovered: MapCellValue | null) => ReactNode
}

/**
 * A map the GM works on. The wheel zooms on the pointer; dragging moves the map or paints, and
 * then the other buttons, or Space, move it. With the focus, arrows and + − do the same.
 */
export function MapPad({
  name,
  picture,
  map,
  showGrid,
  showLevels,
  view,
  onView,
  frame,
  onPaint,
  texts,
  textHandles,
  fog = null,
  marks,
  party,
  travel,
  onPath,
  onPick,
  children,
}: Props) {
  const { t } = useTranslation()
  const { grid, cells, tints, tintLowest } = map
  const pad = useRef<HTMLDivElement>(null)
  const art = useRef<HTMLDivElement>(null)
  const drag = useRef<{ kind: 'pan' | 'paint' | 'path'; x: number; y: number } | null>(null)
  /** The text being moved, and where it was taken from its middle. */
  const held = useRef<{ id: string; x: number; y: number } | null>(null)
  const space = useRef(false)
  const [moving, setMoving] = useState(false)
  const [hover, setHover] = useState<MapCell | null>(null)
  /** The cells the path may go on to. */
  const last = onPath && travel?.cells.at(-1)
  const next = useMemo(() => (last ? neighboursOf(grid, picture, last) : []), [grid, picture, last])
  const levels = useMemo(
    () => (showLevels ? { cells, tints, tintLowest } : null),
    [showLevels, cells, tints, tintLowest],
  )

  const zoom = (factor: number, at?: { x: number; y: number }) =>
    onView(zoomMap(frame, picture, view, factor, at))

  const onWheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault()
    const box = pad.current!.getBoundingClientRect()
    zoom(2 ** (-e.deltaY / 400), {
      x: ((e.clientX - box.left) / box.width) * frame.width,
      y: ((e.clientY - box.top) / box.height) * frame.height,
    })
  })
  // While the pointer is on the map Space is the map's, whatever button was pressed last.
  const onSpace = useEffectEvent((e: globalThis.KeyboardEvent) => {
    if (e.code !== 'Space' || !onPaint) return
    if (e.type === 'keydown' && !pad.current!.matches(':hover')) return
    if (e.target instanceof Element && e.target.closest('input, textarea')) return
    if (e.type === 'keydown' || space.current) e.preventDefault()
    space.current = e.type === 'keydown'
  })
  useEffect(() => {
    const element = pad.current!
    // React listens to the wheel without the right to stop the page from scrolling.
    const wheel = (e: WheelEvent) => onWheel(e)
    const key = (e: globalThis.KeyboardEvent) => onSpace(e)
    element.addEventListener('wheel', wheel, { passive: false })
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => {
      element.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [])

  /** The point of the picture under a point of the window. */
  const pictureAt = (x: number, y: number) => {
    const box = art.current!.getBoundingClientRect()
    return {
      x: ((x - box.left) / box.width) * picture.width,
      y: ((y - box.top) / box.height) * picture.height,
    }
  }

  const isInside = ({ x, y }: MapPoint) =>
    x >= 0 && y >= 0 && x <= picture.width && y <= picture.height
  const moveText = (id: string, { x, y }: MapPoint) =>
    textHandles?.onMove(id, {
      x: Math.min(Math.max(x, 0), picture.width),
      y: Math.min(Math.max(y, 0), picture.height),
    })

  const cellUnder = (e: PointerEvent) => cellAt(grid, pictureAt(e.clientX, e.clientY))

  /** The path follows the pointer, a cell at a time; back over the last step, it loses it. */
  const drawPath = (from: MapPoint, to: MapPoint) => {
    const path = [...travel!.cells]
    const keyAt = (i: number) => path.at(i) && cellAt(grid, path.at(i)!).key
    for (const key of cellsBetween(grid, from, to)) {
      if (key === keyAt(-2)) {
        path.pop()
        continue
      }
      const step = neighboursOf(grid, picture, path.at(-1)!).find((cell) => cell.key === key)
      if (step) path.push(step.centre)
    }
    if (path.length !== travel!.cells.length) onPath!(path)
  }

  const onPointerDown = (e: PointerEvent) => {
    if (onPick && e.button === 0) {
      const at = pictureAt(e.clientX, e.clientY)
      if (isInside(at)) onPick(cellAt(grid, at).centre)
      return
    }
    const step = e.button === 0 && next.find((cell) => cell.key === cellUnder(e).key)
    if (step) {
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { kind: 'path', x: e.clientX, y: e.clientY }
      onPath!([...travel!.cells, step.centre])
      return
    }
    const kind = !onPaint || e.button !== 0 || space.current ? 'pan' : 'paint'
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind, x: e.clientX, y: e.clientY }
    if (kind === 'pan') setMoving(true)
    else onPaint?.([cellAt(grid, pictureAt(e.clientX, e.clientY)).key])
  }
  const onPointerMove = (e: PointerEvent) => {
    const at = pictureAt(e.clientX, e.clientY)
    if (held.current) {
      const { id, x, y } = held.current
      moveText(id, { x: at.x - x, y: at.y - y })
      return
    }
    const from = drag.current
    if (from?.kind === 'pan') {
      const scale = frame.width / pad.current!.getBoundingClientRect().width
      const by = { x: (e.clientX - from.x) * scale, y: (e.clientY - from.y) * scale }
      onView(panMap(frame, picture, view, by))
    } else if (from?.kind === 'path') {
      if (onPath) drawPath(pictureAt(from.x, from.y), at)
    } else if (from) {
      onPaint?.(cellsBetween(grid, pictureAt(from.x, from.y), at))
    }
    if (from) drag.current = { ...from, x: e.clientX, y: e.clientY }
    const cell = isInside(at) ? cellAt(grid, at) : null
    if (cell?.key !== hover?.key) setHover(cell)
  }
  const onPointerUp = () => {
    drag.current = null
    held.current = null
    setMoving(false)
  }

  const onNext = hover !== null && next.some((cell) => cell.key === hover.key)

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const step = ARROWS[e.key]
    if (step) {
      const [x, y] = step.map((n) => n * frame.width * PAN_STEP) as [number, number]
      onView(panMap(frame, picture, view, { x, y }))
    } else if (e.key === '+') zoom(ZOOM_STEP)
    else if (e.key === '-') zoom(1 / ZOOM_STEP)
    else return
    e.preventDefault()
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div
        ref={pad}
        role="application"
        tabIndex={0}
        aria-label={t('maps.map', { name })}
        className={`relative w-full touch-none overflow-hidden rounded-lg bg-well ring-1 ring-line select-none focus-visible:outline-2 focus-visible:outline-focus ${
          moving
            ? 'cursor-grabbing'
            : onPaint || onPick || onNext
              ? 'cursor-crosshair'
              : 'cursor-grab'
        }`}
        style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
      >
        <MapFrame
          ref={art}
          picture={picture}
          grid={grid}
          // The levels always bring the grid with them.
          showGrid={showGrid || showLevels}
          levels={levels}
          view={view}
          party={party}
          fog={fog}
          veil
          texts={marks && <MapTexts texts={texts} picture={picture} />}
          travel={travel}
          frame={frame}
        >
          {marks && <FogCells marks={marks} grid={grid} picture={picture} />}
          <MapTexts
            texts={marks ? [] : texts}
            picture={picture}
            grab={
              textHandles && !onPick
                ? {
                    selectedId: textHandles.selectedId,
                    mark: picture.width / 700 / view.zoom,
                    onGrab: (text, e) => {
                      if (e.button !== 0) return
                      e.stopPropagation()
                      const at = pictureAt(e.clientX, e.clientY)
                      held.current = { id: text.id, x: at.x - text.x, y: at.y - text.y }
                      pad.current!.setPointerCapture(e.pointerId)
                      textHandles.onSelect(text.id)
                    },
                    onKeyDown: (text, e) => {
                      const step = ARROWS[e.key]
                      if (e.key === 'Enter' || e.key === ' ') textHandles.onSelect(text.id)
                      else if (step) {
                        const by = picture.width * (e.shiftKey ? TEXT_LONG_STEP : TEXT_STEP)
                        // The arrows of the pad move the map, so the other way.
                        moveText(text.id, { x: text.x - step[0] * by, y: text.y - step[1] * by })
                      } else return
                      e.preventDefault()
                      e.stopPropagation()
                    },
                  }
                : undefined
            }
          />
          {onPath && travel && (
            <svg
              viewBox={`0 0 ${picture.width} ${picture.height}`}
              // Over the line of the journey, which is over everything else here.
              className="pointer-events-none absolute inset-0 z-10 h-full w-full"
              aria-hidden="true"
            >
              <path
                data-testid="travel-next"
                d={cellsPath(grid, next)}
                fill="white"
                fillOpacity={0.2}
                stroke="white"
                strokeWidth={picture.width / 500 / view.zoom}
              />
              <TravelDays travel={travel} size={grid.size} />
            </svg>
          )}
          {hover && !moving && (!textHandles || onPick) && (
            <svg
              viewBox={`0 0 ${picture.width} ${picture.height}`}
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              <path
                d={cellsPath(grid, [hover])}
                fill={onPick || onNext ? 'white' : 'none'}
                fillOpacity={0.3}
                stroke="white"
                strokeWidth={picture.width / 400 / view.zoom}
              />
            </svg>
          )}
        </MapFrame>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 text-sm text-muted">
          {children(hover && (cells[hover.key] ?? 0))}
        </div>
        <div role="group" aria-label={t('maps.zoom')} className="ml-auto flex shrink-0 gap-1.5">
          <button
            type="button"
            className={ZOOM_BUTTON}
            aria-label={t('maps.zoomOut')}
            title={t('maps.zoomOut')}
            disabled={view.zoom <= 1}
            onClick={() => zoom(1 / ZOOM_STEP)}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <output className="inline-flex w-12 items-center justify-center text-sm text-ink-soft tabular-nums">
            {Math.round(view.zoom * 100)}%
          </output>
          <button
            type="button"
            className={ZOOM_BUTTON}
            aria-label={t('maps.zoomIn')}
            title={t('maps.zoomIn')}
            disabled={view.zoom >= MAX_MAP_ZOOM}
            onClick={() => zoom(ZOOM_STEP)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={ZOOM_BUTTON}
            disabled={view.zoom === 1}
            onClick={() => onView(WHOLE_MAP)}
          >
            <Scan className="h-4 w-4" aria-hidden="true" />
            {t('maps.whole')}
          </button>
        </div>
      </div>
    </div>
  )
}
