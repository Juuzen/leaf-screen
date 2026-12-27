import { Plus, Trash2 } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AFFINITIES,
  AFFINITY_ELEMENTS,
  ATTRIBUTES,
  derivedStats,
  DIE_SIZES,
  MAX_LEVEL,
  MIN_LEVEL,
  RANKS,
  RULE_SECTIONS,
  SPECIES,
  toggleStatusIn,
  VILLAINS,
  type Affinity,
  type AffinityElement,
  type DieSize,
  type Profile,
  type Villain,
} from '@/domain'
import { GameTerm } from '@/features/display'
import { Button } from '@/shared/ui/Button'
import { NumberField, TextAreaField, TextField } from '@/shared/ui/fields'

import { SELECT, StatusPicker } from '../action/pickers'
import { parseProfile, type DefenseDraft, type ProfileDraft } from './unitDraft'

const LABEL = 'text-xs font-medium tracking-wide text-muted uppercase'

type SelectFieldProps<T extends string> = {
  label: ReactNode
  value: T
  onChange: (value: T) => void
  options: readonly { value: T; label: string }[]
}

function SelectField<T extends string>({ label, value, onChange, options }: SelectFieldProps<T>) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <select
        id={id}
        className={SELECT}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** What a typed bonus comes to. */
const Result = ({ value }: { value: number | null }) => (
  <span className="flex h-10 min-w-12 items-center text-lg font-semibold text-ink tabular-nums">
    = {value ?? '—'}
  </span>
)

type DefenseFieldProps = {
  title: string
  /** The attribute whose die it starts from. */
  attribute: string
  value: DefenseDraft
  result: number | null
  invalid: boolean
  onChange: (value: DefenseDraft) => void
}

/** The die of an attribute plus a bonus, or a fixed number; the result stands beside. */
function DefenseField({ title, attribute, value, result, invalid, onChange }: DefenseFieldProps) {
  const { t } = useTranslation()
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold text-ink-soft">{title}</legend>
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <SelectField
            label={t('library.profile.base')}
            value={value.base}
            onChange={(base) => onChange({ ...value, base })}
            options={[
              { value: 'die', label: t('library.profile.die', { attribute }) },
              { value: 'fixed', label: t('library.profile.fixed') },
            ]}
          />
        </div>
        <NumberField
          label={t(value.base === 'die' ? 'library.profile.bonus' : 'library.profile.value')}
          value={value.value}
          onValueChange={(next) => onChange({ ...value, value: next })}
          aria-invalid={invalid || undefined}
          className="w-20"
        />
        <Result value={result} />
      </div>
      {invalid && <p className="text-xs text-danger-ink">{t('library.errors.number')}</p>}
    </fieldset>
  )
}

type Props = {
  profile: ProfileDraft
  /** Numbers that do not parse and ids of rules without a name. */
  errors: readonly string[]
  onChange: (next: ProfileDraft) => void
}

/** What the rules know of an enemy. PV, PM and defenses are worked out from here. */
export function ProfileEditor({ profile, errors, onChange }: Props) {
  const { t } = useTranslation()
  const gmOnlyId = useId()
  const set = (changes: Partial<ProfileDraft>) => onChange({ ...profile, ...changes })
  const parsed = parseProfile(profile).profile
  const stats = parsed && derivedStats(parsed)

  const numberField = (field: 'level' | 'hpBonus' | 'mpBonus' | 'phases') => {
    const invalid = errors.includes(field)
    return (
      <div className="flex flex-col gap-1">
        <NumberField
          label={t(`library.profile.${field}`)}
          value={profile[field]}
          {...(field === 'level' && { min: MIN_LEVEL, max: MAX_LEVEL })}
          onValueChange={(value) => set({ [field]: value })}
          aria-invalid={invalid || undefined}
        />
        {invalid && (
          <p className="text-xs text-danger-ink">
            {t(field === 'level' ? 'library.errors.level' : 'library.errors.number')}
          </p>
        )}
      </div>
    )
  }
  const setAffinity = (element: AffinityElement, affinity: Affinity | '') => {
    const { [element]: _previous, ...others } = profile.affinities
    set({ affinities: affinity === '' ? others : { ...others, [element]: affinity } })
  }
  const setRule = (id: string, changes: Partial<Profile['rules'][number]>) =>
    set({ rules: profile.rules.map((r) => (r.id === id ? { ...r, ...changes } : r)) })

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)]">
        {numberField('level')}
        <SelectField
          label={t('library.profile.rank')}
          value={profile.rank}
          onChange={(rank) => set({ rank })}
          options={RANKS.map((r) => ({ value: r, label: t(`profile.ranks.${r}`) }))}
        />
        <SelectField
          label={t('library.profile.species')}
          value={profile.species}
          onChange={(species) => set({ species })}
          options={SPECIES.map((s) => ({ value: s, label: t(`profile.species.${s}`) }))}
        />
      </div>
      <TextField
        label={t('library.profile.traits')}
        placeholder={t('library.profile.traitsPlaceholder')}
        value={profile.traits}
        maxLength={300}
        onChange={(e) => set({ traits: e.target.value })}
      />

      <div
        role="group"
        aria-label={t('library.profile.attributes')}
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        {ATTRIBUTES.map((attribute) => (
          <SelectField
            key={attribute}
            label={t(`profile.attributes.${attribute}`)}
            value={String(profile.attributes[attribute])}
            onChange={(die) =>
              set({ attributes: { ...profile.attributes, [attribute]: Number(die) as DieSize } })
            }
            options={DIE_SIZES.map((die) => ({ value: String(die), label: `d${die}` }))}
          />
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {numberField('hpBonus')}
          {numberField('mpBonus')}
        </div>
        <p className="text-sm text-muted">{t('library.profile.bonusHint')}</p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <DefenseField
          title={t('profile.defense')}
          attribute={t('profile.attributes.dexterity')}
          value={profile.defense}
          result={stats?.defense ?? null}
          invalid={errors.includes('defense')}
          onChange={(defense) => set({ defense })}
        />
        <DefenseField
          title={t('profile.magicDefense')}
          attribute={t('profile.attributes.insight')}
          value={profile.magicDefense}
          result={stats?.magicDefense ?? null}
          invalid={errors.includes('magicDefense')}
          onChange={(magicDefense) => set({ magicDefense })}
        />
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink-soft">
          {t('library.profile.affinities')}
        </legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {AFFINITY_ELEMENTS.map((element) => (
            <SelectField<Affinity | ''>
              key={element}
              label={<GameTerm id={element}>{t(`elements.${element}`)}</GameTerm>}
              value={profile.affinities[element] ?? ''}
              onChange={(affinity) => setAffinity(element, affinity)}
              options={[
                { value: '', label: t('library.profile.neutral') },
                ...AFFINITIES.map((a) => ({ value: a, label: t(`profile.affinities.${a}`) })),
              ]}
            />
          ))}
        </div>
      </fieldset>

      <section aria-labelledby={gmOnlyId} className="flex flex-col gap-6 border-t border-line pt-6">
        <div>
          <h4 id={gmOnlyId} className="text-sm font-semibold text-ink-soft">
            {t('library.profile.gmOnly')}
          </h4>
          <p className="max-w-prose text-sm text-muted">{t('library.profile.rulesHint')}</p>
        </div>

        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold text-ink-soft">
            {t('profile.initiative')}
          </legend>
          <div className="flex items-end gap-3">
            <NumberField
              label={t('library.profile.bonus')}
              value={profile.initiativeBonus}
              min={undefined}
              onValueChange={(initiativeBonus) => set({ initiativeBonus })}
              aria-invalid={errors.includes('initiativeBonus') || undefined}
              className="w-20"
            />
            <Result value={stats?.initiative ?? null} />
          </div>
          <p className="text-sm text-muted">{t('library.profile.initiativeHint')}</p>
          {errors.includes('initiativeBonus') && (
            <p className="text-xs text-danger-ink">{t('library.errors.number')}</p>
          )}
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_minmax(0,2fr)]">
          <SelectField<Villain | ''>
            label={t('library.profile.villain')}
            value={profile.villain ?? ''}
            onChange={(villain) => set({ villain: villain || null })}
            options={[
              { value: '', label: t('library.profile.noVillain') },
              ...VILLAINS.map((v) => ({ value: v, label: t(`profile.villains.${v}`) })),
            ]}
          />
          {numberField('phases')}
          <TextField
            label={t('library.profile.multipart')}
            placeholder={t('library.profile.multipartPlaceholder')}
            value={profile.multipart}
            maxLength={300}
            onChange={(e) => set({ multipart: e.target.value })}
          />
        </div>

        <StatusPicker
          label={t('library.profile.statusImmunities')}
          value={profile.statusImmunities}
          onToggle={(status) =>
            set({ statusImmunities: toggleStatusIn(profile.statusImmunities, status) })
          }
        />

        {RULE_SECTIONS.map((section) => (
          <fieldset key={section} className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold text-ink-soft">
              {t(`profile.ruleSections.${section}`)}
            </legend>
            {profile.rules
              .filter((rule) => rule.section === section)
              .map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-col gap-3 rounded-lg border border-line bg-sunken/60 p-4"
                >
                  <div className="flex items-end gap-3">
                    <TextField
                      label={t('library.profile.ruleName')}
                      value={rule.name}
                      maxLength={60}
                      onChange={(e) => setRule(rule.id, { name: e.target.value })}
                      aria-invalid={errors.includes(rule.id) || undefined}
                      className="min-w-0 flex-1"
                    />
                    <SelectField
                      label={t('library.profile.ruleSection')}
                      value={rule.section}
                      onChange={(next) => setRule(rule.id, { section: next })}
                      options={RULE_SECTIONS.map((r) => ({
                        value: r,
                        label: t(`profile.ruleSections.${r}`),
                      }))}
                    />
                    <Button
                      variant="ghost"
                      aria-label={t('library.profile.removeRule', { name: rule.name })}
                      onClick={() => set({ rules: profile.rules.filter((r) => r.id !== rule.id) })}
                      className="hover:text-danger-ink"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                  {errors.includes(rule.id) && (
                    <p className="text-xs text-danger-ink">{t('library.errors.ruleName')}</p>
                  )}
                  <TextAreaField
                    label={t('library.profile.ruleText')}
                    maxLength={5000}
                    value={rule.text}
                    onValueChange={(text) => setRule(rule.id, { text })}
                  />
                </div>
              ))}
            <Button
              className="self-start"
              onClick={() =>
                set({
                  rules: [
                    ...profile.rules,
                    {
                      id: crypto.randomUUID(),
                      name: t('library.profile.newRule'),
                      text: '',
                      section,
                    },
                  ],
                })
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t(`library.profile.addRule.${section}`)}
            </Button>
          </fieldset>
        ))}
      </section>
    </div>
  )
}
