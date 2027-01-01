import { z } from 'zod'

export const MAX_CLOCK_NAME = 60
export const MAX_CLOCK_DESCRIPTION = 500
export const MIN_CLOCK_TOTAL = 2
export const MAX_CLOCK_TOTAL = 24
/** Most slices a pie is drawn with: a longer clock has more pies. */
export const MAX_SLICES = 8

const clockBase = {
  id: z.string().min(1),
  name: z.string().trim().min(1).max(MAX_CLOCK_NAME),
  description: z.string().trim().max(MAX_CLOCK_DESCRIPTION),
  total: z.int().min(MIN_CLOCK_TOTAL).max(MAX_CLOCK_TOTAL),
  done: z.int().min(0),
}
const isWithinTotal = (c: { done: number; total: number }) => c.done <= c.total

/** Successes adding up to something that happens in the story. */
export const ClockSchema = z
  .object({
    ...clockBase,
    /** The scene or encounter it belongs to, and leaves with; null = the whole campaign. */
    sceneId: z.string().min(1).nullable(),
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .refine(isWithinTotal, { message: 'more successes than the clock holds' })
export type Clock = z.infer<typeof ClockSchema>
export type NewClock = Omit<Clock, 'id' | 'createdAt' | 'updatedAt'>

/** What the players may know of a clock. */
export const LiveClockSchema = z.object(clockBase).refine(isWithinTotal)
export type LiveClock = z.infer<typeof LiveClockSchema>

export const liveClock = ({ id, name, description, total, done }: Clock): LiveClock => ({
  id,
  name,
  description,
  total,
  done,
})

export const isClockComplete = (c: { done: number; total: number }) => c.done >= c.total

export const clampSuccesses = (done: number, total: number) => Math.min(Math.max(done, 0), total)

/**
 * The slices of each pie of a clock: full pies of eight, then what is left. A pie of one slice
 * would read as a dot, so the last full pie lends it one (9 = 7 + 2).
 */
export function splitPies(total: number): number[] {
  const full = Math.floor(total / MAX_SLICES)
  const rest = total % MAX_SLICES
  if (rest === 1 && full > 0)
    return [...Array<number>(full - 1).fill(MAX_SLICES), MAX_SLICES - 1, 2]
  return [...Array<number>(full).fill(MAX_SLICES), ...(rest > 0 ? [rest] : [])]
}

/** A change of a clock the players are told about. */
export const ClockNoticeSchema = z.object({
  /** Tells a notice from the next, even of the same clock. */
  key: z.int().min(0),
  /** Grows with every change: the notice stays up again from there. */
  seq: z.int().min(0),
  clock: LiveClockSchema,
  /** The successes it had before. */
  was: z.int().min(0),
})
export type ClockNotice = z.infer<typeof ClockNoticeSchema>

/** The clocks on the player screen. */
export const LiveClocksSchema = z.object({
  /** Those the players may see now: the campaign's and those of what is on air. */
  list: z.array(LiveClockSchema),
  /** The window the GM opened: every clock, or one with its description. null = closed. */
  window: z.object({ clockId: z.string().min(1).nullable() }).nullable(),
  /** The first is on screen, the others wait for their turn. */
  notices: z.array(ClockNoticeSchema),
  /** Changes told so far: numbers the notices. */
  seq: z.int().min(0),
})
export type LiveClocks = z.infer<typeof LiveClocksSchema>

export const NO_CLOCKS: LiveClocks = { list: [], window: null, notices: [], seq: 0 }

/** How long a notice stays up; a completed clock needs the time to celebrate. */
export const NOTICE_SECONDS = 4
export const COMPLETED_NOTICE_SECONDS = 5.5
export const noticeSeconds = ({ clock }: ClockNotice) =>
  isClockComplete(clock) ? COMPLETED_NOTICE_SECONDS : NOTICE_SECONDS

const isShown = ({ window, list }: LiveClocks, id: string) =>
  window !== null &&
  (window.clockId === null || window.clockId === id) &&
  list.some((c) => c.id === id)

/**
 * The clocks of the library that concern what is on air. A completed one is the GM's business
 * alone, but if the players see it now it stays until the window closes.
 */
export function syncClocks(state: LiveClocks, clocks: readonly LiveClock[]): LiveClocks {
  const seen = new Set(state.window ? state.list.map((c) => c.id) : [])
  const list = clocks.filter((c) => !isClockComplete(c) || seen.has(c.id))
  const { window } = state
  const gone =
    window !== null &&
    (list.length === 0 || (window.clockId !== null && !list.some((c) => c.id === window.clockId)))
  if (!gone && JSON.stringify(list) === JSON.stringify(state.list)) return state
  return { ...state, list, window: gone ? null : window }
}

/** Opens the window on every clock (null) or on one; what it shows needs no notice. */
export function openClocks(state: LiveClocks, clockId: string | null): LiveClocks {
  const found = clockId === null ? state.list.length > 0 : state.list.some((c) => c.id === clockId)
  if (!found) return state
  const next = { ...state, window: { clockId } }
  return { ...next, notices: state.notices.filter((n) => !isShown(next, n.clock.id)) }
}

export function closeClocks(state: LiveClocks): LiveClocks {
  if (!state.window) return state
  return { ...state, window: null, list: state.list.filter((c) => !isClockComplete(c)) }
}

/**
 * A clock gained or lost successes. The open window shows it by itself; otherwise a notice does:
 * the one of the same clock is brought up to date, another waits for the one on screen.
 */
export function changeClock(state: LiveClocks, clock: LiveClock, was: number): LiveClocks {
  const list = state.list.map((c) => (c.id === clock.id ? clock : c))
  if (isShown(state, clock.id)) return { ...state, list }
  const { notices } = state
  const seq = state.seq + 1
  const at = notices.findIndex((n) => n.clock.id === clock.id)
  if (at === -1) {
    return { ...state, list, seq, notices: [...notices, { key: seq, seq, clock, was }] }
  }
  const next = notices.map((n, i) => (i === at ? { ...n, seq, clock } : n))
  // Still waiting, and back to where it was: nothing to tell any more.
  return { ...state, list, seq, notices: next.filter((n, i) => i === 0 || n.clock.done !== n.was) }
}

/** The notice on screen has been up long enough. */
export const nextNotice = (state: LiveClocks): LiveClocks =>
  state.notices.length > 0 ? { ...state, notices: state.notices.slice(1) } : state
