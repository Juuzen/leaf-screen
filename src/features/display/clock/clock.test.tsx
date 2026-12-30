import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
  applyShowCommand,
  createEmptyBattle,
  createEmptyShow,
  type LiveClock,
  type ShowCommand,
  type ShowState,
} from '@/domain'
import { CLOCK_SHAPES, DEFAULT_THEME, STYLES } from '@/shared/theme/theme'
import { setTheme } from '@/shared/theme/themeStore'

import { ProgramScreen } from '../program/ProgramScreen'
import { clockGrid, MAX_SHOWN, pieSize } from './clockGrid'
import { ClockPies } from './ClockPies'
import { completionDelay } from './clockSound'
import { drawPixelPie, pixelGrid } from './pixelPie'

const clock = (id: string, done = 0, total = 6): LiveClock => ({
  id,
  name: id,
  description: `Descrizione di ${id}`,
  total,
  done,
})
const run = (show: ShowState, ...commands: ShowCommand[]) =>
  commands.reduce((s, c) => applyShowCommand(s, c), show)
const sync = (...clocks: LiveClock[]): ShowCommand => ({ type: 'SYNC_CLOCKS', clocks })
const changed = (c: LiveClock, was: number): ShowCommand => ({
  type: 'CLOCK_CHANGED',
  clock: c,
  was,
})
const black: ShowCommand = { type: 'SET_BLACKOUT', on: true }

const count = (selector: string) => document.querySelectorAll(selector).length

afterEach(() => setTheme(DEFAULT_THEME))

describe('ClockPies', () => {
  const pies = (done: number, total = 9) => <ClockPies total={total} done={done} size={132} />

  it('draws every slice in as many pies as they take', () => {
    render(pies(8))
    expect(screen.getByRole('img', { name: '8 successi su 9' })).toBeInTheDocument()
    expect(count('.clock-pie')).toBe(2)
    expect(count('.clock-empty')).toBe(9)
    expect(count('.clock-full')).toBe(8)
    expect(count('.clock-grow')).toBe(0)
  })

  it('moves only the slices that change', () => {
    const { rerender } = render(pies(5))
    rerender(pies(7))
    expect(count('.clock-grow')).toBe(2)
    rerender(pies(6))
    expect(count('.clock-grow')).toBe(0)
    expect(count('.clock-shrink')).toBe(1)
  })

  it('celebrates when it completes, not when it is found complete', () => {
    const { rerender } = render(pies(9))
    expect(count('[data-celebrates]')).toBe(0)
    rerender(pies(8))
    rerender(pies(9))
    expect(count('[data-celebrates]')).toBe(1)
  })

  it('does not move when the clock is made longer', () => {
    const { rerender } = render(pies(5, 6))
    rerender(pies(5, 8))
    expect(count('.clock-grow, .clock-shrink')).toBe(0)
  })

  it('has its number only as a ring', () => {
    const { rerender } = render(
      <ClockPies total={6} done={4} size={132} look={{ shape: 'ring' }} />,
    )
    expect(document.querySelector('.clock-number')).toHaveTextContent('4')
    rerender(<ClockPies total={6} done={4} size={132} look={{ shape: 'pie' }} />)
    expect(document.querySelector('.clock-number')).toBeNull()
  })
})

describe('drawPixelPie', () => {
  const squares = (path: string) => path.split('M').length - 1
  const all = STYLES.flatMap((style) =>
    CLOCK_SHAPES.flatMap((shape) => [26, 51, 78, 132, 324].map((size) => ({ style, shape, size }))),
  )

  it.each(all)('gives every slice its room: $style, $shape, $size', ({ style, shape, size }) => {
    for (let slices = 2; slices <= 8; slices++) {
      const rooms = drawPixelPie(style, shape, slices, size).slices.map((s) => squares(s.all))
      expect(Math.min(...rooms)).toBeGreaterThan(0)
      expect(Math.max(...rooms) / Math.min(...rooms)).toBeLessThanOrEqual(2)
    }
  })

  it('is made of whole squares', () => {
    for (const style of STYLES) {
      const { cells, size } = pixelGrid(style, 132)
      expect(size / cells).toBe(3)
    }
  })
})

describe('clockGrid', () => {
  it('has room for every clock it shows', () => {
    for (let n = 1; n <= MAX_SHOWN; n++) {
      const grid = clockGrid(n)
      expect(grid.columns * grid.columns).toBeGreaterThanOrEqual(n)
      const column = (1120 - 62 - 20 * (grid.columns - 1)) / grid.columns
      for (const total of [8, 16, 24]) {
        const { size } = pixelGrid('steampunk', pieSize(grid, total))
        expect((total / 8) * size + (total / 8 - 1) * 12).toBeLessThanOrEqual(column)
      }
    }
  })
})

describe('the clocks on the player screen', () => {
  const screenOf = (show: ShowState) => <ProgramScreen battle={createEmptyBattle()} show={show} />

  it('shows them all with nothing on air, without descriptions', () => {
    const show = run(createEmptyShow(), sync(clock('a', 1), clock('b')), {
      type: 'SHOW_CLOCKS',
      clockId: null,
    })
    render(screenOf(show))
    const window = screen.getByRole('region', { name: 'Orologi' })
    expect(within(window).getAllByRole('listitem')).toHaveLength(2)
    expect(window).toHaveTextContent('1 / 6')
    expect(window).not.toHaveTextContent('Descrizione')
  })

  it('shows the description of one', () => {
    const show = run(createEmptyShow(), sync(clock('a', 1), clock('b')), {
      type: 'SHOW_CLOCKS',
      clockId: 'b',
    })
    render(screenOf(show))
    expect(screen.getByRole('region', { name: 'b' })).toHaveTextContent('Descrizione di b')
  })

  it('tells of a change, but not under the black screen', () => {
    const show = run(createEmptyShow(), sync(clock('a', 0)), changed(clock('a', 1), 0))
    const { rerender } = render(screenOf(run(show, black)))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    rerender(screenOf(show))
    expect(screen.getByRole('status')).toHaveTextContent('a1 / 6')
    expect(count('.clock-grow')).toBe(1)
  })
})

describe('completionDelay', () => {
  const start = run(createEmptyShow(), sync(clock('a', 5), clock('b')))

  it('hears a clock completed in a notice, once', () => {
    const done = run(start, changed(clock('a', 6), 5))
    expect(completionDelay(start, done)).toBeGreaterThan(0)
    expect(completionDelay(done, run(done, sync(clock('b'))))).toBeNull()
    expect(completionDelay(null, done)).toBeNull()
  })

  it('hears a waiting notice only when its turn comes', () => {
    const first = run(start, changed(clock('b', 1), 0))
    const queued = run(first, changed(clock('a', 6), 5))
    expect(completionDelay(first, queued)).toBeNull()
    expect(completionDelay(queued, run(queued, { type: 'NEXT_CLOCK_NOTICE' }))).toBeGreaterThan(0)
  })

  it('waits for the black screen to lift', () => {
    const covered = run(start, black, changed(clock('a', 6), 5))
    expect(completionDelay(start, covered)).toBeNull()
    expect(
      completionDelay(covered, run(covered, { type: 'SET_BLACKOUT', on: false })),
    ).not.toBeNull()
  })

  it('hears a clock completed in the open window, and nothing for one step', () => {
    const open = run(start, { type: 'SHOW_CLOCKS', clockId: null })
    expect(completionDelay(open, run(open, changed(clock('a', 6), 5)))).toBeGreaterThan(0)
    expect(completionDelay(open, run(open, changed(clock('b', 1), 0)))).toBeNull()
    expect(completionDelay(start, run(start, changed(clock('b', 1), 0)))).toBeNull()
  })
})
