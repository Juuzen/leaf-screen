import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeAll, expect, it } from 'vitest'

import { AssetResolverProvider } from '@/app/assets/AssetResolverProvider'
import { DEFAULT_FRAMING, type Framing } from '@/domain'

import { FramingEditor } from './FramingEditor'

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
})

const sameId = (id: string) => id
let current: Framing

function Harness() {
  const [framing, setFraming] = useState({ ...DEFAULT_FRAMING, x: 300, y: 200, scale: 1.2 })
  return (
    <AssetResolverProvider resolver={sameId}>
      <FramingEditor
        sceneName="Molo"
        media={{ assetId: 'sea.png', videoAudio: false, framing }}
        onChange={(next) => {
          current = next
          setFraming(next)
        }}
      />
    </AssetResolverProvider>
  )
}

it('centres, fits, shows the grid and keeps the screen covered', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByRole('button', { name: 'Inquadra' }))
  const button = (name: string) => screen.getByRole('button', { name })

  expect(button('Adatta allo schermo')).toBeDisabled() // its size is not known yet
  const img = document.querySelector('img')!
  Object.defineProperties(img, { naturalWidth: { value: 1000 }, naturalHeight: { value: 1000 } })
  fireEvent.load(img)

  await user.click(button('Centra'))
  expect(current).toMatchObject({ x: 0, y: 0, scale: 1.2 })
  await user.click(button('Adatta allo schermo'))
  expect(current).toMatchObject({ x: 0, y: 0, scale: 0.563 })

  await user.click(button('Griglia'))
  expect(screen.getByTestId('framing-grid')).toBeInTheDocument()
  await user.click(button('Griglia'))
  expect(screen.queryByTestId('framing-grid')).not.toBeInTheDocument()

  const pad = screen.getByRole('application')
  pad.focus()
  await user.keyboard('{ArrowRight}')
  expect(current).toMatchObject({ x: 5, scale: 0.563 }) // free to leave the screen uncovered

  await user.click(screen.getByRole('switch', { name: /Copri sempre lo schermo/ }))
  expect(current.scale).toBe(1)
  expect(current.x).toBeCloseTo(0)
  pad.focus()
  await user.keyboard('{ArrowRight}{ArrowDown}')
  expect(current.x).toBeCloseTo(0) // a square has room only up and down
  expect(current.y).toBeCloseTo(5)
})
