import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { useDismiss } from './useDismiss'
import { useFloating } from './useFloating'

type Props = {
  /** What the trigger shows (icon and/or text). */
  trigger: ReactNode
  /** Accessible name of the trigger and of the panel. */
  label: string
  /** Tooltip of the trigger. */
  title?: string
  /** Trigger look; defaults to the secondary button. */
  triggerClassName?: string
  disabled?: boolean
  /** Which trigger edge the panel lines up with. */
  align?: 'start' | 'end'
  panelClassName?: string
  /** Content, or a function of `close` for panels that close themselves (e.g. after a pick). */
  children: ReactNode | ((close: () => void) => ReactNode)
}

const TRIGGER =
  'control relief inline-flex h-10 shrink-0 items-center justify-center gap-1.5 bg-raised px-4 text-sm font-medium text-ink ring-1 ring-stroke hover:bg-hover focus-visible:outline-muted aria-expanded:bg-hover'

/**
 * A panel of controls anchored to a button (non-modal dialog). Opening moves focus inside;
 * Escape or a click outside closes it and Escape gives focus back to the trigger.
 */
export function Popover({
  trigger,
  label,
  title,
  triggerClassName = TRIGGER,
  disabled,
  align = 'end',
  panelClassName = 'w-80',
  children,
}: Props) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  const style = useFloating(open, button, panel, align)
  useDismiss(open, container, close, button)

  useEffect(() => {
    if (!open) return
    const first = panel.current?.querySelector<HTMLElement>(
      'button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )
    ;(first ?? panel.current)?.focus()
  }, [open])

  return (
    <div ref={container} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={title ?? label}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-panel` : undefined}
        onClick={() => setOpen((o) => !o)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={panel}
          id={`${id}-panel`}
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          style={style}
          className={`floating z-50 overflow-y-auto p-4 focus:outline-none ${panelClassName}`}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  )
}
