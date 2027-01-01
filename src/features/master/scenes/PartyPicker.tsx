import { useTranslation } from 'react-i18next'

import type { Unit } from '@/domain'
import { GameTerm } from '@/features/display'

/** Which party members take the field. */
export function PartyPicker({
  party,
  selected,
  onChange,
}: {
  party: Unit[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const { t } = useTranslation()
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{t('scenes.party.title')}</legend>
      <div className="flex flex-wrap gap-2">
        {party.map((unit) => {
          const on = selected.includes(unit.id)
          return (
            <label
              key={unit.id}
              className={`flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 ring-1 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-focus ${
                on ? 'bg-command/20 ring-accent/70' : 'ring-edge hover:bg-raised/70'
              }`}
            >
              <input
                type="checkbox"
                className="h-4 w-4 accent-accent"
                checked={on}
                onChange={() =>
                  onChange(on ? selected.filter((id) => id !== unit.id) : [...selected, unit.id])
                }
              />
              <span className="font-display font-semibold tracking-wide text-ink">{unit.name}</span>
              <span className="text-sm text-muted tabular-nums">
                <GameTerm id="hp">
                  {t('display.hp')} {unit.hp}/{unit.maxHp}
                </GameTerm>
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
