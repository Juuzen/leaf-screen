import { useTranslation } from 'react-i18next'

import { FINISHES, MODES, PALETTES, paletteWith, STYLES, type Theme } from '@/shared/theme/theme'
import { setStyle, setTheme, useTheme } from '@/shared/theme/themeStore'

import { LibraryBlock } from '../assets/LibraryPage'
import { ClockShapePicker } from '../clocks/ClockShapePicker'
import { Choices } from './Choices'

const SAMPLES = 'grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3'

/** A game window on the console, as a style and a palette draw it. */
function Sample({ style, finish, palette }: Pick<Theme, 'style' | 'finish' | 'palette'>) {
  return (
    <span
      aria-hidden="true"
      data-style={style}
      data-finish={finish}
      data-palette={palette}
      className="flex flex-col gap-2.5 rounded-md bg-canvas p-3 ring-1 ring-line"
    >
      <span className="jrpg-window flex h-20! flex-col items-center justify-center gap-2 p-0! [--ornament-zoom:var(--ornament-tight)]">
        <span className="font-display text-xl leading-none font-bold">Aa</span>
        <span className="gauge gauge-fill h-1.5 w-12 rounded-full bg-linear-to-r from-hp to-hp-glint" />
      </span>
      <span className="flex gap-1.5">
        <span className="control relief h-5 flex-1 bg-command" />
        <span className="control relief h-5 flex-1 bg-raised ring-1 ring-stroke" />
      </span>
    </span>
  )
}

/** How the app looks, on both screens. Every choice applies at once. */
export function AppearanceBlock() {
  const { t } = useTranslation()
  const theme = useTheme()
  const { style, finish, palette, mode } = theme
  return (
    <LibraryBlock title={t('appearance.title')} hint={t('appearance.hint')}>
      <Choices
        name="style"
        legend={t('appearance.style')}
        options={STYLES}
        value={style}
        onChange={setStyle}
        className={SAMPLES}
      >
        {(option) => (
          <>
            <Sample style={option} finish={finish} palette={paletteWith(theme, option)} />
            {t(`appearance.styles.${option}`)}
          </>
        )}
      </Choices>
      <Choices
        name="finish"
        legend={t('appearance.finish')}
        options={FINISHES}
        value={finish}
        onChange={(option) => setTheme({ finish: option })}
        className={SAMPLES}
      >
        {(option) => (
          <>
            <Sample style={style} finish={option} palette={palette} />
            {t(`appearance.finishes.${option}`)}
          </>
        )}
      </Choices>
      <Choices
        name="palette"
        legend={t('appearance.palette')}
        options={PALETTES}
        value={palette}
        onChange={(next) => setTheme({ palette: next })}
        className={SAMPLES}
      >
        {(option) => (
          <>
            <Sample style={style} finish={finish} palette={option} />
            {t(`appearance.palettes.${option}`)}
          </>
        )}
      </Choices>
      <ClockShapePicker />
      <Choices
        name="mode"
        legend={t('appearance.mode')}
        options={MODES}
        value={mode}
        onChange={(next) => setTheme({ mode: next })}
        className="flex flex-wrap gap-3"
      >
        {(option) => <span className="px-2">{t(`appearance.modes.${option}`)}</span>}
      </Choices>
      <p className="max-w-prose text-sm text-muted">{t('appearance.modeHint')}</p>
    </LibraryBlock>
  )
}
