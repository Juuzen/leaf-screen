import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react'

const GAP = 8
const MARGIN = 8

/**
 * Where the panel goes: under the trigger, or above it when there is more room there, kept
 * inside the window. Fixed, so a scrolling column around the trigger never cuts it.
 */
function placePanel(trigger: DOMRect, panel: HTMLElement, align: 'start' | 'end'): CSSProperties {
  const width = panel.offsetWidth
  // Without the scrollbar of the page, which would cover the edge of the panel.
  const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight }
  const wanted = align === 'end' ? trigger.right - width : trigger.left
  const left = Math.max(MARGIN, Math.min(wanted, viewport.width - width - MARGIN))
  const height = Math.min(panel.scrollHeight, viewport.height - 2 * MARGIN)
  const below = viewport.height - trigger.bottom - GAP - MARGIN
  const above = trigger.top - GAP - MARGIN
  const wantedTop =
    height <= below || below >= above ? trigger.bottom + GAP : trigger.top - GAP - height
  const top = Math.max(MARGIN, Math.min(wantedTop, viewport.height - height - MARGIN))
  return { left, top, maxHeight: viewport.height - 2 * MARGIN }
}

/**
 * The style of a floating panel, kept next to its trigger while open. Transparent, not hidden,
 * until placed: a hidden element cannot take the focus.
 */
export function useFloating(
  open: boolean,
  button: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLElement | null>,
  align: 'start' | 'end' = 'end',
): CSSProperties {
  const [place, setPlace] = useState<CSSProperties | null>(null)

  useLayoutEffect(() => {
    if (!open) return
    const update = () => {
      if (button.current && panel.current) {
        setPlace(placePanel(button.current.getBoundingClientRect(), panel.current, align))
      }
    }
    update()
    // The panel may grow while open (a list getting longer): it must stay on the screen.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    for (const child of panel.current?.children ?? []) observer?.observe(child)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, align, button, panel])

  return { position: 'fixed', ...(place ?? { opacity: 0 }) }
}
