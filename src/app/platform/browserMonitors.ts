import { STORAGE_KEYS } from '@/shared/lib/storageKeys'

import type { LeafScreenBridge } from './desktop'

/** What the monitor picker needs, from the desktop app or from the browser. */
export type MonitorSource = Pick<
  LeafScreenBridge,
  'listDisplays' | 'getDisplayPreference' | 'setDisplayPreference'
>

/** The part of the Window Management API in use (Chromium only, missing from TypeScript's DOM). */
export type BrowserScreen = {
  label: string
  isPrimary: boolean
  left: number
  top: number
  width: number
  height: number
  availLeft: number
  availTop: number
  availWidth: number
  availHeight: number
}
export type BrowserScreens = { screens: BrowserScreen[]; currentScreen: BrowserScreen }

declare global {
  interface Window {
    getScreenDetails?: () => Promise<BrowserScreens>
  }
  interface Screen {
    isExtended?: boolean
  }
}

export type MonitorAccess = 'granted' | 'prompt' | 'denied' | 'unsupported'

/** Whether the browser lets the app see the monitors. It never asks the GM. */
export async function monitorAccess(): Promise<MonitorAccess> {
  if (!window.getScreenDetails) return 'unsupported'
  try {
    const name = 'window-management' as PermissionName
    return (await navigator.permissions.query({ name })).state
  } catch {
    return 'unsupported'
  }
}

/** The monitors; the browser asks the GM the first time. Null when it can't or may not tell. */
export async function readScreens(): Promise<BrowserScreens | null> {
  try {
    return (await window.getScreenDetails?.()) ?? null
  } catch {
    return null
  }
}

/** Browsers give monitors no lasting id: name, size and position tell them apart. */
const keyOf = (s: BrowserScreen) => `${s.label}|${s.width}x${s.height}|${s.left},${s.top}`

/**
 * Where the player screen goes: the monitor the GM chose, if it is still there; otherwise the
 * first one the Master is not on. Null with a single monitor.
 */
export function choosePlayerScreen(
  { screens, currentScreen }: BrowserScreens,
  preferredKey: string | null,
): BrowserScreen | null {
  return (
    screens.find((s) => keyOf(s) === preferredKey) ??
    screens.find((s) => keyOf(s) !== keyOf(currentScreen)) ??
    null
  )
}

const preferredKey = () => localStorage.getItem(STORAGE_KEYS.playerMonitor)

/** The monitor for the player screen, asking for the permission if there is a second one. */
export async function playerScreenTarget(): Promise<BrowserScreen | null> {
  if (!window.screen.isExtended) return null
  const details = await readScreens()
  return details && choosePlayerScreen(details, preferredKey())
}

/** The browser's monitors for the picker: a monitor's id is its place in the list. */
export const browserMonitors: MonitorSource = {
  async listDisplays() {
    const details = await readScreens()
    return (details?.screens ?? []).map((s, index) => ({
      id: index,
      label: s.label || `Monitor ${index + 1}`,
      width: s.width,
      height: s.height,
      primary: s.isPrimary,
    }))
  },
  async getDisplayPreference() {
    const details = await readScreens()
    const index = details?.screens.findIndex((s) => keyOf(s) === preferredKey()) ?? -1
    return index < 0 ? null : index
  },
  async setDisplayPreference(id) {
    const chosen = id === null ? undefined : (await readScreens())?.screens[id]
    if (chosen) localStorage.setItem(STORAGE_KEYS.playerMonitor, keyOf(chosen))
    else localStorage.removeItem(STORAGE_KEYS.playerMonitor)
  },
}
