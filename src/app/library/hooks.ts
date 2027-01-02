import { useEffect } from 'react'

import { battleStore } from '@/app/store'
import {
  isNarrativeScene,
  partyLeavingField,
  type Area,
  type Clock,
  type Encounter,
  type Scene,
  type ShowDefaults,
  type Unit,
  type UnitKind,
  type WorldMap,
  type WorldParty,
} from '@/domain'

import { library } from './library'
import { useLiveQuery } from './liveQuery'

export function useUnits(kind: UnitKind): Unit[] | undefined {
  return useLiveQuery(() => library.listUnits(kind), `units:${kind}`)
}

/** One sheet by id (null = none); undefined while loading or when it does not exist. */
export function useUnit(id: string | null): Unit | undefined {
  return useLiveQuery(
    async () => (id ? (await library.getUnits([id])).get(id) : undefined),
    `unit:${id ?? ''}`,
  )
}

/** Every encounter by name, whatever its area. */
export function useEncounters(): Encounter[] | undefined {
  return useLiveQuery(() => library.listEncounters(), 'scenes:battle')
}

/** The areas, in the GM's order. */
export function useAreas(): Area[] | undefined {
  return useLiveQuery(() => library.listAreas(), 'areas')
}

/** The scenes and encounters of an area in the GM's order; null = the scenes in no area. */
export function useAreaScenes(areaId: string | null): Scene[] | undefined {
  return useLiveQuery(
    async () => {
      const scenes = await library.listScenes(areaId)
      return areaId === null ? scenes.filter(isNarrativeScene) : scenes
    },
    `scenes:area:${areaId ?? ''}`,
  )
}

/** How many scenes each area holds, by area id. */
export function useSceneCounts(): Record<string, number> | undefined {
  return useLiveQuery(() => library.sceneCounts(), 'scenes:counts')
}

/** One scene by id (null = none); undefined while loading or when it does not exist. */
export function useScene(id: string | null): Scene | undefined {
  return useLiveQuery(async () => (id ? library.getScene(id) : undefined), `scene:${id ?? ''}`)
}

/** Every clock, whatever it belongs to. */
export function useClocks(): Clock[] | undefined {
  return useLiveQuery(() => library.listClocks(), 'clocks')
}

/** Every map of the world, the oldest first. */
export function useMaps(): WorldMap[] | undefined {
  return useLiveQuery(() => library.listMaps(), 'maps')
}

/** Where the party is in the world. */
export function useWorldParty(): WorldParty | undefined {
  return useLiveQuery(() => library.getWorldParty(), 'world-party')
}

/** Every scene and encounter, area by area. */
export function useAllScenes(): Scene[] | undefined {
  return useLiveQuery(() => library.listScenes(), 'scenes:all')
}

export function useShowDefaults(): ShowDefaults | undefined {
  return useLiveQuery(() => library.getShowDefaults(), 'show-defaults')
}

/**
 * When party members leave the field (removed, encounter replaced or over) their sheets
 * get the PV/PM they left with. Runs in the Master shell, whatever section is open.
 */
export function usePartyWriteBack() {
  useEffect(
    () =>
      battleStore.subscribe((state, previous) => {
        if (state.battle === previous.battle) return
        const updates = partyLeavingField(previous.battle, state.battle)
        if (updates.length > 0) {
          library.writeBackParty(updates).catch((error: unknown) => {
            console.error('Could not save party PV/PM to the sheets', error)
          })
        }
      }),
    [],
  )
}
