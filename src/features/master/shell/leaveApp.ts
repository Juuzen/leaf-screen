import { useEffect } from 'react'
import { create } from 'zustand'

import { isDesktop } from '@/app/platform/desktop'
import { battleStore } from '@/app/store'
import { isFighting } from '@/domain'

type LeaveState = {
  /** What closes the app, waiting for the GM to give up the battle; null = nothing to ask. */
  leave: (() => void) | null
  cancel: () => void
}

export const useLeave = create<LeaveState>()((set) => ({
  leave: null,
  cancel: () => set({ leave: null }),
}))

const fighting = () => isFighting(battleStore.getState().battle)

/** Closes the app with `leave`. With a battle in progress it asks first (LeaveBattleDialog). */
export function leaveApp(leave: () => void): void {
  if (fighting()) useLeave.setState({ leave })
  else leave()
}

/**
 * Closing the window in the middle of a battle asks first. The browser has a question of its own,
 * which no page can replace; the desktop app has none and stays open, so ours takes its place.
 */
export function useCloseGuard(): void {
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!fighting()) return
      event.preventDefault()
      if (isDesktop()) leaveApp(() => window.close())
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])
}
