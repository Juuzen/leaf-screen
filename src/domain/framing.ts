import { z } from 'zod'

import { FIELD_HEIGHT, FIELD_WIDTH, normalizeRotation } from './placement'

export const MIN_FRAMING_SCALE = 0.1
export const MAX_FRAMING_SCALE = 8

/**
 * How a scene's picture sits in the 16:9 screen: moved (stage px), sized and turned around its
 * centre, starting from the picture covering the whole screen. It never moves on air.
 */
export const FramingSchema = z.object({
  x: z.number().min(-FIELD_WIDTH).max(FIELD_WIDTH),
  y: z.number().min(-FIELD_HEIGHT).max(FIELD_HEIGHT),
  scale: z.number().min(MIN_FRAMING_SCALE).max(MAX_FRAMING_SCALE),
  rotation: z.number().min(-180).max(180),
  flipX: z.boolean(),
  flipY: z.boolean(),
})
export type Framing = z.infer<typeof FramingSchema>

/** The picture as uploaded, covering the screen. */
export const DEFAULT_FRAMING: Framing = {
  x: 0,
  y: 0,
  scale: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
}

const clamp = (value: number, max: number, min = -max) => Math.min(Math.max(value, min), max)

export function clampFraming(f: Framing): Framing {
  return {
    ...f,
    x: Math.round(clamp(f.x, FIELD_WIDTH)),
    y: Math.round(clamp(f.y, FIELD_HEIGHT)),
    scale: Math.round(clamp(f.scale, MAX_FRAMING_SCALE, MIN_FRAMING_SCALE) * 1000) / 1000,
    rotation: Math.round(normalizeRotation(f.rotation)),
  }
}

/** Resizes keeping still the stage point under the pointer (measured from the centre). */
export function zoomAt(f: Framing, factor: number, point: { x: number; y: number }): Framing {
  const { scale } = clampFraming({ ...f, scale: f.scale * factor })
  const ratio = scale / f.scale
  return clampFraming({
    ...f,
    scale,
    x: point.x - (point.x - f.x) * ratio,
    y: point.y - (point.y - f.y) * ratio,
  })
}

/** A picture's own size, in its pixels. */
export type PictureSize = { width: number; height: number }

/** Sides of the picture at 100% zoom, when it covers the screen. */
function baseSize({ width, height }: PictureSize): PictureSize {
  const k = Math.max(FIELD_WIDTH / width, FIELD_HEIGHT / height)
  return { width: width * k, height: height * k }
}

const turn = (degrees: number) => ({
  cos: Math.cos((degrees * Math.PI) / 180),
  sin: Math.sin((degrees * Math.PI) / 180),
})

/** Sides of the upright box around a rectangle turned by `degrees`. */
function boxAround({ width, height }: PictureSize, degrees: number): PictureSize {
  const { cos, sin } = turn(degrees)
  return {
    width: width * Math.abs(cos) + height * Math.abs(sin),
    height: width * Math.abs(sin) + height * Math.abs(cos),
  }
}

/** The whole picture as large as the screen allows, centred, keeping rotation and mirroring. */
export function fitFraming(f: Framing, size: PictureSize): Framing {
  const box = boxAround(baseSize(size), f.rotation)
  const scale = Math.min(FIELD_WIDTH / box.width, FIELD_HEIGHT / box.height)
  return clampFraming({ ...f, x: 0, y: 0, scale })
}

/** The smallest zoom at which the picture, turned as it is, can cover the whole screen. */
export function minCoverScale(rotation: number, size: PictureSize): number {
  const base = baseSize(size)
  const screen = boxAround({ width: FIELD_WIDTH, height: FIELD_HEIGHT }, rotation)
  const scale = Math.max(screen.width / base.width, screen.height / base.height)
  // Rounded up like stored zooms; the epsilon keeps an exact 1 from becoming 1.001.
  return Math.ceil(scale * 1000 - 1e-6) / 1000
}

/**
 * Moves the picture just enough to leave no part of the screen uncovered, enlarging it first
 * when it is too small to cover it from anywhere.
 */
export function coverFraming(f: Framing, size: PictureSize): Framing {
  const scale = Math.max(f.scale, minCoverScale(f.rotation, size))
  const base = baseSize(size)
  const screen = boxAround({ width: FIELD_WIDTH, height: FIELD_HEIGHT }, f.rotation)
  // Along the picture's own axes, it can move by what it has more than the turned screen.
  const roomX = Math.max((base.width * scale - screen.width) / 2, 0)
  const roomY = Math.max((base.height * scale - screen.height) / 2, 0)
  const { cos, sin } = turn(f.rotation)
  const alongX = clamp(f.x * cos + f.y * sin, roomX)
  const alongY = clamp(f.y * cos - f.x * sin, roomY)
  const x = alongX * cos - alongY * sin
  const y = alongX * sin + alongY * cos
  // Back towards the centre, where it still covers, if beyond the limits of a framing.
  // Not rounded to whole pixels: that could uncover a thin line.
  const k = Math.min(1, FIELD_WIDTH / Math.abs(x), FIELD_HEIGHT / Math.abs(y))
  return { ...f, scale, x: x * k, y: y * k }
}

export const isDefaultFraming = (f: Framing) =>
  f.x === 0 && f.y === 0 && f.scale === 1 && f.rotation === 0 && !f.flipX && !f.flipY
