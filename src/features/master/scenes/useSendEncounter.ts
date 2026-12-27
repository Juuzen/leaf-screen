import { useRef } from 'react'
import { useNavigate } from 'react-router'

import { library } from '@/app/library/library'
import { startEncounter } from '@/app/show/startEncounter'
import type { Encounter } from '@/domain'

import { sectionPath } from '../shell/sections'
import { defaultSelection } from '../stage/regiaModel'
import { useRegia } from '../stage/regiaStore'

/**
 * "Manda in onda" of an encounter: it starts, and the GM goes to the Battle page. Meanwhile the
 * Regia moves on to what comes after it in its area, ready for when the battle is over.
 */
export function useSendEncounter() {
  const navigate = useNavigate()
  const reveal = useRegia((s) => s.reveal)
  // Pressed twice, it starts once.
  const starting = useRef(false)
  return async (encounter: Encounter) => {
    if (starting.current) return
    starting.current = true
    try {
      const { ok, missing } = await startEncounter(encounter)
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
