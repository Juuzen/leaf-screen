import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Slider } from './fields'

const fillOf = (min: number, max: number, value: number) => {
  const { unmount } = render(
    <Slider label="Level" min={min} max={max} value={value} onChange={() => {}} />,
  )
  const { style } = screen.getByRole('slider', { name: 'Level' })
  const fill = [style.getPropertyValue('--from'), style.getPropertyValue('--to')]
  unmount()
  return fill
}

describe('Slider', () => {
  it('fills from the start up to the value', () => {
    expect(fillOf(0, 200, 50)).toEqual(['0%', '25%'])
    expect(fillOf(10, 110, 60)).toEqual(['0%', '50%'])
  })

  it('fills from zero, either way, when the range has negative values', () => {
    expect(fillOf(-100, 100, 50)).toEqual(['50%', '75%'])
    expect(fillOf(-100, 100, -50)).toEqual(['25%', '50%'])
  })
})
