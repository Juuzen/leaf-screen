import { describe, expect, it } from 'vitest'

import {
  changeClock,
  ClockSchema,
  closeClocks,
  nextNotice,
  NO_CLOCKS,
  openClocks,
  splitPies,
  syncClocks,
  type LiveClock,
} from './clock'
import { applyShowCommand, createEmptyShow, ShowStateSchema } from './show'

const clock = (id: string, done = 0, total = 6): LiveClock => ({
  id,
  name: id,
  description: '',
  total,
  done,
})
const withClocks = (...clocks: LiveClock[]) => syncClocks(NO_CLOCKS, clocks)

describe('splitPies', () => {
  it.each([
    [2, [2]],
    [8, [8]],
    [9, [7, 2]],
    [10, [8, 2]],
    [16, [8, 8]],
    [17, [8, 7, 2]],
    [24, [8, 8, 8]],
  ])('%i', (total, pies) => expect(splitPies(total)).toEqual(pies))

  it('never has a pie of one slice, nor of more than eight', () => {
    for (let total = 2; total <= 24; total++) {
      const pies = splitPies(total)
      expect(pies.reduce((a, b) => a + b)).toBe(total)
      expect(pies.every((n) => n >= 2 && n <= 8)).toBe(true)
    }
  })
})

describe('ClockSchema', () => {
  const row = { ...clock('a'), sceneId: null, createdAt: 0, updatedAt: 0 }
  it('wants 2 to 24 successes, and no more reached than that', () => {
    expect(ClockSchema.safeParse(row).success).toBe(true)
    expect(ClockSchema.safeParse({ ...row, total: 1 }).success).toBe(false)
    expect(ClockSchema.safeParse({ ...row, total: 25 }).success).toBe(false)
    expect(ClockSchema.safeParse({ ...row, done: 7 }).success).toBe(false)
    expect(ClockSchema.safeParse({ ...row, name: ' ' }).success).toBe(false)
  })
})

describe('the clocks window', () => {
  it('leaves completed clocks to the GM', () => {
    expect(withClocks(clock('a', 6), clock('b', 1)).list.map((c) => c.id)).toEqual(['b'])
  })

  it('keeps a clock that completes while the players look, until it closes', () => {
    const open = openClocks(withClocks(clock('a', 5), clock('b')), null)
    const done = syncClocks(open, [clock('a', 6), clock('b')])
    expect(done.list).toHaveLength(2)
    expect(closeClocks(done).list.map((c) => c.id)).toEqual(['b'])
  })

  it('closes when what it shows is gone', () => {
    const detail = openClocks(withClocks(clock('a'), clock('b')), 'a')
    expect(syncClocks(detail, [clock('b')]).window).toBeNull()
    expect(syncClocks(openClocks(detail, null), []).window).toBeNull()
  })

  it('does not open on nothing', () => {
    expect(openClocks(NO_CLOCKS, null)).toBe(NO_CLOCKS)
    expect(openClocks(withClocks(clock('a')), 'x').window).toBeNull()
  })

  it('is the same object when nothing changes', () => {
    const state = withClocks(clock('a'))
    expect(syncClocks(state, [clock('a')])).toBe(state)
    expect(closeClocks(state)).toBe(state)
    expect(nextNotice(state)).toBe(state)
  })
})

describe('notices', () => {
  it('queue up for different clocks', () => {
    let state = withClocks(clock('a'), clock('b'))
    state = changeClock(state, clock('a', 1), 0)
    state = changeClock(state, clock('b', 1), 0)
    expect(state.notices.map((n) => n.clock.id)).toEqual(['a', 'b'])
    expect(nextNotice(state).notices.map((n) => n.clock.id)).toEqual(['b'])
  })

  it('bring the one of the same clock up to date', () => {
    let state = changeClock(withClocks(clock('a')), clock('a', 1), 0)
    const [first] = state.notices
    state = changeClock(state, clock('a', 2), 1)
    expect(state.notices).toHaveLength(1)
    expect(state.notices[0]).toMatchObject({ key: first!.key, was: 0, clock: { done: 2 } })
    expect(state.notices[0]!.seq).toBeGreaterThan(first!.seq)
  })

  it('drop a waiting one that is back to where it was', () => {
    let state = changeClock(withClocks(clock('a'), clock('b')), clock('a', 1), 0)
    state = changeClock(state, clock('b', 1), 0)
    state = changeClock(state, clock('b', 0), 1)
    expect(state.notices.map((n) => n.clock.id)).toEqual(['a'])
  })

  it('are not needed for what the window shows', () => {
    const state = withClocks(clock('a'), clock('b'))
    expect(changeClock(openClocks(state, null), clock('a', 1), 0)).toMatchObject({
      notices: [],
      list: [{ done: 1 }, { done: 0 }],
    })
    expect(changeClock(openClocks(state, 'b'), clock('a', 1), 0).notices).toHaveLength(1)
  })
})

describe('the clocks on air', () => {
  const run = (...commands: Parameters<typeof applyShowCommand>[1][]) =>
    commands.reduce((s, c) => applyShowCommand(s, c), createEmptyShow())
  const open = run(
    { type: 'SYNC_CLOCKS', clocks: [clock('a')] },
    { type: 'SHOW_CLOCKS', clockId: null },
  )

  it('open with nothing else on air', () => {
    expect(open.live).toBeNull()
    expect(open.clocks.window).toEqual({ clockId: null })
  })

  it('close when a battle comes or goes, and wait under a rest', () => {
    const battle = applyShowCommand(open, { type: 'ENTER_BATTLE' })
    expect(battle.clocks.window).toBeNull()
    const again = applyShowCommand(battle, { type: 'SHOW_CLOCKS', clockId: 'a' })
    expect(applyShowCommand(again, { type: 'EXIT_BATTLE' }).clocks.window).toBeNull()
  })

  it('reads a screen saved before the clocks existed', () => {
    const { clocks: _, ...old } = createEmptyShow()
    expect(ShowStateSchema.parse(old).clocks).toEqual(NO_CLOCKS)
  })
})
