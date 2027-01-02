import { Hexagon, Square } from 'lucide-react'
import { useState } from 'react'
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
import { Slider } from '@/shared/ui/fields'

import { CHOICE, CHOICE_OFF, CHOICE_ON, LABEL } from './styles'

type ExactProps = {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit: string
  onChange: (value: number) => void
}

/** A slider with the exact number beside it: a printed grid is matched to the pixel. */
function Exact({ label, value, min, max, step = 1, unit, onChange }: ExactProps) {
  const shown = String(Math.round(value * 100) / 100)
  /** Written freely, and put right on the way out; null = nobody is writing. */
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <div className="flex items-end gap-3">
      <Slider
        label={label}
        className="min-w-0 flex-1 [&_output]:sr-only"
        min={min}
        max={max}
        step={step}
        value={value}
        format={() => `${shown} ${unit}`}
        onChange={onChange}
      />
      <span className="flex items-center gap-1 text-sm text-muted">
        <input
          type="number"
          aria-label={`${label} (${unit})`}
          className="field h-8 w-18 px-2 text-right tabular-nums"
          min={min}
          max={max}
          step={step}
          value={typed ?? shown}
          onChange={(e) => {
            setTyped(e.target.value)
            const next = e.target.valueAsNumber
            if (next >= min && next <= max) onChange(next)
          }}
          onBlur={() => setTyped(null)}
        />
        <span aria-hidden="true" className="w-4">
          {unit}
        </span>
      </span>
    </div>
  )
}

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
