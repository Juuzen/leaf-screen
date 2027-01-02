import { useTranslation } from 'react-i18next'

import { MAP_LEVELS, type MapCellValue, type WorldMap } from '@/domain'
import { MapSwatch } from '@/features/display'

import { cellNameKey } from './cellNameKey'

/** A kind of cell: how it looks, its name and its die. */
export function CellName({
  value,
  map,
}: {
  value: MapCellValue
  map: Pick<WorldMap, 'tints' | 'tintLowest'>
}) {
  const { t } = useTranslation()
  const die = MAP_LEVELS[value]?.die
  return (
    <span className="flex items-center gap-2 text-sm font-semibold text-ink tabular-nums">
      <MapSwatch value={value} {...map} className="h-4 w-4" />
      {t(cellNameKey(value))}
      {die && <span>{die}</span>}
    </span>
  )
}
