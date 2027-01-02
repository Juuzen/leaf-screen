import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  MAP_LEVELS,
  placeMap,
  todaysOutcome,
  travelDays,
  travelPlace,
  type LiveTravel,
  type MapPoint,
  type MapSize,
  type MapSnapshot,
  type MapView,
  type TravelOutcome,
} from '@/domain'

import { STAGE_HEIGHT, STAGE_WIDTH } from '../stage/stageScale'
import { CrossShape } from './MapCross'
import { MapSwatch } from './MapSwatch'
import { TravelDie } from './TravelDie'

const STAGE = { width: STAGE_WIDTH, height: STAGE_HEIGHT }
/** With the party further right than this, the window goes to the left. */
const RIGHT_SIDE = 1180
/** With the party further down than this, the banner goes to the top. */
const LOW_SIDE = 640
/** How far the window comes from. */
const SLIDE = 32

const RELIEF = '[text-shadow:0_3px_0_rgb(0_0_0/0.7)]'

/** The roll the players have to make, beside the party. */
function RollWindow({
  travel,
  levels,
  onLeft,
}: {
  travel: LiveTravel
  levels: MapSnapshot['levels']
  onLeft: boolean
}) {
  const { t } = useTranslation()
  const still = useReducedMotion() ?? false
  const away = { opacity: 0, x: still ? 0 : onLeft ? -SLIDE : SLIDE }
  const level = MAP_LEVELS[travel.level]
  return (
    <motion.section
      aria-label={t('travel.title')}
      data-testid="travel-roll"
      data-side={onLeft ? 'left' : 'right'}
      className={`jrpg-window absolute! top-[230px] flex h-auto! w-[400px] flex-col items-center gap-5 py-6! ${
        onLeft ? 'left-10' : 'right-10'
      }`}
      initial={away}
      animate={{ opacity: 1, x: 0 }}
      exit={away}
      transition={{ duration: 0.3, ease: 'easeOut' }}
    >
      <h2 className="w-full border-b border-white/25 pb-3 text-center font-display text-[34px] leading-tight font-bold tracking-wide tabular-nums">
        {t('travel.day', { day: travel.day, days: travelDays(travel) })}
      </h2>
      {level ? (
        <p className="flex items-center gap-6">
          <TravelDie die={level.die} className="h-32 w-32" />
          <span className="text-[76px] leading-none font-bold tabular-nums">{level.die}</span>
        </p>
      ) : (
        // No die for a place nobody can cross: how the party does is up to the GM.
        <svg viewBox="-1.1 -1.1 2.2 2.2" className="h-32 w-32" aria-hidden="true">
          <g fill="currentColor">
            <CrossShape />
          </g>
        </svg>
      )}
      <div className="flex flex-col items-center gap-2.5">
        <p className="font-display text-[30px] leading-tight font-semibold">{t('travel.roll')}</p>
        <p className="flex items-center gap-3 text-[26px] leading-none font-semibold">
          {/* The colour says something only beside those of the map. */}
          {levels && <MapSwatch value={travel.level} {...levels} className="h-6 w-6" />}
          {t(`maps.levels.${level?.id ?? 'blocked'}`)}
        </p>
      </div>
    </motion.section>
  )
}

/** Dark closes in on the party, which stays in sight, and the word comes down hard. */
function Danger({ text, place, party }: { text: string; place: string; party: MapPoint }) {
  const still = useReducedMotion() ?? false
  return (
    <>
      <motion.div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at ${party.x}px ${party.y}px, transparent 170px, rgb(5 3 14 / 0.62) 420px, rgb(5 3 14 / 0.86) 1000px)`,
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25 }}
      />
      <motion.div
        className={`absolute inset-x-0 flex justify-center bg-[rgb(5_3_14)] py-9 [clip-path:polygon(0_22%,9%_8%,17%_19%,31%_2%,44%_14%,58%_0,71%_13%,86%_3%,100%_20%,100%_80%,90%_95%,78%_84%,64%_100%,50%_87%,37%_98%,22%_85%,10%_97%,0_78%)] ${place}`}
        initial={still ? { opacity: 0 } : { opacity: 0, scaleY: 0 }}
        animate={{ opacity: 1, scaleY: 1 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
      >
        <motion.span
          className={`font-display text-[120px] leading-none font-black tracking-[0.1em] ${RELIEF}`}
          initial={still ? false : { scale: 1.9, opacity: 0 }}
          animate={still ? undefined : { scale: 1, opacity: 1, x: [0, 0, -14, 11, -7, 4, 0] }}
          transition={{
            duration: 0.55,
            times: [0, 0.35, 0.45, 0.58, 0.72, 0.86, 1],
            scale: { duration: 0.2, ease: 'easeIn' },
            opacity: { duration: 0.1 },
          }}
        >
          {text}
        </motion.span>
      </motion.div>
    </>
  )
}

/** The window of a victory, smaller: it springs open and catches the light once. */
function Discovery({ text, place }: { text: string; place: string }) {
  const still = useReducedMotion() ?? false
  return (
    <div className={`absolute inset-x-0 flex justify-center ${place}`}>
      <motion.div
        className="jrpg-window h-auto! px-24! py-7!"
        initial={still ? { opacity: 0 } : { opacity: 0, scaleX: 0.3, scaleY: 0.6 }}
        animate={{ opacity: 1, scaleX: 1, scaleY: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      >
        <span
          className={`block font-display text-8xl leading-tight font-bold tracking-[0.1em] ${RELIEF}`}
        >
          {text}
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg"
        >
          <span className="outcome-shine absolute inset-0" />
        </span>
      </motion.div>
    </div>
  )
}

function Quiet({ text, place }: { text: string; place: string }) {
  return (
    <motion.div
      className={`absolute inset-x-0 flex justify-center bg-[linear-gradient(90deg,transparent,rgb(2_6_23/0.72)_25%,rgb(2_6_23/0.72)_75%,transparent)] py-7 ${place}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      <span
        className={`font-display text-6xl leading-tight font-semibold tracking-[0.08em] text-white ${RELIEF}`}
      >
        {text}
      </span>
    </motion.div>
  )
}

/** What happens in a cell is told once the party is there. */
function useArrival(travel: LiveTravel | null): TravelOutcome | null {
  const outcome = travel && todaysOutcome(travel)
  const arrivesAt = outcome ? travel.arrivesAt : null
  const [reached, setReached] = useState<number | null>(null)
  useEffect(() => {
    if (arrivesAt === null) return
    const timer = setTimeout(() => setReached(arrivesAt), Math.max(0, arrivesAt - Date.now()))
    return () => clearTimeout(timer)
  }, [arrivesAt])
  return arrivesAt !== null && reached === arrivesAt ? outcome : null
}

/**
 * What the players read during the journey: the roll to make, then how it went. Neither covers the
 * party, which is not in the middle where the map ends.
 */
export function TravelLayer({
  travel,
  levels,
  picture,
  view,
}: {
  travel: LiveTravel | null
  /** What the players see of the difficulties; null = nothing. */
  levels: MapSnapshot['levels']
  picture: MapSize
  view: MapView
}) {
  const { t } = useTranslation()
  const arrival = useArrival(travel)
  const placed = placeMap(STAGE, picture, view)
  const place = travel && travelPlace(travel)
  const party = place && {
    x: placed.left + (place.x / picture.width) * placed.width,
    y: placed.top + (place.y / picture.height) * placed.height,
  }
  const banner = arrival && {
    text: t(`travel.banner.${arrival}`),
    place: party!.y > LOW_SIDE ? 'top-[250px]' : 'bottom-[90px]',
  }
  return (
    <div role="status" className="pointer-events-none absolute inset-0 text-white">
      <AnimatePresence mode="wait">
        {travel?.phase === 'rolling' && (
          <RollWindow
            key={`roll-${travel.day}`}
            travel={travel}
            levels={levels}
            onLeft={party!.x > RIGHT_SIDE}
          />
        )}
        {travel && banner && (
          <motion.div
            key={`${arrival}-${travel.day}`}
            data-testid="travel-outcome"
            data-outcome={arrival}
            className="absolute inset-0"
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
          >
            {arrival === 'danger' && <Danger {...banner} party={party!} />}
            {arrival === 'discovery' && <Discovery {...banner} />}
            {arrival === 'none' && <Quiet {...banner} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
