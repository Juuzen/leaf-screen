import { useId, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { InfoTip } from '@/shared/ui/InfoTip'

import { SELECT } from '../../action/pickers'
import { PlaceGrid } from './PlaceGrid'
import { StyleBar } from './StyleBar'
import { AUTO_HIDE_CHOICES } from './textPlacement'

const LABEL = 'text-xs font-medium tracking-wide text-slate-400 uppercase'
const NEVER = ''

type Props = {
  style: ComponentProps<typeof StyleBar>
  place: ComponentProps<typeof PlaceGrid>
  /** On entering the scene, or when the GM shows it. */
  withScene: boolean
  onWithScene: (withScene: boolean) => void
  withSceneInfo: string
  /** Seconds before it goes away by itself, null = never; left out when it cannot. */
  hideAfter?: number | null
  onHideAfter: (seconds: number | null) => void
  /** More about its timing, beside when it goes away. */
  children?: ReactNode
}

/**
 * Everything about a text on the stage but its words, the same for the title block and for the
 * free texts: how it looks, where it is, when it shows. It adapts to the room it is given.
 */
export function TextControls({
  style,
  place,
  withScene,
  onWithScene,
  withSceneInfo,
  hideAfter,
  onHideAfter,
  children,
}: Props) {
  const { t } = useTranslation()
  const ids = { appears: useId(), hide: useId() }
  return (
    <div className="@container flex flex-col gap-5">
      <StyleBar {...style} />
      <div className="grid grid-cols-1 gap-x-8 gap-y-5 border-t border-slate-800 pt-5 @lg:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex flex-col gap-2">
          <PlaceGrid {...place} />
          <p className="max-w-60 text-xs text-slate-400">
            {place.value.position ? t('heading.free') : t('heading.freeHint')}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <span id={ids.appears} className={LABEL}>
                {t('texts.timing.appears')}
              </span>
              <InfoTip
                label={t('app.info', { label: t('texts.timing.appears') })}
                text={withSceneInfo}
              />
            </div>
            <div
              role="group"
              aria-labelledby={ids.appears}
              className="grid grid-cols-2 gap-1 rounded-md bg-slate-950 p-1 ring-1 ring-slate-700"
            >
              {[true, false].map((choice) => (
                <button
                  key={String(choice)}
                  type="button"
                  aria-pressed={withScene === choice}
                  onClick={() => onWithScene(choice)}
                  className={`min-h-9 rounded px-2 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-indigo-400 ${
                    withScene === choice
                      ? 'bg-indigo-500/20 text-white ring-1 ring-indigo-400'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {t(choice ? 'texts.timing.withScene' : 'texts.timing.byHand')}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-4 *:min-w-0 *:flex-[1_1_9.5rem]">
            {hideAfter !== undefined && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <label htmlFor={ids.hide} className={LABEL}>
                    {t('texts.timing.hides')}
                  </label>
                  <InfoTip
                    label={t('app.info', { label: t('texts.timing.hides') })}
                    text={t('texts.timing.hidesInfo')}
                  />
                </div>
                <select
                  id={ids.hide}
                  className={SELECT}
                  value={hideAfter === null ? NEVER : String(hideAfter)}
                  onChange={(e) =>
                    onHideAfter(e.target.value === NEVER ? null : Number(e.target.value))
                  }
                >
                  <option value={NEVER}>{t('texts.timing.never')}</option>
                  {[...new Set([...AUTO_HIDE_CHOICES, hideAfter ?? AUTO_HIDE_CHOICES[0]])]
                    .sort((a, b) => a - b)
                    .map((s) => (
                      <option key={s} value={String(s)}>
                        {t('texts.timing.after', { seconds: s })}
                      </option>
                    ))}
                </select>
              </div>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
