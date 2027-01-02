import { z } from 'zod'

import type { MapPoint } from './mapGrid'

/** The pictures the party can have on a map. */
export const PARTY_MARKERS = [
  'travellers',
  'banner',
  'crystal',
  'camp',
  'lantern',
  'ship',
  'airship',
] as const
export const PartyMarkerSchema = z.enum(PARTY_MARKERS)
export type PartyMarker = z.infer<typeof PartyMarkerSchema>

/**
 * Where the party is in the whole world. There is one place, not one for each map: it cannot be
 * on two of them.
 */
export const WorldPartySchema = z.object({
  marker: PartyMarkerSchema,
  /** A point of the picture of a map; the party stands on its cell. null = on no map. */
  place: z.object({ mapId: z.string().min(1), x: z.number(), y: z.number() }).nullable(),
})
export type WorldParty = z.infer<typeof WorldPartySchema>

export const DEFAULT_WORLD_PARTY: WorldParty = { marker: 'travellers', place: null }

/** The party as one map has it. */
export type PartyOnMap = MapPoint & { marker: PartyMarker }

/** null when the party is somewhere else. */
export function partyOn({ marker, place }: WorldParty, mapId: string): PartyOnMap | null {
  return place?.mapId === mapId ? { marker, x: place.x, y: place.y } : null
}
