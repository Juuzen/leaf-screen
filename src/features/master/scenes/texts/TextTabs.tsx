import { EyeOff, Timer, X } from 'lucide-react'
import { useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'

import type { TextOverlay } from '@/domain'
import { arrowTab, panelId, tabId } from '@/shared/ui/tabIds'

type Props = {
  /** Prefix of the ids that tie each tab to its panel. */
  id: string
  texts: readonly TextOverlay[]
  selectedId: string
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

/** The scene's texts as tabs, in the order of the Regia's keys; each can be deleted from its own. */
export function TextTabs({ id, texts, selectedId, onSelect, onDelete }: Props) {
  const { t } = useTranslation()
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({})

  const remove = (textId: string) => {
    // The focus goes to a tab that stays, before its own disappears.
    const index = texts.findIndex((x) => x.id === textId)
    const next = textId === selectedId ? (texts[index + 1] ?? texts[index - 1])?.id : selectedId
    if (next) tabs.current[next]?.focus()
    onDelete(textId)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Delete') {
      remove(selectedId)
      return
    }
    const next = arrowTab(
      texts.map((x) => x.id),
      selectedId,
      e.key,
    )
    if (!next) return
    e.preventDefault()
    onSelect(next)
    tabs.current[next]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={t('texts.editor.list')}
      className="grid grid-cols-[repeat(auto-fill,minmax(min(9rem,100%),1fr))] gap-1 border-b border-slate-800 p-1.5"
    >
      {texts.map((text, i) => {
        const on = text.id === selectedId
        const words = text.text.trim() || t('texts.untitled')
        return (
          <div
            key={text.id}
            role="presentation"
            className={`flex min-w-0 items-center rounded-md ring-1 transition-colors ring-inset ${
              on
                ? 'bg-indigo-500/20 text-white ring-indigo-400'
                : 'text-slate-300 ring-transparent hover:bg-slate-800'
            }`}
          >
            <button
              ref={(el) => {
                tabs.current[text.id] = el
              }}
              type="button"
              role="tab"
              id={tabId(id, text.id)}
              aria-selected={on}
              aria-controls={panelId(id, text.id)}
              aria-keyshortcuts="Delete"
              tabIndex={on ? 0 : -1}
              title={words}
              onClick={() => onSelect(text.id)}
              onKeyDown={onKeyDown}
              className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md pl-2.5 text-sm focus-visible:outline-2 focus-visible:outline-indigo-400"
            >
              <span className="text-xs font-semibold text-slate-400 tabular-nums">{i + 1}</span>
              <span className="truncate">{words}</span>
              {!text.autoShow && (
                <EyeOff
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
                  aria-label={t('texts.editor.startsHidden')}
                />
              )}
              {text.autoHideSeconds !== null && (
                <Timer
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
                  aria-label={t('texts.live.autoHide', { seconds: text.autoHideSeconds })}
                />
              )}
            </button>
            <button
              type="button"
              aria-label={t('texts.editor.delete', { number: i + 1 })}
              title={t('texts.editor.delete', { number: i + 1 })}
              onClick={() => remove(text.id)}
              className="mx-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-700 hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-indigo-400"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
