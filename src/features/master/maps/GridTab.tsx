import { Hexagon, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  GRID_SHAPES,
  MAX_GRID_LINE,
  maxCellSize,
  MIN_GRID_LINE,
  minCellSize,
  type MapGrid,
  type MapSize,
} from '@/domain'

import { Exact } from './Exact'
import { CHOICE, CHOICE_OFF, CHOICE_ON, LABEL } from './styles'

/** The grid over the picture: its cells, where they start and how their lines look. */
export function GridTab({
  grid,
  picture,
  onChange,
}: {
  grid: MapGrid
  picture: MapSize
  onChange: (changes: Partial<MapGrid>) => void
}) {
  const { t } = useTranslation()
  const reach = Math.ceil(grid.size)
  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className={`mb-1.5 ${LABEL}`}>{t('maps.editor.shape')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {GRID_SHAPES.map((shape) => {
            const on = grid.shape === shape
            const Icon = shape === 'square' ? Square : Hexagon
            return (
              <button
                key={shape}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ shape })}
                className={`${CHOICE} flex flex-col items-center gap-1 px-1 py-2.5 text-center text-sm leading-tight ${on ? CHOICE_ON : CHOICE_OFF}`}
              >
                <Icon
                  className={`h-7 w-7 ${shape === 'hexFlat' ? 'rotate-90' : ''}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                {t(`maps.editor.shapes.${shape}`)}
                {shape !== 'square' && (
                  <span className="text-xs text-muted">{t(`maps.editor.shapeHints.${shape}`)}</span>
                )}
              </button>
            )
          })}
        </div>
      </fieldset>
      <Exact
        label={t('maps.editor.size')}
        unit="px"
        value={grid.size}
        min={minCellSize(picture)}
        max={maxCellSize(picture)}
        onChange={(size) => onChange({ size })}
      />
      <Exact
        label={t('maps.editor.offsetX')}
        unit="px"
        value={grid.offsetX}
        min={-reach}
        max={reach}
        onChange={(offsetX) => onChange({ offsetX })}
      />
      <Exact
        label={t('maps.editor.offsetY')}
        unit="px"
        value={grid.offsetY}
        min={-reach}
        max={reach}
        onChange={(offsetY) => onChange({ offsetY })}
      />
      <Exact
        label={t('maps.editor.line')}
        unit="px"
        value={grid.line}
        min={MIN_GRID_LINE}
        max={MAX_GRID_LINE}
        step={0.5}
        onChange={(line) => onChange({ line })}
      />
      <Exact
        label={t('maps.editor.opacity')}
        unit="%"
        value={grid.opacity}
        min={0}
        max={100}
        onChange={(opacity) => onChange({ opacity: Math.round(opacity) })}
      />
      <fieldset>
        <legend className={`mb-1.5 ${LABEL}`}>{t('maps.editor.lineColor')}</legend>
        <div className="flex gap-2">
          {[false, true].map((dark) => (
            <button
              key={String(dark)}
              type="button"
              aria-pressed={grid.dark === dark}
              onClick={() => onChange({ dark })}
              className={`${CHOICE} inline-flex h-8 items-center gap-2 px-2.5 text-sm ${grid.dark === dark ? CHOICE_ON : CHOICE_OFF}`}
            >
              <span
                aria-hidden="true"
                className={`h-3.5 w-3.5 rounded-full ring-1 ring-white/50 ${dark ? 'bg-black' : 'bg-white'}`}
              />
              {t(dark ? 'maps.editor.dark' : 'maps.editor.light')}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
