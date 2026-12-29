import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect, useState } from 'react'
import { expect, it, vi } from 'vitest'

import { Popover } from './Popover'

/** Read from the library: there a moment after the panel opens. */
function Late() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true))
    return () => clearTimeout(timer)
  }, [])
  return ready && <p>Eccomi</p>
}

it('is placed again when its content arrives late', async () => {
  const watched: Element[] = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = (element: Element) => watched.push(element)
      disconnect() {}
    },
  )
  render(
    <Popover label="Fuori" trigger="Fuori">
      <Late />
    </Popover>,
  )
  await userEvent.setup().click(screen.getByRole('button', { name: 'Fuori' }))
  const late = await screen.findByText('Eccomi')
  expect(watched.some((element) => element.contains(late))).toBe(true)
  vi.unstubAllGlobals()
})

it('Escape closes the innermost popover, one at a time', async () => {
  const user = userEvent.setup()
  render(
    <Popover label="Fuori" trigger="Fuori">
      <Popover label="Dentro" trigger="Dentro">
        <button type="button">Scegli</button>
      </Popover>
    </Popover>,
  )
  await user.click(screen.getByRole('button', { name: 'Fuori' }))
  await user.click(screen.getByRole('button', { name: 'Dentro' }))

  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Dentro' })).not.toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: 'Fuori' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Dentro' })).toHaveFocus()

  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Fuori' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Fuori' })).toHaveFocus()
})
