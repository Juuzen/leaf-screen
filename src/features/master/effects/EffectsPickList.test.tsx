import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { library } from '@/app/library/library'
import type { SceneEffect } from '@/domain'

import { EffectsPickList } from './EffectsPickList'
import { moveItems } from './moveItems'

// jsdom cannot decode media: sizes and lengths stay unknown.
vi.mock('../assets/probeMedia', () => ({
  probeMedia: async () => ({ width: null, height: null, durationMs: null }),
}))

describe('moveItems', () => {
  const move = (chosen: string, to: Parameters<typeof moveItems>[2]) =>
    moveItems([...'abcde'], new Set(chosen), to).join('')

  it('moves the chosen ones together, and stops at the ends', () => {
    expect(move('ce', 'up')).toBe('acbed')
    expect(move('ab', 'up')).toBe('abcde')
    expect(move('bc', 'down')).toBe('adbce')
    expect(move('de', 'down')).toBe('abcde')
    expect(move('bd', 'top')).toBe('bdace')
    expect(move('bd', 'bottom')).toBe('acebd')
  })
})

describe('EffectsPickList', () => {
  let current: SceneEffect[]

  function Harness({ initial }: { initial: SceneEffect[] }) {
    const [effects, setEffects] = useState(initial)
    return (
      <EffectsPickList
        effects={effects}
        onChange={(next) => {
          current = next
          setEffects(next)
        }}
      />
    )
  }
  const available = () => screen.getByRole('listbox', { name: 'Effetti disponibili' })
  const chosen = () => screen.getByRole('listbox', { name: /Effetti attivi/ })
  const names = () =>
    within(chosen())
      .queryAllByRole('option')
      .map((o) => o.textContent)
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

  beforeAll(() => {
    URL.createObjectURL = () => 'blob:effect'
    URL.revokeObjectURL = () => {}
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
      this.dispatchEvent(new Event('close'))
    }
  })
  beforeEach(() => library.db.assets.clear())

  it('lists the effects by kind, then the videos of the library, without those on', async () => {
    await library.addAsset({
      name: 'Fumo',
      blob: new Blob(['x'], { type: 'video/webm' }),
      role: 'overlay',
    })
    render(<Harness initial={[{ effect: 'fx:rain', opacity: 100 }]} />)
    const videos = await within(available()).findByRole('group', { name: 'I tuoi video' })
    expect(within(videos).getByRole('option', { name: 'Fumo' })).toBeInTheDocument()
    expect(
      within(available())
        .getAllByRole('group')
        .map((g) => g.getAttribute('label')),
    ).toEqual(['Meteo', 'Natura', 'Fuoco', 'Luce e cielo', 'I tuoi video'])
    expect(within(available()).queryByRole('option', { name: 'Pioggia' })).toBeNull()
  })

  it('adds, orders from the front, sets the opacity and removes', async () => {
    render(<Harness initial={[{ effect: 'fx:rain', opacity: 60 }]} />)
    expect(screen.getByRole('button', { name: 'Aggiungi alla scena' })).toBeDisabled()
    await userEvent.selectOptions(available(), ['fx:fog', 'fx:dust'])
    await press('Aggiungi alla scena')
    expect(names()).toEqual(['1. Pioggia · 60%', '2. Nebbia', '3. Polvere'])
    // Stored back to front, as they are drawn.
    expect(current.map((e) => e.effect)).toEqual(['fx:dust', 'fx:fog', 'fx:rain'])

    await userEvent.deselectOptions(chosen(), 'fx:fog')
    expect(screen.getByRole('slider', { name: /Polvere/ })).toHaveValue('100')
    await press('Porta in primo piano')
    expect(names()).toEqual(['1. Polvere', '2. Pioggia · 60%', '3. Nebbia'])
    expect(current.at(-1)?.effect).toBe('fx:dust')

    await press('Togli dalla scena')
    expect(names()).toEqual(['1. Pioggia · 60%', '2. Nebbia'])
    await press('Togli tutti')
    expect(current).toEqual([])
  })

  const upload = async (file: string) => {
    await press('Nuovo Effetto')
    const dialog = screen.getByRole('dialog', { name: "Nuovo effetto d'ambiente" })
    expect(within(dialog).getByRole('button', { name: 'Salva' })).toBeDisabled()
    await userEvent.upload(
      dialog.querySelector<HTMLInputElement>('input[type=file]')!,
      new File(['x'], file, { type: 'video/webm' }),
    )
    return dialog
  }

  it('uploads an effect under a name of its own, to the scene and the library', async () => {
    render(<Harness initial={[]} />)
    const dialog = await upload('smoke_01.webm')
    const preview = within(dialog).getByLabelText('Anteprima')
    expect(preview).toHaveAttribute('src', 'blob:effect')
    expect(preview).toHaveAttribute('loop')
    const name = within(dialog).getByLabelText("Nome dell'effetto")
    expect(name).toHaveValue('smoke_01')
    await userEvent.clear(name)
    await userEvent.type(name, 'Fumo denso')
    await press('Salva')
    await waitFor(() => expect(names()).toEqual(['1. Fumo denso']))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await library.db.assets.toArray()).toMatchObject([
      { name: 'Fumo denso', role: 'overlay' },
    ])
  })
})
