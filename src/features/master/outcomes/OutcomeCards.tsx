import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import {
  MAX_OUTCOME_TEXT,
  NO_OWN_OUTCOMES,
  OUTCOME_KINDS,
  SIDE_OUTCOMES,
  type EncounterOutcomes,
  type OutcomeDefaults,
  type OutcomeKind,
  type OutcomeMusic,
  type SideOutcome,
  type SoundSettings,
} from '@/domain'
import { TextField, Toggle } from '@/shared/ui/fields'

import { AssetPicker } from '../assets/AssetPicker'
import { DELAY_CHOICES, OUTCOME_CHOICES } from '../scenes/secondsChoices'
import { SecondsSelect } from '../scenes/SecondsSelect'
import { ResetButton } from '../scenes/texts/ResetButton'
import { OUTCOME_ICONS } from './outcomeIcons'

const isSide = (kind: OutcomeKind): kind is SideOutcome =>
  SIDE_OUTCOMES.some((side) => side === kind)

type Props = {
  value: EncounterOutcomes
  /** Given, what the value does not say follows it, and each ending can go back to it. */
  general?: { outcomes: OutcomeDefaults; music: SoundSettings['outcomes'] }
  onChange: (value: EncounterOutcomes) => void
}

/** The four endings of a battle, one card each: for every encounter, or for one. */
export function OutcomeCards({ value, general, onChange }: Props) {
  const { t } = useTranslation()
  return (
    // As many columns as fit. Not a container query: it would trap the library popovers.
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,25rem),1fr))] items-start gap-4">
      {OUTCOME_KINDS.map((kind) => {
        const own = value[kind]
        const none = NO_OWN_OUTCOMES[kind]
        const words = kind === 'custom' ? t('outcome.settings.later') : t(`outcome.default.${kind}`)
        const set = (changes: Partial<EncounterOutcomes[SideOutcome]>) =>
          onChange({ ...value, [kind]: { ...own, ...changes } })
        const changed = JSON.stringify(own) !== JSON.stringify(none)
        return (
          <Card
            key={kind}
            kind={kind}
            action={
              general && (
                <ResetButton
                  label={t('outcome.settings.reset')}
                  onReset={changed ? () => onChange({ ...value, [kind]: none }) : null}
                />
              )
            }
          >
            {isSide(kind) && (
              <AutoEndField
                kind={kind}
                own={value[kind]}
                general={general?.outcomes[kind]}
                onChange={set}
              />
            )}
            <div className="flex flex-wrap gap-4">
              <TextField
                label={t('master.battle.endText')}
                className="min-w-0 flex-1 basis-44"
                value={own.text}
                maxLength={MAX_OUTCOME_TEXT}
                placeholder={general?.outcomes[kind].text || words}
                onChange={(e) => set({ text: e.target.value })}
              />
              <SecondsSelect
                label={t('outcome.settings.seconds')}
                className="w-44"
                value={own.seconds}
                choices={OUTCOME_CHOICES}
                defaultSeconds={general?.outcomes[kind].seconds}
                onChange={(seconds) => set({ seconds })}
              />
            </div>
            {isSide(kind) && (
              <MusicField
                own={value[kind].music}
                general={general?.music[kind]}
                onChange={(music) => set({ music })}
              />
            )}
          </Card>
        )
      })}
    </div>
  )
}

function Card({
  kind,
  action,
  children,
}: {
  kind: OutcomeKind
  action: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const Icon = OUTCOME_ICONS[kind]
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-4 rounded-lg bg-panel/60 p-4 ring-1 ring-line"
    >
      <header className="flex min-h-10 items-center gap-2">
        <Icon className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
        <h3
          id={id}
          className="min-w-0 flex-1 font-heading text-lg font-semibold tracking-wide text-ink"
        >
          {t(`outcome.kinds.${kind}`)}
        </h3>
        {action}
      </header>
      {children}
    </section>
  )
}

type SideLook = Pick<EncounterOutcomes[SideOutcome], 'auto' | 'delaySeconds'>

/** Whether the battle ends by itself with that side down, and how long after. */
function AutoEndField({
  kind,
  own,
  general,
  onChange,
}: {
  kind: SideOutcome
  own: SideLook
  general?: OutcomeDefaults[SideOutcome]
  onChange: (changes: Partial<SideLook>) => void
}) {
  const { t } = useTranslation()
  const auto = own.auto ?? general?.auto ?? true
  const when = auto ? t(`outcome.settings.when.${kind}`) : t('outcome.settings.byHand')
  return (
    // As tall as with the time, so nothing moves when it goes.
    <div className="flex min-h-16 flex-wrap items-center gap-4">
      <div className="min-w-0 flex-1 basis-44">
        <Toggle
          label={t('outcome.settings.auto')}
          description={own.auto === null ? `${when} ${t('outcome.settings.general')}.` : when}
          checked={auto}
          onChange={(on) => onChange({ auto: on })}
        />
      </div>
      {auto && (
        <SecondsSelect
          label={t('outcome.settings.delay')}
          info={t('outcome.settings.delayInfo')}
          className="w-44"
          value={own.delaySeconds}
          choices={DELAY_CHOICES}
          zeroLabel={t('outcome.settings.atOnce')}
          defaultSeconds={general?.delaySeconds}
          onChange={(delaySeconds) => onChange({ delaySeconds })}
        />
      )}
    </div>
  )
}

const SILENCE: OutcomeMusic = { assetId: null, loop: false }

/** Any change to the general music makes one of the encounter's own; removing it is silence. */
function MusicField({
  own,
  general = SILENCE,
  onChange,
}: {
  own: OutcomeMusic | null
  general?: OutcomeMusic
  onChange: (music: OutcomeMusic) => void
}) {
  const { t } = useTranslation()
  const music = own ?? general
  return (
    <div className="flex flex-col gap-3">
      <AssetPicker
        role="music"
        size="sm"
        label={t('outcome.settings.music')}
        value={music.assetId}
        onChange={(assetId) => onChange({ ...music, assetId })}
      >
        {own === null && (
          <span className="text-xs text-muted">{t('outcome.settings.general')}</span>
        )}
      </AssetPicker>
      <Toggle
        label={t('outcome.settings.loop')}
        checked={music.loop}
        disabled={!music.assetId}
        onChange={(loop) => onChange({ ...music, loop })}
      />
    </div>
  )
}
