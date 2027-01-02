import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore, showStore } from '@/app/store'
import {
  BLOCKED_CELL,
  createDefaultSoundSettings,
  createEmptyBattle,
  createEmptyShow,
  createMapText,
  createNarrativeScene,
  createTextOverlay,
  createWorldMap,
  WHOLE_MAP,
  withPicture,
  type NarrativeScene,
  type NewWorldMap,
} from '@/domain'
import { startEncounterCommand } from '@/domain/encounter.test-utils'

import { fakeDialogs, renderMaster } from '../renderMaster.test-utils'
import { useMapStage } from '../stage/mapStage'
import { useRegia } from '../stage/regiaStore'

const show = () => showStore.getState().show
/** Every element is as large as the picture: a point of the window is a point of the map. */
const SIZE = { width: 1000, height: 1000 }
const addMap = (patch: Partial<NewWorldMap> = {}) => {
  const base = createWorldMap('Terre note')
  const land = withPicture(base, { assetId: 'terre.png', ...SIZE })
  return library.addMap({
    ...base,
    ...land,
    grid: { ...land.grid, shape: 'square', size: 100 },
    ...patch,
  })
}
const pad = () => screen.findByRole('application', { name: 'Mappa: Terre note' })
const at = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, button: 0 })

beforeEach(async () => {
  fakeDialogs()
  HTMLElement.prototype.setPointerCapture = () => {}
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, SIZE.width, SIZE.height),
  )
  localStorage.clear()
  battleStore.setState({ battle: createEmptyBattle(), lastError: null })
  showStore.setState({ show: createEmptyShow() })
  useRegia.setState({ areaId: null, sceneId: null, mapId: null })
  useMapStage.setState({
    view: WHOLE_MAP,
    follow: true,
    showGrid: true,
    showLevels: true,
    showTexts: true,
    showFog: true,
    placing: false,
  })
  await Promise.all([
    library.db.maps.clear(),
    library.db.scenes.clear(),
    library.db.areas.clear(),
    library.db.settings.clear(),
  ])
})
afterEach(() => vi.restoreAllMocks())

describe('the maps section', () => {
  it('creates a map, which cannot go on air without a picture, and deletes it', async () => {
    const user = userEvent.setup()
    renderMaster('/master/maps')
    await user.click(await screen.findByRole('button', { name: 'Nuova mappa' }))
    expect(await screen.findByLabelText('Nome')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Manda in onda' })).toBeDisabled()
    await user.clear(screen.getByLabelText('Nome'))
    expect(screen.getByText('Dai un nome alla mappa.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Nome'), 'Terre note')
    await user.type(screen.getByLabelText('Descrizione'), 'Oltre il mare')
    await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Mappe' }))

    await screen.findByRole('link', { name: /Terre note/ })
    expect(await library.listMaps()).toMatchObject([{ description: 'Oltre il mare' }])
    await user.click(screen.getByRole('button', { name: 'Azioni per Terre note' }))
    await user.click(screen.getByRole('menuitem', { name: 'Elimina' }))
    await user.click(within(screen.getByRole('alertdialog')).getByText('Elimina'))
    await waitFor(async () => expect(await library.listMaps()).toEqual([]))
  })
})

describe('the editor of a map', () => {
  it('has a fog of its own, and cells marked by hand', async () => {
    const user = userEvent.setup()
    const map = await addMap({ visited: { '8,8': true } })
    const saved = async () => (await library.getMap(map.id))!
    renderMaster(`/master/maps/${map.id}`)
    const surface = await pad()
    await user.click(screen.getByRole('tab', { name: 'Nebbia' }))
    expect(screen.getByText(/Il party non è su questa mappa/)).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: /^Nebbia per i giocatori/ }))
    await user.click(screen.getByRole('button', { name: 'Tenebre' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Visibile intorno al party' }), {
      target: { value: '3' },
    })
    await waitFor(async () =>
      expect(await saved()).toMatchObject({ showFog: true, fog: { style: 'dark', clear: 3 } }),
    )

    fireEvent.pointerDown(surface, at(50, 50))
    fireEvent.pointerMove(surface, at(250, 50))
    fireEvent.pointerUp(surface, at(250, 50))
    await user.click(screen.getByRole('button', { name: /^Coperta/ }))
    fireEvent.pointerDown(surface, at(150, 50))
    fireEvent.pointerUp(surface, at(150, 50))
    await user.click(screen.getByRole('button', { name: /^Segue il party/ }))
    fireEvent.pointerDown(surface, at(250, 50))
    fireEvent.pointerUp(surface, at(250, 50))
    await user.click(screen.getByRole('button', { name: 'Dimentica' }))
    await waitFor(async () =>
      expect(await saved()).toMatchObject({ marks: { '0,0': 'open', '1,0': 'closed' } }),
    )
    expect((await saved()).marks['2,0']).toBeUndefined()
    await waitFor(async () => expect((await saved()).visited).toEqual({}))
    expect((await saved()).cells).toEqual({})
  })

  it('paints every cell a stroke crosses, and none with the other buttons', async () => {
    const user = userEvent.setup()
    const map = await addMap()
    renderMaster(`/master/maps/${map.id}`)
    const surface = await pad()
    await user.click(await screen.findByRole('button', { name: /^Alto\s*d12/ }))
    fireEvent.pointerDown(surface, at(50, 50))
    fireEvent.pointerMove(surface, at(350, 50))
    // Beyond the edge of the map there is nothing to paint.
    fireEvent.pointerMove(surface, at(350, -400))
    fireEvent.pointerUp(surface, at(350, -400))
    fireEvent.pointerMove(surface, at(850, 850))
    fireEvent.pointerDown(surface, { ...at(850, 850), button: 2 })
    fireEvent.pointerMove(surface, at(950, 850))
    fireEvent.pointerUp(surface, at(950, 850))
    const cells = { '0,0': 3, '1,0': 3, '2,0': 3, '3,0': 3 }
    await waitFor(async () => expect((await library.getMap(map.id))?.cells).toEqual(cells))
    expect(screen.getByRole('button', { name: /^Alto\s*d12\s*4 celle/ })).toBeInTheDocument()
  })

  it('trying other grids and coming back loses nothing', async () => {
    const user = userEvent.setup()
    const cells = { '2,3': 4, '7,7': BLOCKED_CELL }
    const map = await addMap({ cells })
    renderMaster(`/master/maps/${map.id}`)
    await user.click(await screen.findByRole('tab', { name: 'Griglia' }))
    const size = screen.getByRole('spinbutton', { name: 'Grandezza della cella (px)' })
    await user.clear(size)
    await user.type(size, '400')
    expect(screen.getByText(/^9 celle\. /)).toBeInTheDocument()
    await user.clear(size)
    await user.type(size, '100')
    await waitFor(async () => {
      expect(await library.getMap(map.id)).toMatchObject({ cells, grid: { size: 100 } })
    })
  })

  it('colours the lowest level only when asked', async () => {
    const user = userEvent.setup()
    const map = await addMap()
    renderMaster(`/master/maps/${map.id}`)
    await user.click(await screen.findByRole('button', { name: /^Minimo/ }))
    expect(screen.queryByLabelText('Colore')).toBeNull()
    await user.click(screen.getByRole('switch', { name: /Colora le celle/ }))
    fireEvent.change(screen.getByLabelText('Colore'), { target: { value: '#00ff00' } })
    await waitFor(async () => {
      const saved = await library.getMap(map.id)
      expect(saved).toMatchObject({ tintLowest: true })
      expect(saved!.tints[0]!.color).toBe('#00ff00')
    })
  })
})

describe('the texts of a map in the editor', () => {
  const openTexts = async () => {
    const user = userEvent.setup()
    const map = await addMap()
    renderMaster(`/master/maps/${map.id}`)
    await user.click(await screen.findByRole('tab', { name: 'Testi' }))
    return { user, texts: async () => (await library.getMap(map.id))!.texts }
  }

  it('adds them in the middle of the view, writes them, hides them and deletes them', async () => {
    const { user, texts } = await openTexts()
    await user.click(screen.getByRole('button', { name: 'Aggiungi testo' }))
    const words = screen.getByLabelText('Testo')
    await user.clear(words)
    await user.type(words, 'Mare di Ponente')
    const panel = within(screen.getByRole('tabpanel'))
    fireEvent.change(panel.getByLabelText('Colore'), { target: { value: '#aaddff' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Curvatura' }), { target: { value: '45' } })
    await user.click(screen.getByRole('button', { name: 'Contorno' }))
    expect(screen.queryByLabelText('Colore contorno')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Aggiungi testo' }))
    await user.click(screen.getByRole('button', { name: 'I giocatori vedono: Nuovo testo' }))
    const look = { x: 500, y: 500, color: '#aaddff', outline: false }
    await waitFor(async () =>
      expect(await texts()).toMatchObject([
        { ...look, text: 'Mare di Ponente', curve: 45, visible: true },
        { ...look, text: 'Nuovo testo', curve: 0, visible: false },
      ]),
    )
    await user.click(screen.getByRole('button', { name: 'Elimina: Nuovo testo' }))
    // The one before it is chosen.
    expect(screen.getByLabelText('Testo')).toHaveValue('Mare di Ponente')
    await waitFor(async () => expect(await texts()).toHaveLength(1))
  })

  it('moves them by dragging, and with the arrows, never off the map', async () => {
    const { user, texts } = await openTexts()
    await user.click(screen.getByRole('button', { name: 'Aggiungi testo' }))
    const surface = await pad()
    const handle = within(surface).getByRole('button', { name: /^Testo: Nuovo testo/ })
    // Taken a little off its middle, it does not jump there.
    fireEvent.pointerDown(handle, at(510, 505))
    fireEvent.pointerMove(surface, at(210, 305))
    fireEvent.pointerUp(surface, at(210, 305))
    fireEvent.pointerMove(surface, at(900, 900))
    await waitFor(async () => expect(await texts()).toMatchObject([{ x: 200, y: 300 }]))
    fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true })
    fireEvent.keyDown(handle, { key: 'ArrowUp' })
    await waitFor(async () => expect(await texts()).toMatchObject([{ x: 210, y: 299 }]))
    fireEvent.pointerDown(handle, at(210, 299))
    fireEvent.pointerMove(surface, at(-400, 299))
    fireEvent.pointerUp(surface, at(-400, 299))
    await waitFor(async () => expect(await texts()).toMatchObject([{ x: 0, y: 299 }]))
  })
})

describe('the party on the maps', () => {
  const place = async () => (await library.getWorldParty()).place

  it('goes on the clicked cell, even on an impassable one, and off again', async () => {
    const user = userEvent.setup()
    const map = await addMap({ cells: { '2,3': BLOCKED_CELL } })
    renderMaster(`/master/maps/${map.id}`)
    await user.click(await screen.findByRole('tab', { name: 'Dettagli' }))
    expect(await screen.findByText('Il party non è su nessuna mappa')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Posiziona qui' }))
    const surface = await pad()
    // Outside the map nothing happens: it goes on waiting.
    fireEvent.pointerDown(surface, at(1200, 380))
    expect(screen.getByText('Clicca la cella in cui si trova')).toBeInTheDocument()
    // Another tab gives it up: there a press does something else.
    await user.click(screen.getByRole('tab', { name: 'Testi' }))
    await user.click(screen.getByRole('tab', { name: 'Dettagli' }))
    await user.click(screen.getByRole('button', { name: 'Posiziona qui' }))
    fireEvent.pointerDown(surface, at(210, 380))
    fireEvent.pointerUp(surface, at(210, 380))
    await waitFor(async () => expect(await place()).toEqual({ mapId: map.id, x: 250, y: 350 }))
    expect(await screen.findByText('Il party è qui')).toBeInTheDocument()
    expect(screen.getByTestId('map-party')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Togli' }))
    await waitFor(async () => expect(await place()).toBeNull())
  })

  it('leaves the map it was on, and keeps its picture on all of them', async () => {
    const user = userEvent.setup()
    const before = await addMap({ name: 'Isole' })
    await library.updateWorldParty({ place: { mapId: before.id, x: 1, y: 1 } })
    const map = await addMap()
    renderMaster('/master/stage')
    await user.click(await screen.findByRole('button', { name: /^Terre note/ }))
    expect(await screen.findByText('Il party è su Isole')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Segnaposto del party' }))
    await user.click(screen.getByRole('button', { name: 'Aeronave' }))

    await user.click(screen.getByRole('button', { name: 'Posiziona qui' }))
    await user.keyboard('{Escape}')
    expect(screen.getByText('Il party è su Isole')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Posiziona qui' }))
    fireEvent.pointerDown(await pad(), at(500, 500))
    await waitFor(async () =>
      expect(await library.getWorldParty()).toMatchObject({
        marker: 'airship',
        place: { mapId: map.id },
      }),
    )
  })

  it('another map gives up placing it', async () => {
    const user = userEvent.setup()
    await addMap()
    await addMap({ name: 'Isole' })
    renderMaster('/master/stage')
    await user.click(await screen.findByRole('button', { name: /^Terre note/ }))
    await user.click(await screen.findByRole('button', { name: 'Posiziona qui' }))
    await user.click(screen.getByRole('button', { name: /^Isole/ }))
    await waitFor(() => expect(useMapStage.getState().placing).toBe(false))
  })
})

describe('a journey from the Regia', () => {
  const travel = () => show().travel
  const begin = async () => {
    const user = userEvent.setup()
    const map = await addMap({ cells: { '4,5': 2, '3,5': BLOCKED_CELL } })
    await library.updateWorldParty({ place: { mapId: map.id, x: 550, y: 550 } })
    renderMaster('/master/stage')
    const command = await screen.findByRole('button', { name: 'Viaggio del party' })
    await waitFor(() => expect(command).toBeEnabled())
    await user.click(command)
    await waitFor(() => expect(travel()?.phase).toBe('planning'))
    return { user, map, surface: await pad() }
  }
  const outcome = (name: RegExp) =>
    within(screen.getByRole('group', { name: 'Esito del Tiro di Viaggio' })).getByRole('button', {
      name,
    })
  // In jsdom the picture is as large as the window, wherever the map has moved.
  const choose = (surface: HTMLElement) => {
    fireEvent.pointerDown(surface, at(450, 550))
    fireEvent.pointerMove(surface, at(350, 550))
    fireEvent.pointerUp(surface, at(350, 550))
  }

  it('needs the party on a map', async () => {
    renderMaster('/master/stage')
    await addMap()
    expect(await screen.findByText('Il party non è su nessuna mappa.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Viaggio del party' })).toBeDisabled()
  })

  it('takes the cells clicked or dragged over, one beside the other', async () => {
    const { user, surface } = await begin()
    // Too far, and only by a corner: not cells to go to.
    fireEvent.pointerDown(surface, at(150, 150))
    fireEvent.pointerUp(surface, at(150, 150))
    fireEvent.pointerDown(surface, at(450, 450))
    fireEvent.pointerUp(surface, at(450, 450))
    expect(travel()?.cells).toHaveLength(1)
    choose(surface)
    expect(travel()?.cells.map((cell) => cell.x)).toEqual([550, 450, 350])
    expect(screen.getByText('Percorso di 2 giorni')).toBeInTheDocument()
    await user.keyboard('{Backspace}')
    expect(travel()?.cells).toHaveLength(2)
    // Dragged back over the last step, the path loses it.
    fireEvent.pointerDown(surface, at(350, 550))
    fireEvent.pointerMove(surface, at(450, 550))
    fireEvent.pointerUp(surface, at(450, 550))
    expect(travel()?.cells).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Ricomincia il percorso' }))
    expect(screen.getByRole('button', { name: 'Approva il viaggio' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Rinuncia' }))
    expect(travel()).toBeNull()
  })

  it('goes a day at a time, and can be stopped', async () => {
    const { user, map, surface } = await begin()
    choose(surface)
    await user.click(screen.getByRole('button', { name: 'Approva il viaggio' }))
    expect(await screen.findByRole('heading', { name: 'Giorno 1 di 2' })).toBeInTheDocument()
    const goOn = screen.getByRole('button', { name: 'Prosegui: giorno 2' })
    expect(goOn).toBeDisabled()
    await user.click(outcome(/^Pericolo/))
    await waitFor(() => expect(goOn).toBeEnabled())
    expect(screen.queryByText(/da solo/)).toBeNull()
    await user.click(outcome(/^Nessuno/))
    expect(await screen.findByText(/^Prosegue da solo tra 5 s/)).toBeInTheDocument()
    await user.click(goOn)
    await waitFor(() => expect(travel()).toMatchObject({ day: 2, outcomes: ['none'] }))

    await user.click(screen.getByRole('button', { name: 'Interrompi' }))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Interrompi il viaggio',
      }),
    )
    expect(travel()).toBeNull()
    expect((await library.getWorldParty()).place).toEqual({ mapId: map.id, x: 450, y: 550 })
    expect(show().map?.mapId).toBe(map.id)
  })

  it('waits while the map is closed, then goes on from there', async () => {
    const { user, surface } = await begin()
    choose(surface)
    await user.click(screen.getByRole('button', { name: 'Approva il viaggio' }))
    await screen.findByRole('heading', { name: 'Giorno 1 di 2' })
    await user.click(outcome(/^Scoperta/))
    await waitFor(() => expect(travel()?.phase).toBe('outcome'))
    await user.click(screen.getByRole('button', { name: /^Chiudi la mappa/ }))
    expect(screen.getByText('Viaggio in pausa')).toBeInTheDocument()
    // The party cannot be moved by hand meanwhile.
    expect(screen.queryByRole('button', { name: 'Sposta' })).toBeNull()
    await user.click(screen.getAllByRole('button', { name: 'Riprendi il viaggio' })[0]!)
    expect(await screen.findByRole('heading', { name: 'Giorno 2 di 2' })).toBeInTheDocument()
    expect(show().map).not.toBeNull()
  })

  it('has a music for a discovery and one for a danger', async () => {
    const user = userEvent.setup()
    await addMap()
    const blob = new Blob(['x'], { type: 'audio/ogg' })
    const dread = await library.addAsset({ name: 'Paura', blob, role: 'music' })
    await library.saveSoundSettings({
      ...createDefaultSoundSettings(),
      travel: {
        discovery: { assetId: null, loop: false },
        danger: { assetId: dread.id, loop: false },
      },
    })
    renderMaster('/master/stage')
    await user.click(await screen.findByRole('button', { name: 'Musiche del viaggio' }))
    const [wonder, loop] = await screen.findAllByRole('switch', { name: 'In loop' })
    expect(wonder).toBeDisabled()
    await waitFor(() => expect(loop).toBeEnabled())
    await user.click(loop!)
    await waitFor(async () =>
      expect((await library.getSoundSettings()).travel.danger).toEqual({
        assetId: dread.id,
        loop: true,
      }),
    )
    expect(await library.assetUsage(dread.id)).toBe(1)
  })
})

describe('the maps in the Regia', () => {
  const openRegia = async (patch: Partial<NewWorldMap> = {}) => {
    const user = userEvent.setup()
    const map = await addMap({ cells: { '1,0': 2 }, ...patch })
    const area = await library.createArea('Porto')
    const scene = createNarrativeScene('molo', 'Il molo') as NarrativeScene
    await library.addScene(
      { ...scene, texts: [{ ...createTextOverlay('t1', 'Porto di Nerea'), autoShow: true }] },
      area.id,
    )
    renderMaster('/master/stage')
    await user.dblClick(await screen.findByRole('button', { name: 'Il molo' }))
    await waitFor(() => expect(show().live?.sceneId).toBe('molo'))
    await user.click(screen.getByRole('button', { name: /^Terre note/ }))
    await pad()
    return { user, map }
  }
  const theirs = () => within(screen.getByRole('group', { name: 'Vedono i giocatori' }))

  it('opens over the scene with Enter, hides its texts, and closes on it', async () => {
    const { user, map } = await openRegia()
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(show().map?.mapId).toBe(map.id))
    expect(show().live?.sceneId).toBe('molo')
    expect(screen.getByRole('button', { name: 'In onda ora' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Testi' })).toBeDisabled()
    // T is for the texts of the scene, which are covered.
    await user.keyboard('t')
    expect(show().textVisibility).toEqual({ t1: true })

    await user.click(screen.getByRole('button', { name: /^Chiudi la mappa/ }))
    expect(show().map).toBeNull()
    expect(show().textVisibility).toEqual({ t1: true })
  })

  it('a scene under a map can be sent again: the map closes', async () => {
    const { user } = await openRegia()
    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(show().map).not.toBeNull())
    await user.click(screen.getByRole('button', { name: /^Porto/ }))
    const card = await screen.findByRole('button', { name: 'Il molo' })
    expect(card).not.toHaveAccessibleDescription(/IN ONDA/)
    await user.click(card)
    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(show().map).toBeNull())
    expect(show().mode).toBe('scene')
  })

  it('what the players see is kept in the map, and the levels bring the grid', async () => {
    const { user, map } = await openRegia()
    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(show().map).toMatchObject({ showGrid: true, levels: null }))
    await user.click(theirs().getByRole('switch', { name: 'Griglia' }))
    await waitFor(() => expect(show().map).toMatchObject({ showGrid: false }))
    await user.click(theirs().getByRole('switch', { name: /Difficoltà/ }))
    await waitFor(() => expect(show().map?.levels?.cells).toEqual({ '1,0': 2 }))
    expect(show().map).toMatchObject({ showGrid: true })
    expect(theirs().getByRole('switch', { name: /Griglia/ })).toBeDisabled()
    // The grid's own choice waits for the levels to go.
    expect(await library.getMap(map.id)).toMatchObject({ showGrid: false, showLevels: true })
  })

  it('shows each text to the players by itself, and all of them together', async () => {
    const spot = { x: 500, y: 500, sizePx: 30 }
    const secret = { ...createMapText('b', 'Covo', spot), visible: false }
    const { user } = await openRegia({ texts: [createMapText('a', 'Porto Eringio', spot), secret] })
    const names = () => show().map?.texts.map((text) => text.text)
    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(names()).toEqual(['Porto Eringio']))
    const chips = within(screen.getByRole('group', { name: 'Testi per i giocatori' }))
    await user.click(chips.getByRole('button', { name: 'Covo', pressed: false }))
    await waitFor(() => expect(names()).toEqual(['Porto Eringio', 'Covo']))
    await user.click(theirs().getByRole('switch', { name: 'Testi' }))
    await waitFor(() => expect(names()).toEqual([]))
    expect(chips.getByRole('button', { name: 'Covo' })).toBeDisabled()
  })

  it('the players follow what the GM frames, unless told not to', async () => {
    const { user } = await openRegia()
    await user.click(screen.getByRole('button', { name: 'Ingrandisci' }))
    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(show().map?.view.zoom).toBe(1.25))
    await user.click(screen.getByRole('button', { name: 'Intera' }))
    await waitFor(() => expect(show().map?.view).toEqual(WHOLE_MAP))

    const follow = screen.getByRole('switch', { name: 'I giocatori seguono la mia inquadratura' })
    await user.click(follow)
    await user.click(screen.getByRole('button', { name: 'Ingrandisci' }))
    await act(() => new Promise((resolve) => setTimeout(resolve, 150)))
    expect(show().map?.view).toEqual(WHOLE_MAP)
    await user.click(follow)
    await waitFor(() => expect(show().map?.view.zoom).toBe(1.25))
  })

  it('cannot open while a battle is on', async () => {
    await openRegia()
    act(() => battleStore.getState().dispatch(startEncounterCommand()))
    expect(screen.getByRole('button', { name: 'Battaglia in corso' })).toBeDisabled()
  })

  it('"Espandi" has the same map and commands in a dialog', async () => {
    const { user, map } = await openRegia()
    await user.click(screen.getByRole('button', { name: 'Espandi' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Terre note' }))
    await user.click(dialog.getByRole('button', { name: 'Manda in onda' }))
    await waitFor(() => expect(show().map?.mapId).toBe(map.id))
    await user.click(dialog.getByRole('button', { name: /^Chiudi la mappa/ }))
    expect(show().map).toBeNull()
    await user.click(dialog.getByRole('button', { name: 'Chiudi' }))
    expect(screen.queryByRole('dialog', { name: 'Terre note' })).toBeNull()
  })
})
