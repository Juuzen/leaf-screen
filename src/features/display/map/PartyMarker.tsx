import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

import {
  marksWay,
  placeMap,
  type MapGrid,
  type MapPoint,
  type MapSize,
  type MapView,
  type PartyMarker as Marker,
} from '@/domain'
import { MARKER_SIZE, MARKER_WAY, markerLoader, PixelCanvas } from '@/effects'

/** The height of the screen its pixels are counted on. */
const SCREEN_HEIGHT = 1080
/** The smallest a marker is drawn, in screen pixels for each of its own: readable on a whole map. */
const MIN_SCALE = 2
const FPS = 15
/** On its way it has more to show. */
const GOING_FPS = 24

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

const part = (pixels: number) => `${(pixels / MARKER_SIZE) * 100}%`
const [WAY_X, WAY_Y] = MARKER_WAY.origin
/** The canvas that holds the wake too, its middle where that of the box is. */
const WAY_BOX = {
  width: part(MARKER_WAY.width),
  height: part(MARKER_WAY.height),
  left: part(MARKER_SIZE / 2 - WAY_X),
  top: part(MARKER_SIZE / 2 - WAY_Y),
}

/** The marker on the map. One canvas, standing or going: changing it would show a gap. */
function MarkerOnMap({ marker, going }: { marker: Marker; going: boolean }) {
  return (
    <div className="absolute" style={WAY_BOX}>
      <PixelCanvas
        // The travellers only hop: they have no picture of their own for it.
        load={(going && markerLoader(`${marker}-going`)) || markerLoader(marker)!}
        fps={going ? GOING_FPS : FPS}
        {...MARKER_WAY}
      />
    </div>
  )
}

type Props = {
  /** null = not on this map. */
  party: {
    marker: Marker
    /** The middle of its cell, or a point between two. */
    at: MapPoint
    left: boolean
    /** It is on a journey: it gets to another place on its own feet. */
    travelling: boolean
    walking: boolean
    /** How far it is off the ground, in parts of its size. */
    hop: number
  } | null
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
  // Moved by hand it leaves a place and appears on the next; on a journey it goes there.
  const place = party && `${party.at.x},${party.at.y}`
  const [spot, setSpot] = useState({ place, jumps: 0 })
  if (spot.place !== place) {
    setSpot({ place, jumps: party?.travelling ? spot.jumps : spot.jumps + 1 })
  }
  return (
    <AnimatePresence mode="wait" initial={false}>
      {party && (
        <motion.div
          key={spot.jumps}
          data-testid="map-party"
          data-marker={party.marker}
          data-left={party.left}
          className={`pointer-events-none absolute aspect-square ${
            smooth
              ? 'transition-[left,top,width] duration-300 ease-out motion-reduce:transition-none'
              : ''
          }`}
          style={{
            left: `${((placed.left + party.at.x * scale) / frame.width) * 100}%`,
            top: `${((placed.top + party.at.y * scale) / frame.height) * 100}%`,
            width: `${(size / frame.width) * 100}%`,
            x: '-50%',
            y: '-50%',
          }}
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.25 }}
        >
          <div
            className={`relative h-full w-full ${
              party.walking ? '' : 'transition-transform duration-200 motion-reduce:transition-none'
            }`}
            style={{
              transform: `translateY(${-party.hop * 100}%) scaleX(${party.left && marksWay(party.marker) ? -1 : 1})`,
            }}
          >
            <MarkerOnMap marker={party.marker} going={party.walking} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
