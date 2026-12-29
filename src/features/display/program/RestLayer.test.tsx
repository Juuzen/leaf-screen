import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import {
  applyShowCommand,
  createEmptyBattle,
  createEmptyShow,
  type LiveRest,
  type ShowState,
} from '@/domain'

import { ProgramScreen } from './ProgramScreen'

const rest = (patch: Partial<LiveRest> = {}): LiveRest => ({
  startedAt: Date.now(),
  endsAt: Date.now() + 60_000,
  message: false,
  fade: {
    assetId: 'lullaby',
    volume: 100,
    durationSeconds: 60,
    inSeconds: 0.1,
    outSeconds: 0.1,
  },
  ...patch,
})
const start = (r: LiveRest) => applyShowCommand(createEmptyShow(), { type: 'START_REST', rest: r })

function renderShow(show: ShowState) {
  const ui = (s: ShowState) => <ProgramScreen battle={createEmptyBattle()} show={s} />
  const { rerender } = render(ui(show))
  return (s: ShowState) => rerender(ui(s))
}

describe('the rest of the party on the player screen', () => {
  it('without the fade, is a message over the scene until it is over', async () => {
    const show = start(rest({ message: true, fade: null }))
    const update = renderShow(show)
    expect(screen.getByRole('status')).toHaveTextContent('Il party ha riposato')
    expect(screen.queryByTestId('rest-black')).not.toBeInTheDocument()

    update(applyShowCommand(show, { type: 'END_REST' }))
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
  })

  it('with the fade, goes to black and back', async () => {
    const update = renderShow(createEmptyShow())
    const show = start(rest())
    update(show)
    const black = screen.getByTestId('rest-black')
    expect(Number(black.style.opacity)).toBeLessThan(0.5)
    await waitFor(() => expect(black.style.opacity).toBe('1'))
    expect(screen.queryByText('Il party ha riposato')).not.toBeInTheDocument()

    update(applyShowCommand(show, { type: 'END_REST' }))
    await waitFor(() => expect(screen.queryByTestId('rest-black')).not.toBeInTheDocument())
  })

  it('writes the message on the black when asked', () => {
    renderShow(start(rest({ message: true })))
    expect(screen.getByTestId('rest-black')).toHaveTextContent('Il party ha riposato')
  })

  it('is already black on a screen opened halfway', () => {
    renderShow(start(rest({ startedAt: Date.now() - 5000 })))
    expect(screen.getByTestId('rest-black').style.opacity).toBe('1')
  })

  it('goes under the blackout', () => {
    renderShow(applyShowCommand(start(rest()), { type: 'SET_BLACKOUT', on: true }))
    expect(
      screen.getByTestId('rest-black').compareDocumentPosition(screen.getByTestId('blackout')),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })
})
