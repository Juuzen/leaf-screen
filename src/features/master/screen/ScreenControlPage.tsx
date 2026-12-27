import { TriangleAlert, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { battleStore, useBattleStore } from '@/app/store'

import { DetailPane } from '../detail/DetailPane'
import { FieldPane } from '../field/FieldPane'
import { InitiativeBar } from '../initiative/InitiativeBar'
import { sectionPath } from '../shell/sections'
import { StudyPanel } from '../study/StudyPanel'
import { NoBattle } from './NoBattle'
import { ScreenToolbar } from './ScreenToolbar'

/** An encounter went on air without some of its fighters: their sheets are gone. */
function MissingSheetsNotice() {
  const { t } = useTranslation()
  const missing = (useLocation().state as { missing?: number } | null)?.missing
  const [dismissed, setDismissed] = useState(false)
  if (!missing || dismissed) return null

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-lg border border-warning-line/60 bg-warning-soft/40 px-4 py-3 text-sm text-warning-text"
    >
      <p className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {t('scenes.missingUnits', { count: missing })}
      </p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t('deploy.dismiss')}
        className="rounded p-1 hover:bg-warning-soft focus-visible:outline-2 focus-visible:outline-focus"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * Live cockpit, master/detail: the field on the left (who is there, how they stand), the
 * detail on the right (what the selected combatant can do, or the GM's own action).
 * While an intro plays nothing can be done: the fighters are not on the screen yet.
 * In two-column mode the page fits the viewport and each pane scrolls on its own.
 * With no battle it offers the encounters; when one ends here, the GM goes back to the Regia.
 */
export function ScreenControlPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const intro = useBattleStore((s) => s.battle.phase === 'intro')
  const idle = useBattleStore((s) => s.battle.phase === 'idle')

  useEffect(
    () =>
      battleStore.changes.subscribe(({ events }) => {
        if (events.some((e) => e.type === 'ENCOUNTER_ENDED')) void navigate(sectionPath('stage'))
      }),
    [navigate],
  )

  if (idle) {
    return (
      <div className="flex flex-col gap-6">
        <ScreenToolbar />
        <NoBattle />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4 @5xl:h-[calc(100dvh-7rem)]">
      <MissingSheetsNotice />
      <ScreenToolbar />
      <InitiativeBar />
      <StudyPanel />
      {intro && (
        <p
          role="status"
          className="rounded-lg border border-warning-line/60 bg-warning-soft/40 px-4 py-3 text-sm text-warning-text"
        >
          {t('master.battle.introLocked')}
        </p>
      )}
      <div
        inert={intro}
        className={`grid min-h-0 flex-1 items-stretch gap-4 @5xl:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)] ${intro ? 'opacity-50' : ''}`}
      >
        <FieldPane />
        <DetailPane />
      </div>
    </div>
  )
}
