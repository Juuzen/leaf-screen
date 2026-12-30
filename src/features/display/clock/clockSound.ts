import { useEffect, useRef } from 'react'

import { isClockComplete, type ShowState } from '@/domain'

import { displayAudio } from '../audio/displayAudio'
import { useLibraryFeed } from '../state/libraryFeed'
import { NOTICE_DELAY } from './ClockLayer'

/** The last slice is in its place. */
const FILL_SECONDS = 0.5

/** Seconds until a clock is seen completing after this change of the screen; null = none is. */
export function completionDelay(before: ShowState | null, now: ShowState | null): number | null {
  if (!before || !now || now.blackout.on || now.rest) return null
  const notice = now.clocks.notices[0]
  const shown = before.blackout.on || before.rest ? undefined : before.clocks.notices[0]
  if (notice && notice.seq !== shown?.seq && notice.was < notice.clock.done) {
    if (isClockComplete(notice.clock)) {
      return FILL_SECONDS + (notice.seq === notice.key ? NOTICE_DELAY : 0)
    }
  }
  const { window, list } = now.clocks
  if (!window || !before.clocks.window) return null
  const completed = list.some((clock) => {
    if (!isClockComplete(clock) || (window.clockId ?? clock.id) !== clock.id) return false
    const old = before.clocks.list.find((c) => c.id === clock.id)
    return old !== undefined && !isClockComplete(old)
  })
  return completed ? FILL_SECONDS : null
}

/** The sound of a clock that completes, when the players see it. Only the player screen plays it. */
export function useClockSound(show: ShowState | null) {
  const last = useRef<ShowState | null>(null)
  useEffect(() => {
    const delay = completionDelay(last.current, show)
    last.current = show
    if (delay === null) return
    // Not stopped by the next update, which may come before the slice is full.
    setTimeout(() => {
      const sound = useLibraryFeed.getState().sounds.system.clock
      if (sound) displayAudio()?.playSfx(sound)
    }, delay * 1000)
  }, [show])
}
