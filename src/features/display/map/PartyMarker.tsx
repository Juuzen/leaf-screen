import { AnimatePresence, motion } from 'motion/react'

import {
  cellAt,
  placeMap,
  type MapGrid,
  type MapSize,
  type MapView,
  type PartyMarker as Marker,
  type PartyOnMap,
} from '@/domain'
import { MARKER_SIZE, markerLoader, PixelCanvas } from '@/effects'

/** The height of the screen its pixels are counted on. */
const SCREEN_HEIGHT = 1080
/** The smallest a marker is drawn, in screen pixels for each of its own: readable on a whole map. */
const MIN_SCALE = 2
const FPS = 15

/** One of the pictures of the party, playing, as large as its box. */
export function MarkerPicture({ marker, className }: { marker: Marker; className: string }) {
  return (
    <PixelCanvas
      // Every marker has its file: a test checks it.
      load={markerLoader(marker)!}
      fps={FPS}
      width={MARKER_SIZE}
      height={MARKER_SIZE}
      className={className}
    />
  )
}

type Props = {
  /** null = not on this map. */
  party: PartyOnMap | null
  grid: MapGrid
  picture: MapSize
  view: MapView
  frame: MapSize
  /** Glides with the map to a new view. */
  smooth: boolean
}

/**
 * The party in the middle of its cell, as large as the cell or a little more when that is small.
 * Each of its pixels is a whole number of the screen's, so they all stay square.
 */
export function PartyOnCell({ party, grid, picture, view, frame, smooth }: Props) {
  const unit = frame.height / SCREEN_HEIGHT
  const placed = placeMap(frame, picture, view)
  const scale = placed.width / picture.width
  const size =
    Math.max(MIN_SCALE, Math.round((grid.size * scale) / unit / MARKER_SIZE)) * MARKER_SIZE * unit
  const centre = party && cellAt(grid, party).centre
  return (
    <AnimatePresence mode="wait" initial={false}>
      {party && centre && (
        <motion.div
          // For now it leaves a place and appears on the next.
          key={`${party.x},${party.y}`}
          data-testid="map-party"
          data-marker={party.marker}
          className={`pointer-events-none absolute aspect-square ${
            smooth
              ? 'transition-[left,top,width] duration-300 ease-out motion-reduce:transition-none'
              : ''
          }`}
          style={{
            left: `${((placed.left + centre.x * scale) / frame.width) * 100}%`,
            top: `${((placed.top + centre.y * scale) / frame.height) * 100}%`,
            width: `${(size / frame.width) * 100}%`,
            x: '-50%',
            y: '-50%',
          }}
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.25 }}
        >
          <MarkerPicture marker={party.marker} className="h-full w-full" />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
