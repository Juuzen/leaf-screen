import { AnimatePresence, motion } from 'motion/react'
import { useTranslation } from 'react-i18next'

import {
  isClockComplete,
  splitPies,
  type ClockNotice,
  type LiveClock,
  type LiveClocks,
} from '@/domain'

import { HUD_FREE_LEFT, studyTop } from '../hud/hudLayout'
import { STAGE_WIDTH } from '../stage/stageScale'
import { clockGrid, MAX_SHOWN, pieSize } from './clockGrid'
import { ClockPies } from './ClockPies'

/** Between the columns of the battle, where the study window goes; the same outside a battle. */
const LEFT = HUD_FREE_LEFT + 40
const WIDTH = STAGE_WIDTH - 2 * LEFT
/** Top of a notice with no battle on; in one it stays under the turns and the action's banner. */
const NOTICE_TOP = 40
/** The notice comes in, then its slice moves. */
export const NOTICE_DELAY = 0.45

const FADE = { duration: 0.22, ease: 'easeOut' } as const

/** "3 / 6", or that it is complete. */
function Progress({ clock, className }: { clock: LiveClock; className: string }) {
  const { t } = useTranslation()
  return (
    <span className={`leading-none font-bold tabular-nums ${className}`}>
      {isClockComplete(clock) ? t('clocks.completedNow') : `${clock.done} / ${clock.total}`}
    </span>
  )
}

function Overview({ clocks }: { clocks: LiveClock[] }) {
  const { t } = useTranslation()
  const grid = clockGrid(clocks.length)
  const more = clocks.length - MAX_SHOWN
  return (
    <>
      <ul
        className="grid gap-x-5 gap-y-7 pt-3 pb-2"
        style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}
      >
        {clocks.slice(0, MAX_SHOWN).map((clock) => (
          <li key={clock.id} className="flex flex-col items-center gap-2 text-center">
            <span className="flex items-center" style={{ height: grid.size }}>
              <ClockPies {...clock} size={pieSize(grid, clock.total)} />
            </span>
            <span className={`font-display font-bold text-balance ${grid.name}`}>{clock.name}</span>
            <Progress clock={clock} className="text-[24px]" />
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-center text-[24px]">{t('clocks.more', { count: more })}</p>}
    </>
  )
}

/** One clock, the only place where the players read its description. */
function Detail({ clock }: { clock: LiveClock }) {
  const single = splitPies(clock.total).length === 1
  return (
    <div className={`flex items-center gap-x-12 gap-y-7 px-3 py-4 ${single ? '' : 'flex-col'}`}>
      <ClockPies {...clock} size={single ? 324 : 228} />
      <div className={`flex min-w-0 flex-col gap-5 ${single ? 'flex-1' : 'w-full items-center'}`}>
        <Progress clock={clock} className="text-[52px]" />
        {clock.description && (
          <p className="max-h-[368px] overflow-hidden text-[28px] leading-[1.35] wrap-break-word whitespace-pre-line">
            {clock.description}
          </p>
        )}
      </div>
    </div>
  )
}

/** Every clock in progress, or one of them, when the GM opens the window. */
function ClocksWindow({ clocks: { list, window }, top }: { clocks: LiveClocks; top: number }) {
  const { t } = useTranslation()
  const detail = window?.clockId ? list.find((c) => c.id === window.clockId) : null
  const title = detail ? detail.name : t('clocks.title')
  return (
    <AnimatePresence>
      {window && (
        <motion.section
          // From one clock to all of them, or to another, the window changes in place.
          key="clocks"
          aria-label={title}
          className="jrpg-window absolute! flex h-auto! flex-col gap-4 px-8!"
          style={{ top, left: LEFT, width: WIDTH }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={FADE}
        >
          <h2 className="border-b border-white/25 pb-3 font-display text-5xl font-bold tracking-wide">
            {title}
          </h2>
          {detail ? <Detail key={detail.id} clock={detail} /> : <Overview clocks={list} />}
        </motion.section>
      )}
    </AnimatePresence>
  )
}

/** A clock changed while the window was closed: it shows for a moment, moving. */
function Notice({ notice, top }: { notice: ClockNotice; top: number }) {
  const { clock, was, key, seq } = notice
  return (
    <motion.div
      role="status"
      className="absolute inset-x-0 flex justify-center"
      style={{ top }}
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={FADE}
    >
      <div
        className="jrpg-window flex h-auto! items-center gap-8 px-10!"
        style={{ maxWidth: WIDTH }}
      >
        <ClockPies
          {...clock}
          from={was}
          size={splitPies(clock.total).length > 2 ? 132 : 156}
          // Already up, and changed again: at once.
          delay={seq === key ? NOTICE_DELAY : 0}
        />
        <span className="flex min-w-0 flex-col gap-3">
          <span className="line-clamp-2 font-display text-4xl font-bold">{clock.name}</span>
          <Progress clock={clock} className="text-[32px]" />
        </span>
      </div>
    </motion.div>
  )
}

type Props = {
  clocks: LiveClocks
  /** Something covers the screen: the notices wait. */
  covered: boolean
  inBattle: boolean
  /** Whether the battle shows its turns. */
  tracked: boolean
}

/** The clocks over whatever is on air, or over the black when nothing is. */
export function ClockLayer({ clocks, covered, inBattle, tracked }: Props) {
  const top = studyTop(inBattle && tracked)
  const notice = covered ? undefined : clocks.notices[0]
  return (
    <>
      {/* Lower for one clock: a notice about another has room above it. */}
      <ClocksWindow clocks={clocks} top={!inBattle && clocks.window?.clockId ? top + 120 : top} />
      <AnimatePresence mode="wait">
        {notice && <Notice key={notice.key} notice={notice} top={inBattle ? top : NOTICE_TOP} />}
      </AnimatePresence>
    </>
  )
}
