import { create } from 'zustand'

import { goLive } from '@/app/show/liveScene'
import { battleStore } from '@/app/store'
import { isFighting } from '@/domain'

type Target = { id: string; name: string }

type InterruptState = {
  /** The scene waiting for the GM to give up the battle in progress; null = nothing to ask. */
  scene: Target | null
  close: () => void
}

export const useInterruptBattle = create<InterruptState>()((set) => ({
  scene: null,
  close: () => set({ scene: null }),
}))

/**
 * "Manda in onda" of a scene, from wherever it is pressed. With a battle in progress it asks
 * first (InterruptBattleDialog): going on air closes the battle, with no outcome.
 */
export function sendScene({ id, name }: Target): void {
  if (isFighting(battleStore.getState().battle))
    useInterruptBattle.setState({ scene: { id, name } })
  else void goLive(id)
}
