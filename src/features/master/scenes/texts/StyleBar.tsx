import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { MAX_TEXT_SIZE, MIN_TEXT_SIZE, type TextStyle } from '@/domain'
import { NumberField } from '@/shared/ui/fields'

import { FontSelect } from '../../fonts/FontSelect'
import { sectionPath } from '../../shell/sections'
import { AlignButtons } from './AlignButtons'
import { ResetButton } from './ResetButton'

/** What can be set of a text's look; a control shows for each part that is there. */
export type Look = Pick<TextStyle, 'fontId' | 'sizePx' | 'color'> & Partial<TextStyle>

type Props = {
  value: Look
  onChange: (changes: Partial<TextStyle>) => void
  alignInfo?: string
  /** Back to the look of the settings; null when already so. Left out where there is none. */
  onReset?: (() => void) | null
}

/** The look of a text on one row, as in a word processor; it wraps where room is short. */
export function StyleBar({ value, onChange, alignInfo, onReset }: Props) {
  const { t } = useTranslation()
  const colorId = useId()
  return (
    <div
      role="group"
      aria-label={t('texts.style.title')}
      className="flex flex-wrap items-end gap-x-3 gap-y-3"
    >
      <FontSelect
        label={t('texts.style.font')}
        value={value.fontId}
        onChange={(fontId) => onChange({ fontId })}
        className="min-w-40 flex-1"
        action={
          <Link
            to={sectionPath('fonts')}
            className="text-xs text-indigo-300 underline-offset-2 hover:underline"
          >
            {t('texts.editor.manageFonts')}
          </Link>
        }
      />
      <SizeField value={value.sizePx} onChange={(sizePx) => onChange({ sizePx })} />
      <div className="flex flex-col gap-1">
        <label
          htmlFor={colorId}
          className="text-xs font-medium tracking-wide text-slate-400 uppercase"
        >
          {t('texts.style.color')}
        </label>
        <input
          id={colorId}
          type="color"
          value={value.color}
          title={value.color}
          onChange={(e) => onChange({ color: e.target.value })}
          className="h-10 w-14 cursor-pointer rounded-md border border-slate-600 bg-slate-950 p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
        />
      </div>
      {value.align && (
        <AlignButtons
          info={alignInfo}
          value={value.align}
          onChange={(align) => onChange({ align })}
        />
      )}
      {(value.outline !== undefined || value.shadow !== undefined) && (
        <div className="flex gap-1">
          {(['outline', 'shadow'] as const).map(
            (part) =>
              value[part] !== undefined && (
                <PressButton
                  key={part}
                  on={value[part]}
                  onClick={() => onChange({ [part]: !value[part] })}
                >
                  {t(`texts.style.${part}`)}
                </PressButton>
              ),
          )}
        </div>
      )}
      {onReset !== undefined && <ResetButton label={t('texts.style.reset')} onReset={onReset} />}
    </div>
  )
}

function PressButton({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`h-10 rounded-md px-3 text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
        on
          ? 'bg-indigo-500/20 text-white ring-indigo-400'
          : 'bg-slate-950 text-slate-300 ring-slate-700 hover:bg-slate-800'
      }`}
    >
      {children}
    </button>
  )
}

/** The size, typed: it applies while it is a size a text can have. */
function SizeField({ value, onChange }: { value: number; onChange: (sizePx: number) => void }) {
  const { t } = useTranslation()
  /** What is being typed; null when not editing. */
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <NumberField
      label={t('texts.style.size')}
      className="w-28"
      value={draft ?? String(value)}
      min={MIN_TEXT_SIZE}
      max={MAX_TEXT_SIZE}
      onValueChange={(typed) => {
        setDraft(typed)
        const px = Number(typed)
        if (Number.isInteger(px) && px >= MIN_TEXT_SIZE && px <= MAX_TEXT_SIZE) onChange(px)
      }}
      onBlur={() => {
        const px = Math.round(Number(draft))
        if (draft) onChange(Math.min(Math.max(px, MIN_TEXT_SIZE), MAX_TEXT_SIZE))
        setDraft(null)
      }}
    />
  )
}
