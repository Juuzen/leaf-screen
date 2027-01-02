import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import {
  BLOCKED_CELL,
  MAP_LEVELS,
  MIN_TINT_OPACITY,
  type MapCellValue,
  type MapTint,
  type WorldMap,
} from '@/domain'
import { MapSwatch } from '@/features/display'
import { Slider, Toggle } from '@/shared/ui/fields'

import { cellNameKey } from './cellNameKey'
import { CHOICE, CHOICE_OFF, CHOICE_ON, LABEL } from './styles'

type Look = Pick<WorldMap, 'tints' | 'tintLowest'>

/** How the cells of a kind look, on this map. */
function LookFields({
  value,
  look,
  onLook,
}: {
  value: MapCellValue
  look: Look
  onLook: (changes: Partial<Look>) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  if (value === BLOCKED_CELL) {
    return <p className="text-sm text-muted">{t('maps.editor.blockedHint')}</p>
  }
  const tint = look.tints[value]!
  const change = (changes: Partial<MapTint>) =>
    onLook({ tints: look.tints.map((x, i) => (i === value ? { ...x, ...changes } : x)) })
  return (
    <>
      {value === 0 && (
        <Toggle
          label={t('maps.editor.tintLowest')}
          description={t('maps.editor.tintLowestHint')}
          checked={look.tintLowest}
          onChange={(tintLowest) => onLook({ tintLowest })}
        />
      )}
      {(value > 0 || look.tintLowest) && (
        <div className="flex items-end gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor={id} className={LABEL}>
              {t('maps.editor.color')}
            </label>
            <input
              id={id}
              type="color"
              value={tint.color}
              title={tint.color}
              onChange={(e) => change({ color: e.target.value })}
              className="h-10 w-14 cursor-pointer rounded-md border border-stroke bg-field p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>
          <Slider
            label={t('maps.editor.opacity')}
            className="min-w-0 flex-1"
            min={MIN_TINT_OPACITY}
            max={100}
            step={5}
            value={tint.opacity}
            format={(v) => `${v}%`}
            onChange={(opacity) => change({ opacity })}
          />
        </div>
      )}
    </>
  )
}

/** What the next stroke leaves on the map, how many cells have it, and how it looks. */
export function LevelsTab({
  brush,
  onBrush,
  counts,
  look,
  onLook,
}: {
  brush: MapCellValue
  onBrush: (value: MapCellValue) => void
  /** How many cells of each kind there are. */
  counts: readonly number[]
  look: Look
  onLook: (changes: Partial<Look>) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-soft">{t('maps.editor.paintIntro')}</p>
      <div role="group" aria-label={t('maps.editor.brush')} className="flex flex-col gap-1.5">
        {counts.map((count, value) => (
          <button
            key={value}
            type="button"
            aria-pressed={brush === value}
            onClick={() => onBrush(value)}
            className={`${CHOICE} flex h-11 items-center gap-3 px-3 text-left text-sm ${brush === value ? CHOICE_ON : CHOICE_OFF}`}
          >
            <MapSwatch value={value} {...look} className="h-5 w-5" />
            <span className="font-semibold">{t(cellNameKey(value))}</span>
            <span className="font-semibold tabular-nums">{MAP_LEVELS[value]?.die}</span>
            <span className="ml-auto text-muted tabular-nums">{t('maps.cells', { count })}</span>
          </button>
        ))}
      </div>
      <section className="flex flex-col gap-3 border-t border-line pt-4">
        <h3 className="font-heading text-lg font-bold tracking-wide">
          {t('maps.editor.look', { level: t(cellNameKey(brush)) })}
        </h3>
        <LookFields value={brush} look={look} onLook={onLook} />
      </section>
    </div>
  )
}
