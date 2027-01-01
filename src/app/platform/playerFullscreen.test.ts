import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { usePlayerFullscreen } from './playerFullscreen'

const report = (source: Window, fullscreen: unknown, origin = window.location.origin) =>
  act(() => {
    const event = new MessageEvent('message', {
      data: { type: 'leaf-screen:player-window', fullscreen },
      origin,
    })
    Object.defineProperty(event, 'source', { value: source })
    window.dispatchEvent(event)
  })

beforeEach(() => {
  window.getScreenDetails = vi.fn<NonNullable<Window['getScreenDetails']>>()
})
afterEach(() => {
  delete window.getScreenDetails
})

describe('full screen from the Master', () => {
  it('hands the click over to the player window, until it is full screen', () => {
    const postMessage = vi.fn<Window['postMessage']>()
    const player = { postMessage } as unknown as Window
    const { result } = renderHook(() => usePlayerFullscreen())
    expect(result.current).toBeNull()

    report(player, false)
    result.current?.()
    expect(postMessage).toHaveBeenCalledWith(expect.any(String), {
      targetOrigin: window.location.origin,
      delegate: 'fullscreen',
    })

    report(player, true)
    expect(result.current).toBeNull()
  })

  it('ignores other origins and malformed messages', () => {
    const player = { postMessage: vi.fn<Window['postMessage']>() } as unknown as Window
    const { result } = renderHook(() => usePlayerFullscreen())
    report(player, false, 'https://example.com')
    report(player, 'no')
    expect(result.current).toBeNull()
  })
})
