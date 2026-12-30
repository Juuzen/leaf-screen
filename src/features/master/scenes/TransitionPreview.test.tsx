import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createEmptyBattle, type Transition } from '@/domain'

import { TransitionPreview } from './TransitionPreview'

const battle = createEmptyBattle()
const preview = (transition: Transition | null, fadeSeconds = 1) => (
  <TransitionPreview battle={battle} transition={transition} fadeSeconds={fadeSeconds} />
)
const blackFor = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('TransitionPreview', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('starts still, on the battle', () => {
    render(preview('iris'))
    blackFor(1000)
    expect(screen.getByTestId('program-battle')).toBeInTheDocument()
    expect(screen.queryByTestId('program-black')).toBeNull()
    expect(screen.queryByTestId('transition')).toBeNull()
  })

  it('goes from black to the battle when another entrance is chosen', () => {
    const { rerender } = render(preview(null))
    rerender(preview('iris'))
    expect(screen.getByTestId('program-black')).toBeInTheDocument()
    expect(screen.queryByTestId('transition')).toBeNull()
    blackFor(1000)
    expect(screen.getByTestId('transition')).toBeInTheDocument()
  })

  it('plays again on request, even while playing', () => {
    render(preview('iris'))
    const again = screen.getByRole('button', { name: 'Riproduci' })
    fireEvent.click(again)
    blackFor(1000)
    const first = screen.getByTestId('transition').firstElementChild
    fireEvent.click(again)
    expect(screen.queryByTestId('transition')).toBeNull()
    blackFor(1000)
    expect(screen.getByTestId('transition').firstElementChild).not.toBe(first)
  })
})
