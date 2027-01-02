import {
  ArrowRight,
  Check,
  Flag,
  Minus,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { continueTravel, setTravelPath, stopTravel } from '@/app/show/travel'
import { useBattleStore, useShowStore } from '@/app/store'
import {
  isLastDay,
  levelAt,
  MAP_LEVELS,
  shownTravel,
  todaysOutcome,
  TRAVEL_OUTCOMES,
  TRAVEL_PAUSE_SECONDS,
  travelDays,
  type LiveTravel,
  type TravelOutcome,
  type WorldMap,
} from '@/domain'
import { MapSwatch } from '@/features/display'
import { Button } from '@/shared/ui/Button'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'

import { useSecondsLeft } from '../screen/useSecondsLeft'
import { CellName } from '../maps/CellName'
import { MarkerPicker } from '../maps/MarkerPicker'
import { CHOICE, CHOICE_OFF, CHOICE_ON } from '../maps/styles'
import { approve, resume, tell } from './travelStage'

const ICONS: Record<TravelOutcome, LucideIcon> = {
  discovery: Sparkles,
  none: Minus,
  danger: TriangleAlert,
}
const BOX = 'flex flex-col gap-3 rounded-lg bg-panel/60 p-3 ring-1 ring-line'
const TITLE = 'font-heading text-lg font-bold tracking-wide text-ink-strong tabular-nums'

/** Where the journey is, and beside it how it goes on: in sight even on a small screen. */
function Heading({
  title,
  note,
  children,
}: {
  title: string
  note?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <MarkerPicker small />
      <h3 className={TITLE}>{title}</h3>
      {note}
      <div className="ml-auto flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

/** Every day of the journey with its die; those gone by, with how they went. */
function Days({ map, travel }: { map: WorldMap; travel: LiveTravel }) {
  const { t } = useTranslation()
  return (
    <ol aria-label={t('travel.days')} className="flex flex-wrap gap-1.5">
      {travel.cells.slice(1).map((cell, i) => {
        const day = i + 1
        const level = levelAt(map, cell)
        const now = travel.phase !== 'planning' && day === travel.day
        const outcome = now ? undefined : travel.outcomes[i]
        const Icon = outcome && ICONS[outcome]
        return (
          <li
            key={day}
            aria-current={now ? 'step' : undefined}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm tabular-nums ring-1 ring-inset ${
              now
                ? 'bg-accent/20 text-ink-strong ring-focus'
                : outcome
                  ? 'text-muted ring-line'
                  : 'text-soft ring-edge'
            }`}
          >
            <span className="font-semibold">{day}</span>
            {Icon ? (
              <Icon className="h-4 w-4" aria-label={t(`travel.outcomes.${outcome}`)} />
            ) : (
              <>
                <MapSwatch
                  value={level}
                  tints={map.tints}
                  tintLowest={map.tintLowest}
                  className="h-3.5 w-3.5"
                />
                <span>{MAP_LEVELS[level]?.die ?? '–'}</span>
              </>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** A path is given up at once; a journey, after asking. */
export function StopTravel({
  travel,
  size = 'md',
  className = '',
}: {
  travel: LiveTravel
  size?: 'sm' | 'md'
  className?: string
}) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const planning = travel.phase === 'planning'
  return (
    <>
      <Button
        size={size}
        variant="danger-outline"
        className={className}
        onClick={() => (planning ? void stopTravel() : setAsking(true))}
      >
        <X className="h-4 w-4" aria-hidden="true" />
        {t(planning ? 'travel.giveUp' : 'travel.stop')}
      </Button>
      {asking && (
        <ConfirmDialog
          title={t('travel.stopTitle')}
          text={t('travel.stopText')}
          confirm={t('travel.stopConfirm')}
          cancel={t('travel.cancel')}
          onConfirm={() => void stopTravel()}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  )
}

/** From a scene or an encounter, back to where the party was left. */
export function ResumeTravel({
  travel,
  size,
  className = '',
}: {
  travel: LiveTravel
  size?: 'sm'
  className?: string
}) {
  const { t } = useTranslation()
  const battle = useBattleStore((s) => s.battle.phase !== 'idle')
  const resting = useShowStore((s) => s.show.rest !== null)
  const over = travel.phase === 'outcome' && isLastDay(travel)
  return (
    <Button
      variant="primary"
      size={size}
      className={className}
      disabled={battle || resting}
      title={battle ? t('travel.fighting') : resting ? t('travel.resting') : undefined}
      onClick={resume}
    >
      <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
      {t(over ? 'travel.resumeLast' : 'travel.resume')}
    </Button>
  )
}

function Planning({ map, travel }: { map: WorldMap; travel: LiveTravel }) {
  const { t } = useTranslation()
  const { cells } = travel
  const count = travelDays(travel)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Backspace' || e.defaultPrevented) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return
      e.preventDefault()
      if (cells.length > 1) setTravelPath(cells.slice(0, -1))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cells])

  return (
    <section aria-label={t('travel.title')} className={BOX}>
      <Heading title={count ? t('travel.path', { count }) : t('travel.choose')}>
        <StopTravel travel={travel} />
        <Button variant="primary" disabled={!count} onClick={approve}>
          <Check className="h-4 w-4" aria-hidden="true" />
          {t('travel.approve')}
        </Button>
      </Heading>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {count ? (
          <Days map={map} travel={travel} />
        ) : (
          <p className="text-sm text-muted">{t('travel.hint')}</p>
        )}
        <div className="ml-auto flex gap-1">
          <Button
            size="sm"
            disabled={!count}
            title="Backspace"
            onClick={() => setTravelPath(cells.slice(0, -1))}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            {t('travel.undo')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('travel.restart')}
            title={t('travel.restart')}
            disabled={!count}
            onClick={() => setTravelPath(cells.slice(0, 1))}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  )
}

/** With nothing to tell, the journey goes on by itself. */
function GoesOn({ at, last }: { at: number; last: boolean }) {
  const { t } = useTranslation()
  const seconds = Math.min(useSecondsLeft(at), TRAVEL_PAUSE_SECONDS)
  return t(last ? 'travel.ends' : 'travel.goesOn', { seconds })
}

function Day({ map, travel }: { map: WorldMap; travel: LiveTravel }) {
  const { t } = useTranslation()
  const { day } = travel
  const outcome = todaysOutcome(travel)
  const last = isLastDay(travel)
  const nextDie = last ? undefined : MAP_LEVELS[levelAt(map, travel.cells[day + 1]!)]?.die
  return (
    <section aria-label={t('travel.title')} className={BOX}>
      <Heading
        title={t('travel.day', { day, days: travelDays(travel) })}
        note={<CellName value={travel.level} map={map} />}
      >
        <StopTravel travel={travel} />
        <Button variant="primary" disabled={!outcome} onClick={() => void continueTravel()}>
          {last ? (
            <>
              <Flag className="h-4 w-4" aria-hidden="true" />
              {t('travel.finish')}
            </>
          ) : (
            <>
              {nextDie
                ? t('travel.nextDie', { day: day + 1, die: nextDie })
                : t('travel.next', { day: day + 1 })}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </Heading>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Days map={map} travel={travel} />
        {travel.goesOnAt !== null && (
          <p className="ml-auto text-sm text-muted tabular-nums">
            <GoesOn at={travel.goesOnAt} last={last} />
          </p>
        )}
      </div>
      <div role="group" aria-label={t('travel.outcome')} className="grid grid-cols-3 gap-2">
        {TRAVEL_OUTCOMES.map((id) => {
          const Icon = ICONS[id]
          return (
            <button
              key={id}
              type="button"
              aria-pressed={id === outcome}
              onClick={() => tell(id)}
              className={`${CHOICE} flex h-14 flex-col items-center justify-center gap-0.5 ${
                id === outcome
                  ? CHOICE_ON
                  : outcome
                    ? CHOICE_OFF
                    : 'relief bg-raised text-ink ring-stroke hover:bg-hover'
              }`}
            >
              <span className="flex items-center gap-2 font-semibold">
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t(`travel.outcomes.${id}`)}
              </span>
              <span className="text-sm text-muted tabular-nums">{t(`travel.numbers.${id}`)}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** The journey on this map, a step at a time. */
export function TravelPanel({ map }: { map: WorldMap }) {
  const { t } = useTranslation()
  const travel = useShowStore((s) => s.show.travel)
  const open = useShowStore((s) => shownTravel(s.show) !== null)
  if (travel?.mapId !== map.id) return null
  if (!open) {
    return (
      <section aria-label={t('travel.title')} className={BOX}>
        <h3 className={`flex items-center gap-2 ${TITLE}`}>
          <Pause className="h-4 w-4 text-muted" aria-hidden="true" />
          {t('travel.paused')}
        </h3>
        <div className="flex flex-wrap gap-2">
          <ResumeTravel travel={travel} />
          <StopTravel travel={travel} />
        </div>
      </section>
    )
  }
  return travel.phase === 'planning' ? (
    <Planning map={map} travel={travel} />
  ) : (
    <Day map={map} travel={travel} />
  )
}
