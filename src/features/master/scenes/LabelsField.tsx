import { X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEncounters } from '@/app/library/hooks'
import { addLabel, labelsInUse, MAX_LABELS } from '@/domain'

/** The labels of an encounter: Enter, a comma or leaving the field adds what was typed. */
export function LabelsField({
  value,
  onChange,
}: {
  value: string[]
  onChange: (labels: string[]) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const known = labelsInUse(useEncounters() ?? [])
  const full = value.length >= MAX_LABELS

  const add = () => {
    const labels = typed.split(',').reduce((all, one) => addLabel(all, one, known), value)
    if (labels.length > value.length) onChange(labels)
    setTyped('')
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium tracking-wide text-muted uppercase">
        {t('encounters.labels.title')}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {value.length > 0 && (
          <ul className="contents">
            {value.map((label) => (
              <li
                key={label}
                className="flex h-8 max-w-full items-center rounded-md bg-raised pl-3 text-sm text-ink-soft"
              >
                <span className="truncate">{label}</span>
                <button
                  type="button"
                  aria-label={t('encounters.labels.remove', { label })}
                  title={t('encounters.labels.remove', { label })}
                  onClick={() => {
                    onChange(value.filter((l) => l !== label))
                    input.current?.focus()
                  }}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:text-ink-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={input}
          id={id}
          type="text"
          list={`${id}-known`}
          autoComplete="off"
          readOnly={full}
          value={typed}
          placeholder={t(full ? 'encounters.labels.full' : 'encounters.labels.placeholder')}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ',') return
            e.preventDefault()
            add()
          }}
          onBlur={add}
          className="field h-8 w-56 max-w-full px-3 text-sm"
        />
        <datalist id={`${id}-known`}>
          {known
            .filter((label) => !value.includes(label))
            .map((label) => (
              <option key={label} value={label} />
            ))}
        </datalist>
      </div>
    </div>
  )
}
