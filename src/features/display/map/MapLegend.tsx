import { useTranslation } from 'react-i18next'

import { BLOCKED_CELL, MAP_LEVELS, type MapSnapshot } from '@/domain'

import { MapSwatch } from './MapSwatch'

const ROW = 'flex items-center gap-4 text-[26px] leading-none'

/** What the colours of the map mean, and the die of each. */
export function MapLegend({ levels }: { levels: NonNullable<MapSnapshot['levels']> }) {
  const { t } = useTranslation()
  const { cells, tints, tintLowest } = levels
  const blocked = Object.values(cells).includes(BLOCKED_CELL)
  return (
    <section
      aria-label={t('maps.legend')}
      className="jrpg-window absolute! bottom-10 left-10 flex h-auto! flex-col gap-4"
    >
      <h2 className="border-b border-white/25 pb-2 font-display text-[30px] leading-tight font-bold tracking-wide">
        {t('maps.legend')}
      </h2>
      <ul className="flex flex-col gap-3">
        {MAP_LEVELS.map(({ id, die }, value) => (
          <li key={id} className={ROW}>
            <MapSwatch value={value} tints={tints} tintLowest={tintLowest} className="h-8 w-8" />
            <span className="flex-1 font-semibold whitespace-nowrap">{t(`maps.levels.${id}`)}</span>
            <span className="pl-3 font-bold tabular-nums">{die}</span>
          </li>
        ))}
        {blocked && (
          <li className={ROW}>
            <MapSwatch
              value={BLOCKED_CELL}
              tints={tints}
              tintLowest={tintLowest}
              className="h-8 w-8"
            />
            <span className="font-semibold whitespace-nowrap">{t('maps.levels.blocked')}</span>
          </li>
        )}
      </ul>
    </section>
  )
}
