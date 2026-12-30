import { useTranslation } from 'react-i18next'

import { ClockPies } from '@/features/display'
import { CLOCK_SHAPES } from '@/shared/theme/theme'
import { setTheme, useTheme } from '@/shared/theme/themeStore'

import { Choices } from '../settings/Choices'

/** How the clocks are drawn, for the GM and the players: one choice, wherever it is made. */
export function ClockShapePicker() {
  const { t } = useTranslation()
  const shape = useTheme((theme) => theme.clocks)
  return (
    <Choices
      name="clocks"
      legend={t('appearance.clockShape')}
      options={CLOCK_SHAPES}
      value={shape}
      onChange={(clocks) => setTheme({ clocks })}
      className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3"
    >
      {(option) => (
        <>
          <span
            aria-hidden="true"
            className="jrpg-window flex h-28! items-center justify-center p-0! [--ornament-zoom:var(--ornament-tight)]"
          >
            <ClockPies total={6} done={4} size={78} look={{ shape: option }} />
          </span>
          {t(`appearance.clockShapes.${option}`)}
        </>
      )}
    </Choices>
  )
}
