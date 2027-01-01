import { useEffect, useState } from 'react'
import { z } from 'zod'

/**
 * Full screen for the player window, from the Master (browser only). A page may go full screen
 * only after a click of its own, so the Master hands its click over ("capability delegation").
 * That needs the window itself, not the BroadcastChannel: the player window reports to its
 * opener, again and again so that a reloaded Master finds it back.
 */
const reportSchema = z.object({
  type: z.literal('leaf-screen:player-window'),
  fullscreen: z.boolean(),
})
type Report = z.infer<typeof reportSchema>

const REQUEST = 'leaf-screen:enter-fullscreen'
const REPORT_INTERVAL_MS = 2_000

/** Full screen of the page, or of the browser window (F11). */
const isFullscreen = () =>
  Boolean(document.fullscreenElement) ||
  (window.matchMedia?.('(display-mode: fullscreen)').matches ?? false)

/** Player side: reports to the Master that opened this window, and obeys its request. */
export function usePlayerWindowLink() {
  useEffect(() => {
    const master = window.opener as Window | null
    if (!master) return
    const report = () => {
      const message: Report = {
        type: 'leaf-screen:player-window',
        fullscreen: isFullscreen(),
      }
      master.postMessage(message, window.location.origin)
    }
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data !== REQUEST) return
      document.documentElement.requestFullscreen().catch((error: unknown) => {
        console.warn('Could not enter full screen', error)
      })
    }
    report()
    const timer = setInterval(report, REPORT_INTERVAL_MS)
    window.addEventListener('message', onMessage)
    window.addEventListener('resize', report)
    document.addEventListener('fullscreenchange', report)
    return () => {
      clearInterval(timer)
      window.removeEventListener('message', onMessage)
      window.removeEventListener('resize', report)
      document.removeEventListener('fullscreenchange', report)
    }
  }, [])
}

/**
 * Master side: sends the player window full screen. Null when there is nothing to do: no window
 * opened from here, already full screen, or a browser that can't hand a click over.
 */
export function usePlayerFullscreen(): (() => void) | null {
  const [player, setPlayer] = useState<{ window: Window; fullscreen: boolean } | null>(null)

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || !event.source) return
      const report = reportSchema.safeParse(event.data)
      if (!report.success) return
      const source = event.source as Window
      const { fullscreen } = report.data
      setPlayer((old) =>
        old?.window === source && old.fullscreen === fullscreen
          ? old
          : { window: source, fullscreen },
      )
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // Chromium has both this API and the delegation; the other browsers have neither.
  if (!player || player.fullscreen || !window.getScreenDetails) return null
  const options: WindowPostMessageOptions & { delegate: string } = {
    targetOrigin: window.location.origin,
    delegate: 'fullscreen',
  }
  return () => player.window.postMessage(REQUEST, options)
}
