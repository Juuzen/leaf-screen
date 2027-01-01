import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  browserMonitors,
  choosePlayerScreen,
  type BrowserScreen,
  type BrowserScreens,
} from './browserMonitors'
import { openPlayerScreen } from './displayWindow'

const screenAt = (label: string, left: number, isPrimary = false): BrowserScreen => ({
  label,
  isPrimary,
  left,
  top: 0,
  width: 1920,
  height: 1080,
  availLeft: left,
  availTop: 0,
  availWidth: 1920,
  availHeight: 1040,
})
const laptop = screenAt('Laptop', 0, true)
const tv = screenAt('TV', 1920)
const side = screenAt('Side', 3840)

function installScreens(details: BrowserScreens | null, isExtended = true) {
  window.getScreenDetails = vi.fn<() => Promise<BrowserScreens>>(async () => {
    if (!details) throw new DOMException('denied', 'NotAllowedError')
    return details
  })
  Object.defineProperty(window.screen, 'isExtended', { value: isExtended, configurable: true })
}

beforeEach(() => localStorage.clear())
afterEach(() => {
  delete window.getScreenDetails
  Reflect.deleteProperty(window.screen, 'isExtended')
  vi.restoreAllMocks()
})

describe('the monitor of the player screen, in the browser', () => {
  it('is the first one the Master is not on, unless the GM chose another', async () => {
    const details = { screens: [laptop, tv, side], currentScreen: tv }
    expect(choosePlayerScreen(details, null)).toBe(laptop)
    expect(choosePlayerScreen(details, 'a monitor left at home')).toBe(laptop)
    expect(choosePlayerScreen({ screens: [laptop], currentScreen: laptop }, null)).toBeNull()
  })

  it('remembers the choice, and forgets it when back to automatic', async () => {
    installScreens({ screens: [laptop, tv, side], currentScreen: laptop })
    await browserMonitors.setDisplayPreference(2)
    expect(await browserMonitors.getDisplayPreference()).toBe(2)
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    await openPlayerScreen()
    expect(open.mock.calls[0]?.[2]).toBe('popup,left=3840,top=0,width=1920,height=1040')

    await browserMonitors.setDisplayPreference(null)
    expect(await browserMonitors.getDisplayPreference()).toBeNull()
  })

  it.each([
    ['the permission is denied', null, true],
    ['there is a single monitor', { screens: [laptop], currentScreen: laptop }, false],
  ])('falls back to a small window when %s', async (_, details, isExtended) => {
    installScreens(details, isExtended)
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    await openPlayerScreen()
    expect(open.mock.calls[0]?.[2]).toBe('popup,width=1280,height=720')
  })
})
