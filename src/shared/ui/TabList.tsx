import { useRef, type KeyboardEvent } from 'react'

import { arrowTab, panelId, tabId } from './tabIds'

type Props<K extends string> = {
  /** Prefix of the ids that tie each tab to its panel (`tabId`, `panelId`). */
  id: string
  label: string
  tabs: readonly { key: K; label: string }[]
  value: K
  onChange: (key: K) => void
}

/** A strip of tabs; it wraps when they do not fit. */
export function TabList<K extends string>({ id, label, tabs, value, onChange }: Props<K>) {
  const buttons = useRef<Partial<Record<K, HTMLButtonElement | null>>>({})

  // Arrow keys move between tabs (WAI-ARIA tabs pattern, automatic activation).
  const onKeyDown = (e: KeyboardEvent) => {
    const next = arrowTab(
      tabs.map((tab) => tab.key),
      value,
      e.key,
    )
    if (!next) return
    e.preventDefault()
    onChange(next)
    buttons.current[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="flex flex-wrap gap-x-1 shadow-[inset_0_-1px_0_var(--color-slate-800)]"
    >
      {tabs.map((tab) => (
        <button
          key={tab.key}
          ref={(el) => {
            buttons.current[tab.key] = el
          }}
          type="button"
          role="tab"
          id={tabId(id, tab.key)}
          aria-selected={value === tab.key}
          aria-controls={panelId(id, tab.key)}
          tabIndex={value === tab.key ? 0 : -1}
          onClick={() => onChange(tab.key)}
          className={`shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-400 ${
            value === tab.key
              ? 'border-indigo-400 text-white'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
