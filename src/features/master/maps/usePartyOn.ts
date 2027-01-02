import { useWorldParty } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { partyOn, type MapPoint } from '@/domain'

/** The party as this map has it, and how to bring it here: it leaves any other map. */
export function usePartyOn(mapId: string) {
  const world = useWorldParty()
  return {
    party: world ? partyOn(world, mapId) : null,
    moveParty: (to: MapPoint) =>
      void library.updateWorldParty({ place: { mapId, x: to.x, y: to.y } }),
  }
}
