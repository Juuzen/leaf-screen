import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { TEXT_ALIGNS, type TextStyle } from '@/domain'
import { InfoTip } from '@/shared/ui/InfoTip'

type Align = TextStyle['align']
const ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight } as const

/** How the lines of a text line up with one another. */
export function AlignButtons({
  info,
  value,
  onChange,
}: {
  /** Explains the choice, from an icon beside the label. */
  info?: string
  value: Align
  onChange: (align: Align) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-1.5">
        <span id={id} className="text-xs font-medium tracking-wide text-slate-400 uppercase">
          {t('texts.style.align')}
        </span>
        {info && <InfoTip label={t('app.info', { label: t('texts.style.align') })} text={info} />}
      </div>
      <div role="group" aria-labelledby={id} className="flex gap-1">
        {TEXT_ALIGNS.map((align) => {
          const Icon = ICONS[align]
          const on = value === align
          return (
            <button
              key={align}
              type="button"
              aria-pressed={on}
              aria-label={t(`texts.style.aligns.${align}`)}
              title={t(`texts.style.aligns.${align}`)}
              onClick={() => onChange(align)}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-md ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
                on
                  ? 'bg-indigo-500/20 text-white ring-indigo-400'
                  : 'bg-slate-950 text-slate-300 ring-slate-700 hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
