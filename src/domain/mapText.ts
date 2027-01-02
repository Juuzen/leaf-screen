import { z } from 'zod'

import type { MapPoint } from './mapGrid'
import { DEFAULT_FONT_ID, FontIdSchema, MAX_TEXT_LENGTH } from './text'

export const MAX_MAP_TEXTS = 50
export const MIN_MAP_TEXT_SIZE = 8
/** Larger than any picture needs: a picture of 8000 px has names of some hundreds. */
export const MAX_MAP_TEXT_SIZE = 2000
export const MIN_MAP_TEXT_OPACITY = 10
export const MAX_LETTER_SPACING = 200
export const MIN_LETTER_SPACING = -10
/** Half a turn, for both the rotation and the curve. */
export const HALF_TURN = 180

const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const degrees = z.int().min(-HALF_TURN).max(HALF_TURN)

/** A name written on a map: a sea, a city, a forest. It is part of the map and grows with it. */
export const MapTextSchema = z.object({
  id: z.string().min(1),
  text: z.string().max(MAX_TEXT_LENGTH),
  /** Where its middle is, in pixels of the picture, like its size. */
  x: z.number(),
  y: z.number(),
  fontId: FontIdSchema,
  sizePx: z.number().min(MIN_MAP_TEXT_SIZE).max(MAX_MAP_TEXT_SIZE),
  color,
  opacity: z.int().min(MIN_MAP_TEXT_OPACITY).max(100),
  outline: z.boolean(),
  outlineColor: color,
  shadow: z.boolean(),
  /** More room between the letters, in hundredths of the size. */
  spacing: z.int().min(MIN_LETTER_SPACING).max(MAX_LETTER_SPACING),
  rotation: degrees,
  /** About how much of a circle it lies on: 0 = straight, above = a hill, below = a valley. */
  curve: degrees,
  /** Whether the players read it, while the texts of the map are shown. */
  visible: z.boolean(),
})
export type MapText = z.infer<typeof MapTextSchema>

/** A new text, straight and shown. It looks like another one when there is one to follow. */
export function createMapText(
  id: string,
  text: string,
  at: MapPoint & { sizePx: number },
  like?: MapText,
): MapText {
  return {
    fontId: DEFAULT_FONT_ID,
    color: '#ffffff',
    opacity: 100,
    outline: true,
    outlineColor: '#1a1026',
    shadow: false,
    spacing: 0,
    ...at,
    ...like,
    id,
    text,
    x: at.x,
    y: at.y,
    rotation: 0,
    curve: 0,
    visible: true,
  }
}
