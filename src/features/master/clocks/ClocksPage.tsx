import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover } from '@/shared/ui/Popover'

import { ClockManager } from './ClockManager'
import { ClockShapePicker } from './ClockShapePicker'

/** Every clock, of the campaign and of any scene, and how they are drawn. */
export function ClocksPage() {
  const { t } = useTranslation()
  return (
    <section
      aria-labelledby="clocks-title"
      className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-12"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2
            id="clocks-title"
            className="font-heading text-3xl font-bold tracking-wide text-ink-strong"
          >
            {t('master.nav.clocks')}
          </h2>
          <p className="max-w-prose text-sm text-muted">{t('clocks.intro')}</p>
        </div>
        <Popover
          label={t('appearance.clockShape')}
          panelClassName="w-[min(32rem,calc(100vw-2rem))]"
          trigger={
            <>
              {t('appearance.clockShape')}
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <ClockShapePicker />
            <p className="text-sm text-muted">{t('appearance.clocksHint')}</p>
          </div>
        </Popover>
      </header>
      <ClockManager scope="all" />
    </section>
  )
}
