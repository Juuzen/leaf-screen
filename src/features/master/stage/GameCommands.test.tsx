import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore, showStore } from '@/app/store'
import {
  createEmptyBattle,
  createEmptyShow,
  createNarrativeScene,
  createUnit,
  DEFAULT_REST,
  DEFAULT_SHOW_DEFAULTS,
  type RestSettings,
} from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'

import { renderMaster } from '../renderMaster.test-utils'
import { useRegia } from './regiaStore'

const lyra = createUnit({
  id: 'lyra',
  kind: 'party',
  name: 'Lyra',
  maxHp: 40,
  hp: 12,
  maxMp: 30,
  mp: 3,
})
const saved = async () => (await library.getShowDefaults()).rest
const save = (rest: Partial<RestSettings>) =>
  library.saveShowDefaults({ ...DEFAULT_SHOW_DEFAULTS, rest: { ...DEFAULT_REST, ...rest } })
const addMusic = async (durationMs: number | null) => {
  const blob = new Blob(['x'], { type: 'audio/ogg' })
  return (await library.addAsset({ name: 'Ninna nanna', blob, role: 'music', durationMs })).id
}
const show = () => showStore.getState().show
const hp = async () => (await library.getUnits(['lyra'])).get('lyra')?.hp

const commands = () => screen.findByRole('region', { name: 'Comandi di gioco' })
const restButton = async () => within(await commands()).findByRole('button', { name: /^Riposo/ })
/** Enabled once the party has been read. */
const pressRest = async (user: ReturnType<typeof userEvent.setup>) => {
  const button = await restButton()
  await waitFor(() => expect(button).toBeEnabled())
  await user.click(button)
  return screen.getByRole('alertdialog', { name: 'Far riposare il party?' })
}

beforeEach(async () => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
  localStorage.clear()
  battleStore.setState({ battle: createEmptyBattle(), lastError: null })
  showStore.setState({ show: createEmptyShow() })
  useRegia.setState({ areaId: null, sceneId: null })
  const { db } = library
  await Promise.all(
    [db.areas, db.scenes, db.units, db.settings, db.assets, db.assetBlobs].map((t) => t.clear()),
  )
  await library.saveUnit(lyra)
  const porto = await library.createArea('Porto')
  await library.addScene(createNarrativeScene('molo', 'Molo'), porto.id)
})

describe('Riposo', () => {
  it('asks first: cancelled, nothing changes', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const dialog = await pressRest(user)
    expect(dialog).toHaveTextContent('per 5 s il messaggio «Il party ha riposato»')
    await user.click(within(dialog).getByRole('button', { name: 'Annulla' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await hp()).toBe(12)
    expect(show().rest).toBeNull()
  })

  it('confirmed, heals the party, tells the players and counts down', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const dialog = await pressRest(user)
    await user.click(within(dialog).getByRole('button', { name: 'Riposo' }))
    await waitFor(() => expect(show().rest).toMatchObject({ message: true, fade: null }))
    expect(await hp()).toBe(40)
    expect(await restButton()).toBeDisabled()
    expect(await restButton()).toHaveTextContent(/Riposo: [45] s/)
    // Only a message: the scenes can still go on air, and take its place.
    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(show().live?.sceneId).toBe('molo'))
    expect(show().rest).toBeNull()
    expect(await restButton()).toBeEnabled()
  })

  it('on black, holds back what goes on air, and says it is resting', async () => {
    await save({ fade: true, musicAssetId: await addMusic(60_000) })
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const dialog = await pressRest(user)
    await waitFor(() => expect(dialog).toHaveTextContent('finché suona «Ninna nanna» (1:00)'))
    await user.click(within(dialog).getByRole('button', { name: 'Riposo' }))
    expect(await screen.findByRole('button', { name: 'Riposo in corso' })).toBeDisabled()
    const onAir = screen.getByRole('region', { name: /^In onda\s*Riposo$/ })
    expect(await within(onAir).findByText('Ninna nanna')).toBeInTheDocument()

    act(() => void showStore.getState().dispatch({ type: 'END_REST' }))
    expect(screen.getByRole('button', { name: /^Manda in onda/ })).toBeEnabled()
  })

  it.each([
    ['no music', null, 'Con la dissolvenza serve una musica'],
    ['a music of unknown length', 'x', 'Non si conosce la durata di «Ninna nanna»'],
  ])('cannot fade with %s', async (_, music, reason) => {
    await save({ fade: true, musicAssetId: music && (await addMusic(null)) })
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const dialog = await pressRest(user)
    await waitFor(() => expect(dialog).toHaveTextContent(reason))
    expect(within(dialog).getByRole('button', { name: 'Riposo' })).toBeDisabled()
  })

  it('needs a party, and no battle', async () => {
    renderMaster('/master/stage')
    await waitFor(async () => expect(await restButton()).toBeEnabled())
    act(() => void battleStore.getState().dispatch(startEncounterCommand()))
    expect(await restButton()).toBeDisabled()
    expect(await restButton()).toHaveAttribute('title', 'Finisci prima la battaglia.')
    act(() => void battleStore.getState().dispatch({ type: 'END_ENCOUNTER' }))
    await act(() => library.db.units.clear())
    await waitFor(async () => expect(await restButton()).toBeDisabled())
    expect(await restButton()).toHaveAttribute('title', 'Non c’è nessuno nel party.')
  })
})

describe('the settings of the rest', () => {
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(
      within(await commands()).getByRole('button', { name: 'Impostazioni del riposo' }),
    )
    return screen.getByRole('dialog', { name: 'Impostazioni del riposo' })
  }

  it('without the fade are only the length of the message', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const panel = await open(user)
    await user.selectOptions(await within(panel).findByLabelText('Durata del messaggio'), '10')
    await waitFor(async () =>
      expect(await saved()).toEqual({ ...DEFAULT_REST, messageSeconds: 10 }),
    )
    expect(within(panel).queryByText('Musica del riposo')).not.toBeInTheDocument()
  })

  it('with the fade are its music, its times and whether to show the message', async () => {
    const music = await addMusic(60_000)
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const panel = await open(user)
    await user.click(await within(panel).findByRole('switch', { name: /^Dissolvenza/ }))
    await user.selectOptions(await within(panel).findByLabelText('Dissolvenza in entrata'), '5')
    await waitFor(async () => expect((await saved()).fadeInSeconds).toBe(5))
    await user.selectOptions(within(panel).getByLabelText('Dissolvenza in uscita'), '8')
    await waitFor(async () => expect((await saved()).fadeOutSeconds).toBe(8))
    await user.click(within(panel).getByRole('switch', { name: /sul nero$/ }))
    await waitFor(async () => expect((await saved()).showMessage).toBe(true))
    await user.click(
      within(panel).getByRole('button', { name: 'Musica del riposo: scegli dalla libreria' }),
    )
    await user.click(await screen.findByRole('button', { name: 'Ninna nanna' }))
    await waitFor(async () =>
      expect(await saved()).toEqual({
        ...DEFAULT_REST,
        fade: true,
        musicAssetId: music,
        fadeInSeconds: 5,
        fadeOutSeconds: 8,
        showMessage: true,
      }),
    )
    expect(within(panel).queryByLabelText('Durata del messaggio')).not.toBeInTheDocument()
  })
})
