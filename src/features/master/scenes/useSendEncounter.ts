import { useRef } from 'react'
import { useNavigate } from 'react-router'
import { create } from 'zustand'

import { library } from '@/app/library/library'
import { startEncounter } from '@/app/show/startEncounter'
import { battleStore, showStore } from '@/app/store'
import { isFighting, isResting, type Encounter, type UnitId } from '@/domain'

import { sectionPath } from '../shell/sections'
import { defaultSelection } from '../stage/regiaModel'
import { useRegia } from '../stage/regiaStore'

/** The encounter waiting for the GM to choose who fights it; null = nothing to ask. */
export const usePartyChoice = create<{ encounter: Encounter | null }>()(() => ({
  encounter: null,
}))

/**
 * An encounter starts with these characters, and the GM goes to the Battle page. Meanwhile the
 * Regia moves on to what comes after it in its area, ready for when the battle is over.
 */
export function useLaunchEncounter() {
  const navigate = useNavigate()
  const reveal = useRegia((s) => s.reveal)
  // Pressed twice, it starts once.
  const starting = useRef(false)
  return async (encounter: Encounter, partyIds: readonly UnitId[]) => {
    if (starting.current) return
    starting.current = true
    try {
      const { ok, missing } = await startEncounter(encounter, partyIds)
      if (!ok) return // the domain says why, in the error banner
      void navigate(sectionPath('battle'), { state: { missing } })
      if (encounter.areaId === null) return
      const scenes = await library.listScenes(encounter.areaId)
      const next = defaultSelection(scenes, encounter.id)
      reveal(encounter.areaId, next?.id ?? encounter.id)
    } finally {
      starting.current = false
    }
  }
}

/**
 * "Manda in onda" of an encounter, from wherever it is pressed: PartyDialog asks who fights it.
 * Straight on when there is nobody to choose, or when it cannot start and the domain says why.
 */
export function useSendEncounter() {
  const launch = useLaunchEncounter()
  return async (encounter: Encounter) => {
    const blocked =
      isFighting(battleStore.getState().battle) || isResting(showStore.getState().show)
    if (blocked || (await library.listUnits('party')).length === 0) await launch(encounter, [])
    else usePartyChoice.setState({ encounter })
  }
}
