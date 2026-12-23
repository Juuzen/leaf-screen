import { MoreHorizontal } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react'

import { useDismiss } from './useDismiss'
import { useFloating } from './useFloating'

export type MenuItem = {
  label: string
  disabled?: boolean
  danger?: boolean
} & (
  | { onSelect: () => void }
  /** Choosing it shows these in place of the menu: where to, or a confirmation. */
  | { items: MenuItem[] }
)

type Props = {
  /** Accessible name of the trigger, e.g. "Altre azioni". */
  label: string
  items: MenuItem[]
  /** Lets the owner focus the trigger later (e.g. after an inline editor closes). */
  triggerRef?: RefObject<HTMLButtonElement | null>
  /** Trigger look; defaults to a plain icon button. */
  triggerClassName?: string
}

const TRIGGER =
  'inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400'

/**
 * "⋯" overflow menu (WAI-ARIA menu button): arrow keys move, Enter picks, Left goes back from
 * a submenu, Escape closes. Closing returns focus to the trigger.
 */
export function Menu({ label, items, triggerRef, triggerClassName = TRIGGER }: Props) {
  const id = useId()
  /** What is showing: nothing, the menu, or the submenu of the item at this index. */
  const [view, setView] = useState<'closed' | 'menu' | number>('closed')
  const open = view !== 'closed'
  const container = useRef<HTMLDivElement>(null)
  const ownTrigger = useRef<HTMLButtonElement | null>(null)
  const trigger = triggerRef ?? ownTrigger
  const panel = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const close = useCallback(() => setView('closed'), [])
  const style = useFloating(open, trigger, panel)
  useDismiss(open, container, close, trigger)

  const parent = typeof view === 'number' ? items[view] : undefined
  const submenu = parent && 'items' in parent ? parent : null
  const shown = submenu?.items ?? items
  const enabled = shown.flatMap((item, i) => (item.disabled ? [] : [i]))

  // Opening the menu or a submenu moves focus to its first available item.
  const focusFirst = useEffectEvent(() => itemRefs.current[enabled[0] ?? 0]?.focus())
  useEffect(() => {
    if (view !== 'closed') focusFirst()
  }, [view])

  const onMenuKey = (e: KeyboardEvent) => {
    const current = itemRefs.current.findIndex((el) => el === document.activeElement)
    const at = enabled.indexOf(current)
    const move = (to: number) => {
      e.preventDefault()
      itemRefs.current[enabled[(to + enabled.length) % enabled.length] ?? 0]?.focus()
    }
    if (e.key === 'ArrowDown') move(at + 1)
    else if (e.key === 'ArrowUp') move(at - 1)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(enabled.length - 1)
    else if (e.key === 'ArrowLeft' && submenu) {
      e.preventDefault()
      setView('menu')
    } else if (e.key === 'Tab') close()
  }

  return (
    <div ref={container} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => setView(open ? 'closed' : 'menu')}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setView('menu')
          }
        }}
        className={triggerClassName}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={panel}
          id={`${id}-menu`}
          role="menu"
          aria-label={submenu?.label ?? label}
          onKeyDown={onMenuKey}
          style={style}
          className="z-50 max-w-72 min-w-44 overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-1 shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
        >
          {/* One child, so the menu is placed again when a submenu changes its size. */}
          <div role="presentation" className="flex flex-col">
            {submenu && (
              <span aria-hidden="true" className="px-3 pt-1.5 pb-1 text-xs text-slate-400">
                {submenu.label}
              </span>
            )}
            {shown.map((item, i) => (
              <button
                key={i}
                ref={(el) => {
                  itemRefs.current[i] = el
                }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={item.disabled}
                aria-haspopup={'items' in item ? 'menu' : undefined}
                onClick={() => {
                  if ('items' in item) {
                    setView(i)
                    return
                  }
                  close()
                  trigger.current?.focus()
                  item.onSelect()
                }}
                className={`rounded-md px-3 py-2 text-left text-sm break-words transition-colors focus:outline-none focus-visible:bg-slate-800 disabled:opacity-40 ${
                  item.danger
                    ? 'text-rose-300 hover:bg-rose-950/70 focus-visible:bg-rose-950/70'
                    : 'text-slate-100 hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
