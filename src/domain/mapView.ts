import { z } from 'zod'

import type { MapPoint, MapSize } from './mapGrid'

export const MAX_MAP_ZOOM = 8

/** Which part of a map fills the frame: 1 = all of it. x and y are its middle, from 0 to 1. */
export const MapViewSchema = z.object({
  zoom: z.number().min(1).max(MAX_MAP_ZOOM),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
})
export type MapView = z.infer<typeof MapViewSchema>

export const WHOLE_MAP: MapView = { zoom: 1, x: 0.5, y: 0.5 }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/**
 * Where the picture lies in a frame. Whole, it is centred; larger than the frame, its edges never
 * come inside. The same view means the same part of the map in every frame of the same shape.
 */
export function placeMap(frame: MapSize, picture: MapSize, view: MapView) {
  const fit = Math.min(frame.width / picture.width, frame.height / picture.height)
  const width = picture.width * fit * view.zoom
  const height = picture.height * fit * view.zoom
  const start = (room: number, size: number, middle: number) =>
    size <= room ? (room - size) / 2 : clamp(room / 2 - middle * size, room - size, 0)
  return {
    left: start(frame.width, width, view.x),
    top: start(frame.height, height, view.y),
    width,
    height,
  }
}

/** The view whose picture would start there, its middle brought to where the edges let it be. */
function viewAt(frame: MapSize, picture: MapSize, zoom: number, left: number, top: number) {
  const size = placeMap(frame, picture, { zoom, x: 0.5, y: 0.5 })
  const middle = (room: number, full: number, start: number) =>
    full <= room ? 0.5 : clamp((room / 2 - start) / full, room / 2 / full, 1 - room / 2 / full)
  return {
    zoom,
    x: middle(frame.width, size.width, left),
    y: middle(frame.height, size.height, top),
  }
}

/** Brings a point of the picture to the middle of the frame, as far as its edges let it. */
export function centreMap(frame: MapSize, picture: MapSize, at: MapPoint, zoom: number): MapView {
  const { width, height } = placeMap(frame, picture, { zoom, x: 0.5, y: 0.5 })
  const left = frame.width / 2 - (at.x / picture.width) * width
  const top = frame.height / 2 - (at.y / picture.height) * height
  return viewAt(frame, picture, zoom, left, top)
}

/** Moves the picture by some pixels of the frame. */
export function panMap(frame: MapSize, picture: MapSize, view: MapView, by: MapPoint): MapView {
  const { left, top } = placeMap(frame, picture, view)
  return viewAt(frame, picture, view.zoom, left + by.x, top + by.y)
}

/** Zooms around a point of the frame (its middle when left out), which stays where it is. */
export function zoomMap(
  frame: MapSize,
  picture: MapSize,
  view: MapView,
  factor: number,
  at: MapPoint = { x: frame.width / 2, y: frame.height / 2 },
): MapView {
  const zoom = clamp(view.zoom * factor, 1, MAX_MAP_ZOOM)
  const { left, top } = placeMap(frame, picture, view)
  const grown = zoom / view.zoom
  return viewAt(frame, picture, zoom, at.x - (at.x - left) * grown, at.y - (at.y - top) * grown)
}
