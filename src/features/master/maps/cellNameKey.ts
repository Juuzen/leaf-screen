import { MAP_LEVELS, type MapCellValue } from '@/domain'

/** The name of a kind of cell, in the interface's texts. */
export const cellNameKey = (value: MapCellValue) =>
  `maps.levels.${MAP_LEVELS[value]?.id ?? 'blocked'}` as const
