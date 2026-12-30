import { ChartPie } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Popover } from '@/shared/ui/Popover'

import { ClockManager } from './ClockManager'

type Props = { align?: 'start' | 'end'; triggerClassName?: string }

/** The clocks, at hand in the Regia and in the Battle page. */
export function ClocksPopover({ align, triggerClassName }: Props) {
  const { t } = useTranslation()
  return (
    <Popover
      label={t('clocks.title')}
      align={align}
      triggerClassName={triggerClassName}
      panelClassName="w-[min(30rem,calc(100vw-2rem))]"
      trigger={
        <>
          <ChartPie className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('clocks.title')}</span>
        </>
      }
    >
      <ClockManager scope="onAir" />
    </Popover>
  )
}
