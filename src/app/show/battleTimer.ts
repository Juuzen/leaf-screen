import { useEffect } from 'react'

import {
  battleStore as defaultBattleStore,
  showStore as defaultShowStore,
  type BattleStore,
  type ShowStore,
} from '@/app/store'
import { introEndsAt, type BattleCommand } from '@/domain'

type Deps = { battleStore?: BattleStore; showStore?: ShowStore }

/**
 * What a battle does by itself: the fighters come in when the intro track ends, and an ended
 * battle leaves the screen when its banner has been up long enough. The Master decides both: a
 * Display that loads late, or none at all, holds nothing back. After a reload of the Master it
 * goes on from where it was. Returns the stop.
 */
export function startBattleTimer({
  battleStore = defaultBattleStore,
  showStore = defaultShowStore,
}: Deps = {}): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  const sync = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    const { phase, closesAt } = battleStore.getState().battle
    const at = (time: number, command: BattleCommand) => {
      const wait = Math.max(0, time - Date.now())
      timer = setTimeout(() => battleStore.getState().dispatch(command), wait)
    }
    if (phase === 'intro') {
      at(introEndsAt(showStore.getState().show.audio.intro), { type: 'END_INTRO' })
    } else if (closesAt !== null) {
      at(closesAt, { type: 'END_ENCOUNTER' })
    }
  }
  sync()
  const unsubscribe = battleStore.subscribe((state, previous) => {
    if (state.battle.phase !== previous.battle.phase) sync()
  })
  return () => {
    unsubscribe()
    if (timer !== null) clearTimeout(timer)
  }
}

export function useBattleTimer(): void {
  useEffect(() => startBattleTimer(), [])
}
