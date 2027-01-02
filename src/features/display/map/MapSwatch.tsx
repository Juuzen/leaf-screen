import { BLOCKED_CELL, type MapCellValue, type MapSnapshot } from '@/domain'

import { CrossShape } from './MapCross'

type Props = {
  value: MapCellValue
  tints: NonNullable<MapSnapshot['levels']>['tints']
  tintLowest: boolean
  className: string
}

/** How a cell of the map looks, beside its name: its colour, an empty box, or the cross. */
export function MapSwatch({ value, tints, tintLowest, className }: Props) {
  if (value === BLOCKED_CELL) {
    return (
      <svg viewBox="-1.1 -1.1 2.2 2.2" className={`shrink-0 ${className}`} aria-hidden="true">
        <g fill="currentColor">
          <CrossShape />
        </g>
      </svg>
    )
  }
  const clear = value === 0 && !tintLowest
  return (
    <span
      aria-hidden="true"
      className={`shrink-0 rounded-sm ring-1 ${clear ? 'ring-current' : 'ring-white/40'} ${className}`}
      style={{ background: clear ? undefined : tints[value]!.color }}
    />
  )
}
