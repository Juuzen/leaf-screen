import { useState } from 'react'

import { Slider } from '@/shared/ui/fields'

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
export function Exact({ label, value, min, max, step = 1, unit, onChange }: ExactProps) {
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
        <span aria-hidden="true" className="min-w-4 whitespace-nowrap">
          {unit}
        </span>
      </span>
    </div>
  )
}
