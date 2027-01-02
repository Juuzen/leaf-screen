import { z } from 'zod'

import type { MapPoint } from './mapGrid'

/** What the party can look like on a map: on foot, or what it travels on. */
export const PARTY_MARKERS = ['travellers', 'ship', 'airship'] as const
export const PartyMarkerSchema = z.enum(PARTY_MARKERS)
export type PartyMarker = z.infer<typeof PartyMarkerSchema>

/** How long it takes to cross a cell; the pictures of the ship and the airship last as much. */
export const WALK_SECONDS: Readonly<Record<PartyMarker, number>> = {
  travellers: 1.4,
  ship: 1.8,
  airship: 1.8,
}
/** The travellers always look at the players; the others look where they go. */
export const marksWay = (marker: PartyMarker) => marker !== 'travellers'

/**
 * Where the party is in the whole world. There is one place, not one for each map: it cannot be
 * on two of them.
 */
export const WorldPartySchema = z.object({
  /** One that is no longer there gives way to the first. */
  marker: PartyMarkerSchema.catch('travellers'),
  /** A point of the picture of a map; the party stands on its cell. null = on no map. */
  place: z.object({ mapId: z.string().min(1), x: z.number(), y: z.number() }).nullable(),
  /** The way it was going: to the left, or to the right. */
  left: z.boolean().default(false),
})
export type WorldParty = z.infer<typeof WorldPartySchema>

export const DEFAULT_WORLD_PARTY: WorldParty = {
  marker: 'travellers',
  place: null,
  left: false,
}

/** The party as one map has it. */
export type PartyOnMap = MapPoint & { marker: PartyMarker; left: boolean }

/** null when the party is somewhere else. */
export function partyOn({ marker, place, left }: WorldParty, mapId: string): PartyOnMap | null {
  return place?.mapId === mapId ? { marker, x: place.x, y: place.y, left } : null
}
