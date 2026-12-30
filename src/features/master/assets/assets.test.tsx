import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { library } from '@/app/library/library'
import { goLive } from '@/app/show/liveScene'
import { battleStore, showStore } from '@/app/store'
import {
  DEFAULT_PAUSES,
  NO_AUDIO,
  singleTrack,
  createEmptyBattle,
  createNarrativeScene,
  createUnit,
  NO_OWN_OUTCOMES,
} from '@/domain'

import { renderMaster } from '../renderMaster.test-utils'

// jsdom cannot decode media: sizes and lengths stay unknown.
vi.mock('./probeMedia', () => ({
  probeMedia: async () => ({ width: null, height: null, durationMs: 1600 }),
}))

const goblin = createUnit({ id: 'gob', kind: 'enemy', name: 'Goblin', maxHp: 20 })
const png = (name: string) => new File([new Uint8Array(8)], name, { type: 'image/png' })
const ogg = (name: string) => new File([new Uint8Array(8)], name, { type: 'audio/ogg' })

describe('asset library', () => {
  beforeEach(async () => {
    localStorage.clear()
    battleStore.setState({ battle: createEmptyBattle(), lastError: null })
    await Promise.all(library.db.tables.map((table) => table.clear()))
  })

  it('uploads a sprite from the sheet: it goes to the library and can be reused', async () => {
    await library.saveUnit(goblin)
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })
    const sprite = within(editor).getByRole('group', { name: 'Sprite' })

    await user.upload(within(sprite).getByLabelText('Sprite: Carica'), png('goblin-idle.png'))
    expect(await within(sprite).findByText('goblin-idle')).toBeInTheDocument()
    await waitFor(async () => {
      const [asset] = await library.listAssets('art')
      expect(asset).toMatchObject({ name: 'goblin-idle', kind: 'image', role: 'art' })
      expect((await library.getUnits(['gob'])).get('gob')?.spriteAssetId).toBe(asset?.id)
    })

    // The same file is offered for the portrait.
    const portrait = within(editor).getByRole('group', { name: 'Ritratto' })
    await user.click(
      within(portrait).getByRole('button', { name: 'Ritratto: scegli dalla libreria' }),
    )
    await user.click(await screen.findByRole('button', { name: 'goblin-idle' }))
    await waitFor(async () => {
      const unit = (await library.getUnits(['gob'])).get('gob')
      expect(unit?.portraitAssetId).toBe(unit?.spriteAssetId)
    })
  })

  it('refuses a file that does not fit, and says what is expected', async () => {
    await library.saveUnit(goblin)
    const user = userEvent.setup({ applyAccept: false })
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })
    const sprite = within(editor).getByRole('group', { name: 'Sprite' })
    await user.upload(within(sprite).getByLabelText('Sprite: Carica'), ogg('battle.ogg'))
    expect(await within(sprite).findByRole('alert')).toHaveTextContent(/servono immagini/)
    expect(await library.listAssets()).toEqual([])
  })

  it('assigns system sounds in the Audio section', async () => {
    const boom = await library.addAsset({ name: 'Boom', blob: ogg('boom.ogg'), role: 'sfx' })
    const user = userEvent.setup()
    renderMaster('/master/audio')
    const ko = await screen.findByRole('group', { name: 'KO' })
    await user.click(within(ko).getByRole('button', { name: 'KO: scegli dalla libreria' }))
    await user.click(await screen.findByRole('button', { name: 'Boom' }))
    await waitFor(async () => expect((await library.getSoundSettings()).system.ko).toBe(boom.id))
    await waitFor(() => expect(within(ko).getByTestId('asset-name')).toHaveTextContent('Boom'))
  })

  it('deletes a file after confirming, saying where it was used', async () => {
    const theme = await library.addAsset({ name: 'Tema', blob: ogg('tema.ogg'), role: 'music' })
    await library.saveScene({
      id: 'porto',
      kind: 'battle',
      fadeSeconds: null,
      outcomes: NO_OWN_OUTCOMES,
      areaId: 'area',
      order: 0,
      name: 'Porto',
      partyUnitIds: [],
      enemies: [],
      backgroundAssetId: null,
      audio: singleTrack(theme.id),
      intro: null,
      effects: [],
      transition: null,
      layout: {},
      updatedAt: 0,
    })
    const user = userEvent.setup()
    renderMaster('/master/audio')
    const row = await screen.findByRole('listitem', { name: 'Tema' })
    await user.click(within(row).getByRole('button', { name: 'Elimina Tema' }))
    expect(await within(row).findByText(/Usato in 1 punto/)).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Conferma: elimina' }))
    await waitFor(async () => expect(await library.listAssets()).toEqual([]))
    expect((await library.listEncounters())[0]?.audio).toEqual(NO_AUDIO)
  })
})

describe('tracks of the library', () => {
  it('sets what a track is for and how it plays', async () => {
    await library.db.assets.clear()
    const wind = await library.addAsset({ name: 'Vento', blob: ogg('v.ogg'), role: 'music' })
    const user = userEvent.setup()
    renderMaster('/master/audio')
    const shelf = await screen.findByRole('region', { name: 'Musiche' })
    const row = await within(shelf).findByRole('listitem', { name: 'Vento' })
    await user.click(within(row).getByRole('button', { name: 'Impostazioni di Vento' }))
    await user.type(within(row).getByLabelText('Inizio (s)'), '{Backspace}4.5')
    await user.type(within(row).getByLabelText('Etichette'), 'notte, mare,{Enter}')
    await user.click(within(row).getByRole('switch', { name: 'Usala come suono ambientale' }))
    await waitFor(async () =>
      expect((await library.getAsset(wind.id))?.track).toMatchObject({
        music: true,
        ambient: true,
        loopStart: 4.5,
        tags: ['notte', 'mare'],
      }),
    )
    const ambient = screen.getByRole('region', { name: 'Suoni ambientali' })
    expect(await within(ambient).findByRole('listitem', { name: 'Vento' })).toBeInTheDocument()
  })
})

describe('live audio', () => {
  beforeEach(async () => {
    localStorage.clear()
    battleStore.setState({ battle: createEmptyBattle(), lastError: null })
    await library.db.assets.clear()
  })

  it('switches the sounds of the scene on and off, adjusts them, and mutes', async () => {
    const theme = await library.addAsset({ name: 'Tema', blob: ogg('tema.ogg'), role: 'music' })
    await library.addAsset({ name: 'Altro tema', blob: ogg('altro.ogg'), role: 'music' })
    const track = { music: false, ambient: true }
    const file = { name: 'Pioggia', blob: ogg('p.ogg'), role: 'music', track } as const
    const rain = await library.addAsset(file)
    const link = { assetId: rain.id, settings: {}, pauses: null }
    await library.addScene(
      {
        ...createNarrativeScene('molo', 'Molo'),
        audio: {
          ...singleTrack(theme.id),
          // The same sound twice, each with its own settings.
          ambient: [
            { ...link, id: 'r1' },
            { ...link, id: 'r2', settings: { volume: 30 } },
          ],
        },
      },
      null,
    )
    await goLive('molo')
    const user = userEvent.setup()
    renderMaster('/master/battle')
    await user.click(await screen.findByRole('button', { name: 'Mixer' }))
    const panel = await screen.findByRole('dialog', { name: 'Mixer' })
    const playing = () => showStore.getState().show.audio

    // Only what the scene has: nothing to add, nothing to save.
    const music = within(panel).getByRole('region', { name: 'Musica' })
    const pick = await within(music).findByRole('button', { name: 'Tema' })
    expect(within(panel).queryByText('Altro tema')).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /Aggiungi|Salva/ })).not.toBeInTheDocument()

    fireEvent.change(within(music).getByLabelText('Volume'), { target: { value: '20' } })
    expect(playing().music?.volume).toBe(20)
    await user.click(pick)
    expect(playing().music).toBeNull()
    await user.click(pick)
    expect(playing().music).toMatchObject({ assetId: theme.id, linkId: 'music' })

    const ambient = within(panel).getByRole('region', { name: 'Suoni ambientali' })
    const [first, second] = within(ambient).getAllByRole('listitem', { name: 'Pioggia' })
    await user.click(within(second!).getByRole('switch', { name: 'A intervalli casuali' }))
    expect(playing().ambient.map((a) => a.pauses)).toEqual([null, DEFAULT_PAUSES])
    await user.click(within(second!).getByRole('switch', { name: 'Pioggia' }))
    expect(playing().ambient.map((a) => a.linkId)).toEqual(['r1'])
    expect(within(second!).queryByLabelText('Volume')).not.toBeInTheDocument()
    // Back on, it sounds as the scene says.
    await user.click(within(second!).getByRole('switch', { name: 'Pioggia' }))
    expect(playing().ambient).toMatchObject([
      { linkId: 'r1' },
      { linkId: 'r2', volume: 30, pauses: null },
    ])
    await user.click(within(first!).getByRole('switch', { name: 'Pioggia' }))
    expect(playing().ambient.map((a) => a.linkId)).toEqual(['r2'])

    fireEvent.change(within(panel).getByRole('slider', { name: 'Musica' }), {
      target: { value: '35' },
    })
    fireEvent.change(within(panel).getByRole('slider', { name: 'Ambientali' }), {
      target: { value: '45' },
    })
    expect(battleStore.getState().battle.presentation.audio).toMatchObject({
      musicVolume: 35,
      ambientVolume: 45,
    })

    await user.click(screen.getByRole('button', { name: 'Silenzia' }))
    expect(battleStore.getState().battle.presentation.audio.muted).toBe(true)
    expect(screen.getByRole('button', { name: 'Silenzia' })).toHaveAttribute('aria-pressed', 'true')
  })
})
