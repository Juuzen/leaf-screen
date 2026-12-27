import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { TEXT_ANCHORS, type HeadingPlace } from '@/domain'

import { ResetButton } from './ResetButton'

type Props = {
  value: HeadingPlace
  onChange: (place: HeadingPlace) => void
  /** Back to the place of the settings; null when already so. Left out where there is none. */
  onReset?: (() => void) | null
}

/** The nine ready-made spots, laid out as on the screen. None is on when placed freely. */
export function PlaceGrid({ value, onChange, onReset }: Props) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className="flex w-48 flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span id={id} className="text-xs font-medium tracking-wide text-muted uppercase">
          {t('heading.place')}
        </span>
        {onReset !== undefined && (
          <ResetButton
            label={t('heading.defaultPlace')}
            onReset={onReset}
            className="-my-2 h-8! w-8"
          />
        )}
      </div>
      <div
        role="group"
        aria-labelledby={id}
        className="grid aspect-video grid-cols-3 gap-1 rounded-md bg-field p-1.5 ring-1 ring-edge"
      >
        {TEXT_ANCHORS.map((anchor) => {
          const on = value.position === null && value.anchor === anchor
          return (
            <button
              key={anchor}
              type="button"
              aria-pressed={on}
              aria-label={t(`heading.anchors.${anchor}`)}
              title={t(`heading.anchors.${anchor}`)}
              onClick={() => onChange({ anchor, position: null })}
              className={`flex items-center justify-center rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-focus ${
                on ? 'bg-accent/20 ring-1 ring-focus' : 'bg-raised hover:bg-hover'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-0.5 w-4 rounded-full ${on ? 'bg-ink-strong' : 'bg-faint'}`}
              />
            </button>
          )
        })}
      </div>
    </div>
  )
}
