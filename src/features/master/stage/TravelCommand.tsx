import { Pause, Route as RouteIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSoundSettings } from '@/app/library/assetHooks'
import { useWorldParty } from '@/app/library/hooks'
import { library } from '@/app/library/library'
import { useBattleStore, useShowStore } from '@/app/store'
import { shownTravel, travelDays, type OutcomeMusic } from '@/domain'
import { Button } from '@/shared/ui/Button'
import { Toggle } from '@/shared/ui/fields'
import { SplitButton } from '@/shared/ui/SplitButton'

import { AssetPicker } from '../assets/AssetPicker'
import { lookAtParty } from './mapStage'
import { useRegia } from './regiaStore'
import { ResumeTravel, StopTravel } from './TravelPanel'
import { begin } from './travelStage'

/** What is heard while the GM tells of a discovery, or of a danger. */
function TravelMusic() {
  const { t } = useTranslation()
  const settings = useSoundSettings()
  const { travel } = settings
  const set = (id: keyof typeof travel, changes: Partial<OutcomeMusic>) =>
    void library.saveSoundSettings({
      ...settings,
      travel: { ...travel, [id]: { ...travel[id], ...changes } },
    })
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t('travel.settingsHint')}</p>
      {(['discovery', 'danger'] as const).map((id) => (
        <div key={id} className="flex flex-col gap-3">
          <AssetPicker
            role="music"
            size="sm"
            label={t(`travel.music.${id}`)}
            value={travel[id].assetId}
            onChange={(assetId) => set(id, { assetId })}
          />
          <Toggle
            label={t('travel.loop')}
            checked={travel[id].loop}
            disabled={!travel[id].assetId}
            onChange={(loop) => set(id, { loop })}
          />
        </div>
      ))}
    </div>
  )
}

/** "Viaggio del party": starts a journey, or brings the GM back to the one going on. */
export function TravelCommand() {
  const { t } = useTranslation()
  const world = useWorldParty()
  const fighting = useBattleStore((s) => s.battle.phase !== 'idle')
  const resting = useShowStore((s) => s.show.rest !== null)
  const travel = useShowStore((s) => s.show.travel)
  const open = useShowStore((s) => shownTravel(s.show) !== null)
  const seen = useRegia((s) => s.mapId === travel?.mapId)

  if (!travel) {
    const nowhere = world !== undefined && world.place === null
    return (
      <div className="flex flex-col gap-1">
        <SplitButton
          disabled={!world || nowhere || fighting || resting}
          title={fighting ? t('travel.fighting') : resting ? t('travel.resting') : undefined}
          onClick={begin}
          settingsLabel={t('travel.settings')}
          settings={<TravelMusic />}
        >
          <RouteIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('travel.title')}</span>
        </SplitButton>
        {nowhere && <p className="px-1.5 text-sm text-muted">{t('travel.nowhere')}</p>}
      </div>
    )
  }
  const Icon = open ? RouteIcon : Pause
  return (
    <section
      aria-label={t('travel.title')}
      className="flex flex-col gap-2 rounded-lg bg-panel/60 p-2.5 ring-1 ring-line"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-ink tabular-nums">
        <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        {travel.phase === 'planning'
          ? t('travel.planning')
          : t('travel.status', { day: travel.day, days: travelDays(travel) })}
      </p>
      {!open && (
        <ResumeTravel
          travel={travel}
          size="sm"
          className="h-auto! min-h-9 w-full whitespace-normal"
        />
      )}
      {open && !seen && (
        <Button size="sm" className="w-full" onClick={lookAtParty}>
          {t('travel.back')}
        </Button>
      )}
      {/* On the map it has its place with the other commands of the journey. */}
      {(!open || !seen) && <StopTravel travel={travel} size="sm" className="w-full" />}
    </section>
  )
}
