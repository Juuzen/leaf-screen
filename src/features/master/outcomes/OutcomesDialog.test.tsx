import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { DEFAULT_OUTCOMES } from '@/domain'

import { renderMaster } from '../renderMaster.test-utils'

const ogg = (name: string) => new File([name], name, { type: 'audio/ogg' })

async function open() {
  const user = userEvent.setup()
  renderMaster('/master/encounters')
  await user.click(await screen.findByRole('button', { name: 'Esiti' }))
  const dialog = await screen.findByRole('dialog', { name: 'Esiti di battaglia' })
  const card = (name: string) => within(within(dialog).getByRole('region', { name }))
  return { user, dialog, card }
}
const victory = async () => (await library.getShowDefaults()).outcomes.victory

describe('The outcomes of every battle', () => {
  beforeEach(async () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
      this.dispatchEvent(new Event('close'))
    }
    await Promise.all([library.db.settings.clear(), library.db.assets.clear()])
  })

  it('each has its words and its time', async () => {
    const { user, card } = await open()
    const text = card('Vittoria').getByLabelText('Testo del banner')
    expect(text).toHaveAttribute('placeholder', 'Vittoria!')
    await user.type(text, 'Trionfo!')
    await user.selectOptions(card('Vittoria').getByLabelText('Durata'), '20 s')
    await waitFor(async () =>
      expect(await victory()).toMatchObject({ text: 'Trionfo!', seconds: 20 }),
    )
    expect((await library.getShowDefaults()).outcomes.defeat).toEqual(DEFAULT_OUTCOMES.defeat)

    await user.clear(text)
    await waitFor(async () => expect(await victory()).toMatchObject({ text: '', seconds: 20 }))
  })

  it('victory and defeat may come by themselves, after a time of their own', async () => {
    const { user, card } = await open()
    const auto = card('Vittoria').getByRole('switch', { name: /Termina da sola/ })
    expect(auto).toBeChecked()
    await user.selectOptions(card('Vittoria').getByLabelText('Banner dopo'), 'Subito')
    await waitFor(async () => expect(await victory()).toMatchObject({ delaySeconds: 0 }))

    await user.click(auto)
    expect(card('Vittoria').queryByLabelText('Banner dopo')).not.toBeInTheDocument()
    expect(card('Vittoria').getByText('Il banner lo mostri tu.')).toBeInTheDocument()
    await waitFor(async () =>
      expect(await victory()).toMatchObject({ auto: false, delaySeconds: 0 }),
    )
    expect(card('Sconfitta').getByRole('switch', { name: /Termina da sola/ })).toBeChecked()
    expect(card('Fuga').queryByRole('switch')).not.toBeInTheDocument()
  })

  it('closed right after typing, keeps the last words', async () => {
    const { user, dialog, card } = await open()
    await user.type(card('Fuga').getByLabelText('Testo del banner'), 'Ritirata!')
    await user.click(within(dialog).getByRole('button', { name: 'Chiudi' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(async () =>
      expect((await library.getShowDefaults()).outcomes.flee.text).toBe('Ritirata!'),
    )
  })

  it('victory and defeat have music, the others do not', async () => {
    const fanfare = await library.addAsset({
      name: 'Fanfara',
      blob: ogg('fanfara.ogg'),
      role: 'music',
    })
    const { user, card } = await open()
    const music = async () => (await library.getSoundSettings()).outcomes
    const loop = card('Vittoria').getByRole('switch', { name: 'In loop' })
    expect(loop).toBeDisabled()
    await user.click(card('Vittoria').getByRole('button', { name: /Musica.*libreria/ }))
    await user.click(await screen.findByRole('button', { name: 'Fanfara' }))
    await user.click(loop)
    await waitFor(async () =>
      expect((await music()).victory).toEqual({ assetId: fanfare.id, loop: true }),
    )
    expect((await music()).defeat.assetId).toBeNull()

    expect(card('Sconfitta').getByRole('group', { name: 'Musica' })).toBeInTheDocument()
    expect(card('Fuga').queryByRole('group', { name: 'Musica' })).not.toBeInTheDocument()
    expect(card('Personalizzato').queryByRole('group', { name: 'Musica' })).not.toBeInTheDocument()
  })
})
