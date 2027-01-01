import { DISPLAY_WINDOW_NAME } from '@/shared/lib/storageKeys'

import { playerScreenTarget } from './browserMonitors'
import { desktopBridge } from './desktop'

export { DISPLAY_WINDOW_NAME }

/**
 * Opens the player screen, or brings it to front if it is already open. The desktop app puts it
 * full screen on the chosen monitor; the browser opens a pop-up that fills that monitor, or a small
 * one the GM moves by hand when it can't tell the monitors apart.
 * Resolves to false when the browser blocked the pop-up.
 */
export async function openPlayerScreen(): Promise<boolean> {
  const desktop = desktopBridge()
  if (desktop) {
    await desktop.openDisplay()
    return true
  }
  const url = new URL(window.location.href)
  url.hash = '#/display'
  const target = await playerScreenTarget()
  const place = target
    ? `left=${target.availLeft},top=${target.availTop},width=${target.availWidth},height=${target.availHeight}`
    : 'width=1280,height=720'
  const win = window.open(url.toString(), DISPLAY_WINDOW_NAME, `popup,${place}`)
  win?.focus()
  return win !== null
}
