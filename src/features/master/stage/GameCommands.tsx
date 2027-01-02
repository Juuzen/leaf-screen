import { BedDouble } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAssetMeta } from '@/app/library/assetHooks'
import { useShowDefaults, useUnits } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { startRest } from '@/app/show/rest'
import { useBattleStore, useShowStore } from '@/app/store'
import { resolveRest, type AssetMeta, type RestSettings, type ShowDefaults } from '@/domain'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'
import { Toggle } from '@/shared/ui/fields'
import { SplitButton } from '@/shared/ui/SplitButton'

import { ClocksPopover } from '../clocks/ClocksPopover'
import { AssetPicker } from '../assets/AssetPicker'
import { useAudioPreview } from '../assets/audioPreview'
import { FADE_CHOICES, OUTCOME_CHOICES } from '../scenes/secondsChoices'
import { SecondsSelect } from '../scenes/SecondsSelect'
import { useSecondsLeft } from '../screen/useSecondsLeft'
import { TravelCommand } from './TravelCommand'

const formatLength = (seconds: number) =>
  seconds < 60
    ? `${Math.round(seconds)} s`
    : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** How the party rests: with a fade to black and its music, or with a message alone. */
function RestSettingsPanel({ defaults }: { defaults: ShowDefaults }) {
  const { t } = useTranslation()
  const { rest } = defaults
  const set = (changes: Partial<RestSettings>) =>
    void library.saveShowDefaults({ ...defaults, rest: { ...rest, ...changes } })
  return (
    <div className="flex flex-col gap-4">
      <Toggle
        label={t('rest.fade')}
        description={t('rest.fadeHint')}
        checked={rest.fade}
        onChange={(fade) => set({ fade })}
      />
      {rest.fade ? (
        <>
          <AssetPicker
            role="music"
            label={t('rest.music')}
            value={rest.musicAssetId}
            onChange={(musicAssetId) => set({ musicAssetId })}
          />
          <SecondsSelect
            label={t('rest.fadeIn')}
            info={t('rest.fadeInInfo')}
            value={rest.fadeInSeconds}
            choices={FADE_CHOICES}
            zeroLabel={t('sceneEditor.cut')}
            onChange={(seconds) => set({ fadeInSeconds: seconds ?? rest.fadeInSeconds })}
          />
          <SecondsSelect
            label={t('rest.fadeOut')}
            info={t('rest.fadeOutInfo')}
            value={rest.fadeOutSeconds}
            choices={FADE_CHOICES}
            zeroLabel={t('sceneEditor.cut')}
            onChange={(seconds) => set({ fadeOutSeconds: seconds ?? rest.fadeOutSeconds })}
          />
          <Toggle
            label={t('rest.showMessage', { message: t('rest.message') })}
            checked={rest.showMessage}
            onChange={(showMessage) => set({ showMessage })}
          />
        </>
      ) : (
        <SecondsSelect
          label={t('rest.messageSeconds')}
          value={rest.messageSeconds}
          choices={OUTCOME_CHOICES}
          onChange={(seconds) => set({ messageSeconds: seconds ?? rest.messageSeconds })}
        />
      )}
    </div>
  )
}

/** Says what the players will see, or what is missing for them to see it. */
function RestDialog({
  rest,
  music,
  onClose,
}: {
  rest: RestSettings
  music: AssetMeta | undefined
  onClose: () => void
}) {
  const { t } = useTranslation()
  const ready = resolveRest(rest, music, 0)
  const text = !ready
    ? music
      ? t('rest.needsLength', { name: music.name })
      : t('rest.needsMusic')
    : ready.fade
      ? t('rest.confirmFade', {
          name: music?.name,
          length: formatLength(ready.fade.durationSeconds),
        })
      : t('rest.confirmText', {
          length: formatLength(rest.messageSeconds),
          message: t('rest.message'),
        })
  return (
    <ConfirmDialog
      title={t('rest.confirmTitle')}
      text={text}
      confirm={
        <>
          <BedDouble className="h-4 w-4" aria-hidden="true" />
          {t('rest.action')}
        </>
      }
      confirmVariant="primary"
      confirmDisabled={!ready}
      cancel={t('library.delete.cancel')}
      onConfirm={() => {
        // The GM may be listening to the music just chosen: the players hear it now.
        useAudioPreview.getState().stop()
        void startRest()
      }}
      onClose={onClose}
    />
  )
}

function RestLeft({ endsAt }: { endsAt: number }) {
  const { t } = useTranslation()
  return t('rest.left', { length: formatLength(useSecondsLeft(endsAt)) })
}

/** "Riposo": the whole party back to full PV and PM, once confirmed. */
function RestCommand() {
  const { t } = useTranslation()
  const party = useUnits('party')
  // Read here, before the dialog opens: it must not say the wrong thing for an instant.
  const defaults = useShowDefaults()
  const music = useAssetMeta(defaults?.rest.musicAssetId ?? null)
  // Also after the battle ends: the party is on the field until the encounter closes.
  const fighting = useBattleStore((s) => s.battle.phase !== 'idle')
  const rest = useShowStore((s) => s.show.rest)
  const [asking, setAsking] = useState(false)
  const reason = fighting ? t('rest.fighting') : party?.length === 0 ? t('rest.noParty') : undefined
  return (
    <>
      <SplitButton
        disabled={rest !== null || fighting || !party?.length || !defaults}
        title={reason}
        onClick={() => setAsking(true)}
        settingsLabel={t('rest.settings')}
        settings={defaults && <RestSettingsPanel defaults={defaults} />}
      >
        <BedDouble className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate tabular-nums">
          {rest ? <RestLeft endsAt={rest.endsAt} /> : t('rest.action')}
        </span>
      </SplitButton>
      {asking && defaults && (
        <RestDialog rest={defaults.rest} music={music} onClose={() => setAsking(false)} />
      )}
    </>
  )
}

/** What the GM does in the game, whatever is on air: one command a row. */
export function GameCommands() {
  const { t } = useTranslation()
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex shrink-0 flex-col gap-2">
      <h2
        id={headingId}
        className="pl-1.5 text-xs font-semibold tracking-wider text-muted uppercase"
      >
        {t('stage.gameCommands')}
      </h2>
      <ul className="flex flex-col gap-2">
        <li>
          <RestCommand />
        </li>
        <li>
          <ClocksPopover
            align="start"
            triggerClassName="control relief inline-flex h-10 w-full items-center justify-center gap-1.5 bg-raised px-4 text-sm font-medium text-ink ring-1 ring-stroke hover:bg-hover focus-visible:outline-muted aria-expanded:bg-hover"
          />
        </li>
        <li>
          <TravelCommand />
        </li>
      </ul>
    </section>
  )
}
