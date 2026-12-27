import { Trash2 } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import {
  ATTRIBUTES,
  ELEMENTS,
  MAX_ITERATIONS,
  MIN_ITERATIONS,
  toggleStatusIn,
  type Attribute,
} from '@/domain'
import { GameTerm } from '@/features/display'
import { Button } from '@/shared/ui/Button'
import { NumberField, Slider, TextAreaField, TextField, Toggle } from '@/shared/ui/fields'

import { effectTypeOf } from '../action/effectName'
import {
  AbilityTypePicker,
  EffectSelect,
  ElementSelect,
  KindPicker,
  SELECT,
  StatusPicker,
} from '../action/pickers'
import { AssetPicker } from '../assets/AssetPicker'
import type { AbilityDraft } from './unitDraft'

const LABEL = 'text-xs font-medium tracking-wide text-muted uppercase'

type Props = {
  ability: AbilityDraft
  index: number
  invalid: boolean
  /** Enemies: the check, the target and the text the study window shows. */
  withRules: boolean
  onChange: (next: AbilityDraft) => void
  onRemove: () => void
}

type RulesProps = { ability: AbilityDraft; set: (changes: Partial<AbilityDraft>) => void }

/** What an ability does by the rules: only to be read, by the GM and by who studies the enemy. */
function RulesFields({ ability, set }: RulesProps) {
  const { t } = useTranslation()
  const id = useId()
  const { check } = ability
  const spell = ability.type === 'spell' || ability.type === 'offensiveSpell'
  const attributes = ATTRIBUTES.map((a) => (
    <option key={a} value={a}>
      {t(`profile.attributes.${a}`)}
    </option>
  ))
  const setFirst = (first: Attribute | '') => {
    if (first === '') set({ check: null })
    else if (check) set({ check: { ...check, attributes: [first, check.attributes[1]] } })
    else set({ check: { attributes: [first, first], bonus: '0' } })
  }
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-44 flex-col gap-1">
          <label htmlFor={id} className={LABEL}>
            {t('library.ability.check')}
          </label>
          <select
            id={id}
            className={SELECT}
            value={check?.attributes[0] ?? ''}
            onChange={(e) => setFirst(e.target.value as Attribute | '')}
          >
            <option value="">{t('library.ability.noCheck')}</option>
            {attributes}
          </select>
        </div>
        {check && (
          <>
            <select
              aria-label={t('library.ability.secondAttribute')}
              className={`${SELECT} w-44`}
              value={check.attributes[1]}
              onChange={(e) =>
                set({
                  check: {
                    ...check,
                    attributes: [check.attributes[0], e.target.value as Attribute],
                  },
                })
              }
            >
              {attributes}
            </select>
            <NumberField
              label={t('library.profile.bonus')}
              value={check.bonus}
              min={undefined}
              onValueChange={(bonus) => set({ check: { ...check, bonus } })}
              className="w-24"
            />
          </>
        )}
      </div>
      {spell && (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label={t('library.ability.target')}
            value={ability.target}
            maxLength={100}
            onChange={(e) => set({ target: e.target.value })}
          />
          <TextField
            label={t('library.ability.duration')}
            value={ability.duration}
            maxLength={100}
            onChange={(e) => set({ duration: e.target.value })}
          />
        </div>
      )}
      <TextAreaField
        label={t('library.ability.text')}
        hint={t('library.ability.textHint')}
        maxLength={5000}
        value={ability.text}
        onValueChange={(text) => set({ text })}
      />
    </>
  )
}

/** One saved ability. MP cost and amount are reminders, shown later as field hints. */
export function AbilityEditor({ ability, index, invalid, withRules, onChange, onRemove }: Props) {
  const { t } = useTranslation()
  const set = (changes: Partial<AbilityDraft>) => onChange({ ...ability, ...changes })
  const label = ability.name.trim() || t('library.ability.label', { n: index + 1 })

  return (
    <li
      aria-label={label}
      className={`flex flex-col gap-4 rounded-lg border bg-sunken/60 p-4 ${
        invalid ? 'border-danger' : 'border-line'
      }`}
    >
      <div className="flex items-end gap-3">
        <TextField
          label={t('library.ability.name')}
          value={ability.name}
          maxLength={60}
          onChange={(e) => set({ name: e.target.value })}
          aria-invalid={ability.name.trim() === '' || undefined}
          className="min-w-0 flex-1"
        />
        <Button
          variant="ghost"
          aria-label={`${t('library.ability.remove')}: ${label}`}
          onClick={onRemove}
          className="hover:text-danger-ink"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <AbilityTypePicker value={ability.type} onChange={(type) => set({ type })} />

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
        <EffectSelect
          value={ability.effect}
          onChange={(effect) => set({ effect })}
          suggested={effectTypeOf(ability)}
          multiple={ability.iterations !== null}
        />
        <NumberField
          label={<GameTerm id="mp">{t('library.ability.mpCostHint')}</GameTerm>}
          value={ability.mpCostHint}
          onValueChange={(mpCostHint) => set({ mpCostHint })}
        />
        <NumberField
          label={t('library.ability.amountHint')}
          value={ability.amountHint}
          onValueChange={(amountHint) => set({ amountHint })}
        />
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <ElementSelect
          label={t('library.ability.element')}
          none={t('elements.none')}
          options={ELEMENTS}
          value={ability.element}
          onChange={(element) => set({ element })}
          className="w-52"
        />
        <div className="flex min-h-10 items-center gap-4">
          <Toggle
            label={t('library.ability.multiple')}
            description={t('library.ability.multipleHint')}
            checked={ability.iterations !== null}
            onChange={(on) => set({ iterations: on ? 3 : null })}
          />
          {ability.iterations !== null && (
            <Slider
              label={t('library.ability.iterations')}
              min={MIN_ITERATIONS}
              max={MAX_ITERATIONS}
              value={ability.iterations}
              onChange={(iterations) => set({ iterations })}
              className="w-36"
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <KindPicker value={ability.kind} onChange={(kind) => set({ kind })} allowNone />
        <StatusPicker
          value={ability.statuses}
          onToggle={(status) => set({ statuses: toggleStatusIn(ability.statuses, status) })}
        />
      </div>

      {withRules && <RulesFields ability={ability} set={set} />}

      <AssetPicker
        role="sfx"
        size="sm"
        label={t('library.ability.sound')}
        value={ability.soundAssetId}
        onChange={(soundAssetId) => set({ soundAssetId })}
      />

      {invalid && ability.name.trim() === '' && (
        <p className="text-xs text-danger-ink">{t('library.errors.abilityName')}</p>
      )}
    </li>
  )
}
