import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { library } from '@/app/library/library'
import { enterBattle } from '@/app/show/battleLink'
import { goLive } from '@/app/show/liveScene'
import { battleStore, showStore } from '@/app/store'
import {
  singleTrack,
  createEncounter,
  createEmptyBattle,
  createEmptyShow,
  createNarrativeScene,
  createTextOverlay,
  createUnit,
  type Area,
} from '@/domain'

import { renderMaster } from '../renderMaster.test-utils'
import { useRegia } from './regiaStore'
import { useInterruptBattle } from './sendScene'
import { WINDOW_ON } from './windowButton'

// jsdom cannot decode media; a test may hold a file back while it is being read.
const probe = vi.hoisted(() => ({ wait: Promise.resolve() }))
vi.mock('../assets/probeMedia', () => ({
  probeMedia: async () => {
    await probe.wait
    return { width: null, height: null, durationMs: null }
  },
}))

const goblin = createUnit({ id: 'gob', kind: 'enemy', name: 'Goblin', maxHp: 20 })

let porto: Area
let foresta: Area

async function seed() {
  porto = await library.createArea('Porto')
  foresta = await library.createArea('Foresta')
  await library.addScene(createNarrativeScene('molo', 'Molo'), porto.id)
  await library.addScene(createNarrativeScene('taverna', 'Taverna'), porto.id)
  const agguato = createEncounter('agguato', 'Agguato')
  if (agguato.kind === 'battle') agguato.enemies = [{ unitId: 'gob', count: 2 }]
  await library.addScene(agguato, porto.id)
  await library.addScene(createNarrativeScene('radura', 'Radura'), foresta.id)
}

const live = () => showStore.getState().show
const sceneList = () => screen.findByRole('list', { name: /^Scene di / })
const card = async (name: string) => within(await sceneList()).getByRole('button', { name })

describe('Regia', () => {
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
    useInterruptBattle.getState().close()
    await Promise.all([
      library.db.areas.clear(),
      library.db.scenes.clear(),
      library.db.units.clear(),
    ])
    await library.saveUnit(goblin)
    await seed()
  })

  it('lists the areas with their scene counts and opens the first one', async () => {
    renderMaster('/master/stage')
    const areas = await screen.findByRole('navigation', { name: 'Aree' })
    expect(await within(areas).findByRole('button', { name: /^Porto.*3 scene/ })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(within(areas).getByRole('button', { name: /^Foresta.*1 scena/ })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Porto' })).toBeInTheDocument()
    expect(within(await sceneList()).getAllByRole('listitem')).toHaveLength(3)

    await userEvent.setup().click(within(areas).getByRole('button', { name: /^Foresta/ }))
    expect(await screen.findByRole('heading', { name: 'Foresta' })).toBeInTheDocument()
    expect(await card('Radura')).toBeInTheDocument()
  })

  it('opened anew, starts from the last area something went on air from', async () => {
    await goLive('radura')
    // The app is closed and opened again: nothing on air, nothing picked.
    showStore.setState({ show: createEmptyShow() })
    renderMaster('/master/stage')
    expect(await screen.findByRole('heading', { name: 'Foresta' })).toBeInTheDocument()
    expect(await card('Radura')).toHaveAttribute('aria-current', 'true')
    expect(live().live).toBeNull()
  })

  it('opens the first area when the last one on air is gone', async () => {
    await goLive('radura')
    showStore.setState({ show: createEmptyShow() })
    await library.deleteArea(foresta.id, 'delete')
    renderMaster('/master/stage')
    expect(await screen.findByRole('heading', { name: 'Porto' })).toBeInTheDocument()
  })

  it('selecting a scene previews it; only "Manda in onda" changes the player screen', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    await user.click(await card('Taverna'))
    expect(await card('Taverna')).toHaveAttribute('aria-current', 'true')
    expect(live().live).toBeNull()

    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(live().live?.sceneId).toBe('taverna'))
    expect(live().cue).toBe(1)

    // The card on air carries the tag; the button says it is already there.
    expect(within(await sceneList()).getByText('IN ONDA')).toBeInTheDocument()
    expect(await card('Taverna')).toHaveAccessibleDescription('IN ONDA nessuna immagine')
    expect(await card('Molo')).toHaveAccessibleDescription('nessuna immagine')
    expect(screen.getByRole('button', { name: /In onda ora/ })).toBeDisabled()
    expect(await screen.findByText('Qui c’è la scena in onda')).toBeInTheDocument()
  })

  it('double click and Enter on a card send it on air', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    await user.dblClick(await card('Molo'))
    await waitFor(() => expect(live().live?.sceneId).toBe('molo'))

    ;(await card('Taverna')).focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(live().live?.sceneId).toBe('taverna'))
  })

  it('opens with a scene ready to go on air: the one after the scene on air', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    expect(await card('Molo')).toHaveAttribute('aria-current', 'true')

    // Enter on the page sends it; then the next one is ready.
    await user.keyboard('{Enter}')
    await waitFor(() => expect(live().live?.sceneId).toBe('molo'))
    expect(await card('Taverna')).toHaveAttribute('aria-current', 'true')
  })

  it('an empty area keeps "Manda in onda" in its place, disabled', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const areas = await screen.findByRole('navigation', { name: 'Aree' })
    await user.click(within(areas).getByRole('button', { name: 'Nuova' }))
    await user.type(screen.getByLabelText("Nome dell'area"), 'Città{Enter}')
    await screen.findByRole('heading', { name: 'Città' })
    const preview = screen.getByRole('region', { name: 'Anteprima' })
    expect(within(preview).getByRole('button', { name: 'Manda in onda' })).toBeDisabled()
  })

  it('arrows walk the scenes, Enter sends the selected one, B covers the screen', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    await sceneList()

    // Molo is selected to begin with.
    await user.keyboard('{ArrowDown}')
    expect(await card('Taverna')).toHaveFocus()
    expect(useRegia.getState().sceneId).toBe('taverna')
    await user.keyboard('{ArrowDown}')
    expect(await card('Agguato')).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(await card('Molo')).toHaveFocus()
    expect(useRegia.getState().sceneId).toBe('molo')

    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(live().live?.sceneId).toBe('molo'))

    await user.keyboard('b')
    expect(live().blackout.on).toBe(true)
    expect(screen.getByRole('button', { name: 'Schermo nero' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.keyboard('B')
    expect(live().blackout.on).toBe(false)
  })

  it('shortcuts stay off while typing', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const areas = await screen.findByRole('navigation', { name: 'Aree' })
    await user.click(within(areas).getByRole('button', { name: 'Nuova' }))
    await user.type(screen.getByLabelText("Nome dell'area"), 'Bosco')
    expect(live().blackout.on).toBe(false)
    expect(useRegia.getState().sceneId).toBeNull()
  })

  it('creates an area and opens it', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const areas = await screen.findByRole('navigation', { name: 'Aree' })
    await user.click(within(areas).getByRole('button', { name: 'Nuova' }))
    await user.type(screen.getByLabelText("Nome dell'area"), 'Città{Enter}')

    expect(await screen.findByRole('heading', { name: 'Città' })).toBeInTheDocument()
    expect(screen.getByText(/Nessuna scena in quest'area/)).toBeInTheDocument()
    expect((await library.listAreas()).map((a) => a.name)).toEqual(['Porto', 'Foresta', 'Città'])
  })

  it('renames an area and deletes another with its scenes', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const areas = await screen.findByRole('navigation', { name: 'Aree' })
    await user.click(await within(areas).findByRole('button', { name: 'Modifica Porto' }))
    const name = within(areas).getByLabelText("Nome dell'area")
    await user.clear(name)
    await user.type(name, 'Porto vecchio{Enter}')
    await waitFor(async () => expect((await library.getArea(porto.id))?.name).toBe('Porto vecchio'))

    await user.click(within(areas).getByRole('button', { name: 'Modifica Foresta' }))
    await user.click(within(areas).getByRole('button', { name: 'Elimina area' }))
    await user.click(within(areas).getByRole('button', { name: 'Elimina anche le scene' }))
    await waitFor(async () => expect(await library.listAreas()).toHaveLength(1))
    expect(await library.getScene('radura')).toBeUndefined()
  })

  it('keeps the scenes of a deleted area under "Senza area"', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const areas = await screen.findByRole('navigation', { name: 'Aree' })
    expect(within(areas).queryByRole('button', { name: /^Senza area/ })).not.toBeInTheDocument()
    await user.click(await within(areas).findByRole('button', { name: 'Modifica Foresta' }))
    await user.click(within(areas).getByRole('button', { name: 'Elimina area' }))
    await user.click(within(areas).getByRole('button', { name: 'Tieni le scene' }))
    await user.click(await within(areas).findByRole('button', { name: /^Senza area.*1 scena/ }))
    expect(await card('Radura')).toBeInTheDocument()
  })

  it('a new scene opens in its editor', async () => {
    const user = userEvent.setup()
    const router = renderMaster('/master/stage')
    await user.click(await screen.findByRole('button', { name: 'Nuova scena' }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/master\/scenes\/.+/))
    expect(router.state.location.search).toBe('?new=1')
    expect(await screen.findByLabelText('Nome della scena')).toHaveFocus()
    expect((await library.listScenes(porto.id)).map((s) => s.name)).toEqual([
      'Molo',
      'Taverna',
      'Agguato',
      'Nuova scena',
    ])
  })

  describe('the menu of a card', () => {
    const openMenu = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
      renderMaster('/master/stage')
      await user.click(await card(`Azioni per ${name}`))
      return screen.getByRole('menu')
    }
    const names = async (areaId: string) => (await library.listScenes(areaId)).map((s) => s.name)

    it('opens the editor', async () => {
      const user = userEvent.setup()
      const router = renderMaster('/master/stage')
      await user.click(await card('Azioni per Agguato'))
      await user.click(screen.getByRole('menuitem', { name: 'Modifica incontro' }))
      expect(router.state.location.pathname).toBe('/master/scenes/agguato')
    })

    it('moves to another area, at its end', async () => {
      const user = userEvent.setup()
      await openMenu(user, 'Molo')
      await user.click(screen.getByRole('menuitem', { name: "Sposta in un'altra area" }))
      expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Foresta'])
      await user.click(screen.getByRole('menuitem', { name: 'Foresta' }))
      await waitFor(async () => expect(await names(foresta.id)).toEqual(['Radura', 'Molo']))
      expect(await names(porto.id)).toEqual(['Taverna', 'Agguato'])
    })

    it('duplicates right after the original and selects the copy', async () => {
      const user = userEvent.setup()
      await openMenu(user, 'Molo')
      await user.click(screen.getByRole('menuitem', { name: 'Duplica scena' }))
      await waitFor(async () =>
        expect(await card('Molo (copia)')).toHaveAttribute('aria-current', 'true'),
      )
      expect(await names(porto.id)).toEqual(['Molo', 'Molo (copia)', 'Taverna', 'Agguato'])
    })

    it('deletes only once confirmed, and never touches the player screen', async () => {
      const user = userEvent.setup()
      await openMenu(user, 'Taverna')
      await user.click(screen.getByRole('menuitem', { name: 'Elimina scena' }))
      const dialog = () => screen.getByRole('alertdialog', { name: 'Eliminare «Taverna»?' })
      await user.click(within(dialog()).getByRole('button', { name: 'Annulla' }))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(await names(porto.id)).toContain('Taverna')

      // With the keyboard: up to "Elimina scena", the last one, which asks again.
      act(() => screen.getByRole('button', { name: 'Azioni per Taverna' }).focus())
      await user.keyboard('{Enter}{ArrowUp}{Enter}')
      await user.click(within(dialog()).getByRole('button', { name: 'Elimina scena' }))
      await waitFor(async () => expect(await names(porto.id)).toEqual(['Molo', 'Agguato']))
      expect(live().live).toBeNull()
    })
  })

  describe('an encounter', () => {
    const battle = () => battleStore.getState().battle
    const send = () => screen.getByRole('button', { name: /^Manda in onda/ })

    /** Molo on air, then Agguato from its preview; the GM is back in the Regia. */
    async function fight(user: ReturnType<typeof userEvent.setup>) {
      const router = renderMaster('/master/stage')
      await user.dblClick(await card('Molo'))
      await waitFor(() => expect(live().live?.sceneId).toBe('molo'))
      await user.click(await card('Agguato'))
      await user.click(send())
      await waitFor(() => expect(router.state.location.pathname).toBe('/master/battle'))
      await act(() => router.navigate('/master/stage'))
      return router
    }

    it('goes on air like a scene, and the GM to its page', async () => {
      const user = userEvent.setup()
      await fight(user)
      expect(battle().combatants.map((c) => c.name)).toEqual(['Goblin 1', 'Goblin 2'])
      expect(battle().phase).toBe('active')
      expect(live().mode).toBe('battle')
      expect(await card('Agguato')).toHaveAccessibleDescription(/^IN ONDA/)
      expect(await card('Molo')).not.toHaveAccessibleDescription(/IN ONDA/)

      // Back to the scene and again to the battle, from the on-air window: the fight goes on.
      const show = screen.getByRole('group', { name: 'Cosa mostrare' })
      const { cue } = live()
      await user.click(within(show).getByRole('button', { name: 'Battaglia' }))
      expect(live().cue).toBe(cue) // already there
      await user.click(within(show).getByRole('button', { name: 'Molo' }))
      expect(live().mode).toBe('scene')
      await user.click(within(show).getByRole('button', { name: 'Battaglia' }))
      expect(live().mode).toBe('battle')
      expect(battle().phase).toBe('active')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('goes on air with a double click, or Enter on its card', async () => {
      const user = userEvent.setup()
      const router = renderMaster('/master/stage')
      await user.dblClick(await card('Agguato'))
      await screen.findByRole('region', { name: 'Campo' })
      expect(battle().phase).toBe('active')

      act(() => {
        battleStore.getState().dispatch({ type: 'END_ENCOUNTER' })
      })
      await waitFor(() => expect(router.state.location.pathname).toBe('/master/stage'))
      ;(await card('Agguato')).focus()
      await user.keyboard('{Enter}')
      await waitFor(() => expect(battle().phase).toBe('active'))
    })

    it('a scene interrupts it only if the GM says so', async () => {
      const user = userEvent.setup()
      await fight(user)
      const ask = async () =>
        screen.findByRole('alertdialog', { name: 'Interrompere la battaglia?' })

      // From the preview; giving up changes nothing.
      await user.click(await card('Taverna'))
      await user.click(send())
      expect(await ask()).toHaveAccessibleDescription(/«Agguato».*«Taverna»/)
      const keep = within(await ask()).getByRole('button', { name: 'Continua la battaglia' })
      await user.click(keep)
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(battle().phase).toBe('active')
      expect(live().mode).toBe('battle')

      // With Enter on the card: the same question.
      ;(await card('Taverna')).focus()
      await user.keyboard('{Enter}')
      const dialog = await ask()
      expect(live().live?.sceneId).toBe('molo')
      await user.click(within(dialog).getByRole('button', { name: 'Interrompi e manda in onda' }))
      await waitFor(() => expect(live().live?.sceneId).toBe('taverna'))
      expect(live().mode).toBe('scene')
      expect(battle()).toMatchObject({ phase: 'idle', outcome: null })
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('a scene replaces an ended one with no question', async () => {
      const user = userEvent.setup()
      await fight(user)
      act(() => {
        const outcome = { kind: 'victory', text: '' } as const
        battleStore.getState().dispatch({ type: 'END_BATTLE', outcome, now: Date.now() })
      })
      await user.dblClick(await card('Taverna'))
      await waitFor(() => expect(live().live?.sceneId).toBe('taverna'))
      expect(battle().phase).toBe('idle')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
  })

  it('shows and hides the effects of the scene, and only those', async () => {
    const molo = await library.getScene('molo')
    if (molo?.kind === 'narrative') {
      await library.saveScene({
        ...molo,
        effects: [
          { effect: 'fx:rain', opacity: 70 },
          { effect: 'fx:fog', opacity: 50 },
        ],
      })
    }
    const user = userEvent.setup()
    renderMaster('/master/stage')
    await user.dblClick(await card('Molo'))
    await waitFor(() => expect(live().effects).toHaveLength(2))
    const onAir = screen.getByRole('region', { name: /^In onda/ })
    await user.click(within(onAir).getByRole('button', { name: 'Effetti di scena' }))
    const panel = await screen.findByRole('dialog', { name: 'Effetti di scena' })
    expect(
      within(panel)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Pioggia', 'Nebbia'])
    fireEvent.change(within(panel).getByRole('slider', { name: 'Nebbia' }), {
      target: { value: '30' },
    })
    const rain = within(panel).getByRole('button', { name: 'Pioggia' })
    await user.click(rain)
    expect(live().effects).toEqual([{ effect: 'fx:fog', opacity: 30 }])
    expect(rain).toHaveAttribute('aria-pressed', 'false')
    // Shown again, it goes back behind the fog, as in the scene.
    await user.click(rain)
    expect(live().effects).toEqual([
      { effect: 'fx:rain', opacity: 70 },
      { effect: 'fx:fog', opacity: 30 },
    ])
  })

  it('a scene without effects or sound has their commands off', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    await user.dblClick(await card('Molo'))
    await waitFor(() => expect(live().live?.sceneId).toBe('molo'))
    const quick = screen.getByRole('region', { name: 'Comandi rapidi' })
    expect(within(quick).getByRole('button', { name: 'Testi' })).toBeEnabled()
    expect(within(quick).getByRole('button', { name: 'Effetti di scena' })).toBeDisabled()
    const sound = within(quick).getByRole('button', { name: 'Audio' })
    expect(sound).toBeDisabled()
    // Muted from the battle: it can always be undone here.
    act(() =>
      battleStore
        .getState()
        .dispatch({ type: 'SET_PRESENTATION', changes: { audio: { muted: true } } }),
    )
    expect(sound).toBeEnabled()
  })

  describe('adding on the fly', () => {
    const ogg = (name: string) => new File([new Uint8Array(8)], name, { type: 'audio/ogg' })
    const track = { music: false, ambient: true }
    const newRain = () =>
      library.addAsset({ name: 'Pioggia', blob: ogg('p.ogg'), role: 'music', track })
    const openPanel = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(await screen.findByRole('button', { name: 'Aggiungi al volo' }))
      return screen.getByRole('dialog', { name: 'Aggiungi al volo' })
    }
    const goLiveWith = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
      await user.dblClick(await card(name))
      await waitFor(() => expect(live().live?.name).toBe(name))
    }

    beforeEach(async () => {
      probe.wait = Promise.resolve()
      await library.db.assets.clear()
    })

    it('works with nothing on air, from the keyboard too, and has nowhere to keep it', async () => {
      const theme = await library.addAsset({ name: 'Tema', blob: ogg('t.ogg'), role: 'music' })
      const user = userEvent.setup()
      renderMaster('/master/stage')
      await card('Molo')
      await user.keyboard('a')
      const panel = screen.getByRole('dialog', { name: 'Aggiungi al volo' })
      const row = await within(panel).findByRole('button', { name: 'Tema' })
      await user.click(row)
      expect(live().audio.music).toMatchObject({ assetId: theme.id, linkId: null })
      expect(row).toHaveAttribute('aria-pressed', 'true')
      const added = within(panel).getByRole('region', { name: 'Aggiunti al volo' })
      expect(within(added).getByRole('listitem', { name: 'Tema' })).toBeInTheDocument()
      expect(within(added).queryByRole('button', { name: /^Tieni/ })).not.toBeInTheDocument()
      // Pressed again, silence.
      await user.click(row)
      expect(live().audio.music).toBeNull()
      expect(added).not.toBeInTheDocument()
    })

    it('adds a sound and an effect, keeps one in the scene, and the other goes', async () => {
      await newRain()
      const user = userEvent.setup()
      renderMaster('/master/stage')
      await goLiveWith(user, 'Molo')
      const panel = await openPanel(user)
      await user.click(within(panel).getByRole('tab', { name: 'Suoni' }))
      const sounds = within(panel).getByRole('tabpanel', { name: 'Suoni' })
      await user.click(await within(sounds).findByRole('button', { name: 'Pioggia' }))
      await user.click(within(panel).getByRole('tab', { name: 'Effetti' }))
      await user.click(within(panel).getByRole('button', { name: 'Nebbia' }))
      expect(live().effects).toEqual([{ effect: 'fx:fog', opacity: 100 }])

      await user.click(within(panel).getByRole('button', { name: 'Tieni nella scena: Nebbia' }))
      expect(within(panel).getByRole('tab', { name: 'Effetti' })).toHaveFocus()
      expect(await within(panel).findByText('«Nebbia» ora fa parte di «Molo».')).toBeInTheDocument()
      // Part of the scene now: only the sound is left among the additions.
      await waitFor(() =>
        expect(
          within(within(panel).getByRole('region', { name: 'Aggiunti al volo' }))
            .getAllByRole('listitem')
            .map((row) => row.getAttribute('aria-label')),
        ).toEqual(['Pioggia']),
      )
      expect(await library.getScene('molo')).toMatchObject({
        effects: [{ effect: 'fx:fog', opacity: 100 }],
        audio: { ambient: [] },
      })

      await user.keyboard('{Escape}')
      await goLiveWith(user, 'Taverna')
      expect(live().effects).toEqual([])
      expect(live().audio.ambient).toEqual([])
      await goLiveWith(user, 'Molo')
      expect(live().effects).toEqual([{ effect: 'fx:fog', opacity: 100 }])
    })

    it('what was added is adjusted with the rest, which leaves it alone', async () => {
      await newRain()
      const molo = await library.getScene('molo')
      if (molo?.kind === 'narrative') {
        await library.saveScene({ ...molo, effects: [{ effect: 'fx:rain', opacity: 70 }] })
      }
      const user = userEvent.setup()
      renderMaster('/master/stage')
      await goLiveWith(user, 'Molo')
      const add = await openPanel(user)
      await user.click(within(add).getByRole('tab', { name: 'Effetti' }))
      await user.click(within(add).getByRole('button', { name: 'Nebbia' }))
      await user.click(within(add).getByRole('tab', { name: 'Suoni' }))
      const sounds = within(add).getByRole('tabpanel', { name: 'Suoni' })
      await user.click(await within(sounds).findByRole('button', { name: 'Pioggia' }))
      await user.keyboard('{Escape}')

      await user.click(screen.getByRole('button', { name: 'Effetti di scena' }))
      const effects = screen.getByRole('dialog', { name: 'Effetti di scena' })
      await user.click(within(effects).getByRole('button', { name: 'Pioggia' }))
      expect(live().effects).toEqual([{ effect: 'fx:fog', opacity: 100 }])
      // Hidden here, one added on the fly can still be shown again.
      const fog = within(effects).getByRole('button', { name: 'Nebbia' })
      await user.click(fog)
      expect(live().effects).toEqual([])
      await user.click(fog)
      expect(live().effects).toEqual([{ effect: 'fx:fog', opacity: 100 }])
      await user.keyboard('{Escape}')

      await user.click(screen.getByRole('button', { name: 'Audio' }))
      const sound = screen.getByRole('dialog', { name: 'Audio' })
      const rain = await within(sound).findByRole('switch', { name: 'Pioggia' })
      await user.click(rain)
      expect(live().audio.ambient).toEqual([])
      await user.click(rain)
      expect(live().audio.ambient).toMatchObject([{ linkId: null }])
    })

    it('adds to a battle, without keeping it in the encounter', async () => {
      const user = userEvent.setup()
      renderMaster('/master/stage')
      await goLiveWith(user, 'Molo')
      act(() => showStore.getState().dispatch(enterBattle(createEmptyBattle())))
      const panel = await openPanel(user)
      await user.click(within(panel).getByRole('tab', { name: 'Effetti' }))
      await user.click(within(panel).getByRole('button', { name: 'Braci' }))
      expect(live()).toMatchObject({ mode: 'battle', effects: [{ effect: 'fx:embers' }] })
      expect(within(panel).queryByRole('button', { name: /^Tieni/ })).not.toBeInTheDocument()
      await user.click(within(panel).getByRole('button', { name: 'Togli Braci' }))
      expect(live().effects).toEqual([])
    })

    it('a new file goes to the library and on air, unless the scene changed meanwhile', async () => {
      const user = userEvent.setup()
      renderMaster('/master/stage')
      await goLiveWith(user, 'Molo')
      const panel = await openPanel(user)
      const input = within(panel).getByLabelText('Aggiungi musica: Carica')
      await user.upload(input, ogg('assalto.ogg'))
      await waitFor(async () => {
        const [asset] = await library.listAssets('music')
        expect(asset?.name).toBe('assalto')
        expect(live().audio.music?.assetId).toBe(asset?.id)
      })

      let read = () => {}
      probe.wait = new Promise((resolve) => (read = resolve))
      await user.upload(input, ogg('calma.ogg'))
      act(() => showStore.getState().dispatch({ type: 'GO_LIVE', scene: live().live! }))
      await act(async () => read())
      expect(await within(panel).findByText(/«calma» è in libreria/)).toBeInTheDocument()
      expect(live().audio.music).toBeNull()
    })
  })

  it('says what the players hear, mutes, and lets the blackout take the music', async () => {
    const theme = await library.addAsset({
      name: 'Tema del porto',
      blob: new Blob(['x'], { type: 'audio/ogg' }),
      role: 'music',
    })
    const molo = await library.getScene('molo')
    if (molo?.kind === 'narrative') {
      await library.saveScene({ ...molo, audio: singleTrack(theme.id) })
    }
    const user = userEvent.setup()
    renderMaster('/master/stage')

    // The preview says what the scene will sound like, before it goes on air.
    const preview = await screen.findByRole('region', { name: 'Anteprima' })
    expect(await within(preview).findByText('Tema del porto')).toBeInTheDocument()

    const onAir = screen.getByRole('region', { name: /^In onda/ })
    expect(within(onAir).getByText('Nessuna musica')).toBeInTheDocument()
    await user.click(within(preview).getByRole('button', { name: /^Manda in onda/ }))
    expect(await within(onAir).findByText('Tema del porto')).toBeInTheDocument()

    // The whole sound is behind one button of the quick commands.
    const quick = within(onAir).getByRole('region', { name: 'Comandi rapidi' })
    expect(
      within(quick)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Testi', 'Effetti', 'Audio', 'Aggiungi al voloA'])
    // Lit while a track plays, like the effects; off again once it stops.
    const audio = within(quick).getByRole('button', { name: 'Audio' })
    expect(audio).toHaveClass(WINDOW_ON)
    const { music } = live().audio
    act(() => showStore.getState().dispatch({ type: 'PLAY_MUSIC', track: null }))
    expect(audio).not.toHaveClass(WINDOW_ON)
    act(() => showStore.getState().dispatch({ type: 'PLAY_MUSIC', track: music }))
    await user.click(audio)
    const sound = screen.getByRole('dialog', { name: 'Audio' })
    expect(within(sound).getByRole('slider', { name: 'Principale' })).toBeInTheDocument()
    await user.click(within(sound).getByRole('switch', { name: /^Silenzia/ }))
    expect(battleStore.getState().battle.presentation.audio.muted).toBe(true)

    await user.click(within(sound).getByRole('switch', { name: /^Musica spenta con lo schermo/ }))
    expect(live().blackout).toEqual({ on: false, withAudio: true })
    await user.keyboard('{Escape}')
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('b')
    expect(live().blackout).toEqual({ on: true, withAudio: true })
  })

  it('shows and hides the texts of the scene on air: switches, T and 1–9', async () => {
    const molo = await library.getScene('molo')
    if (molo?.kind === 'narrative') {
      await library.saveScene({
        ...molo,
        texts: [
          createTextOverlay('title', 'Porto di Nerea'),
          { ...createTextOverlay('date', 'Anno 1012'), autoShow: false, autoHideSeconds: 8 },
        ],
      })
    }
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const onAir = await screen.findByRole('region', { name: /^In onda/ })
    await user.click(within(onAir).getByRole('button', { name: 'Testi' }))
    expect(screen.getByText('La scena in onda non ha titolo né testi.')).toBeInTheDocument()
    await user.keyboard('{Escape}')

    await card('Molo')
    await user.click(screen.getByRole('button', { name: /^Manda in onda/ }))
    await waitFor(() => expect(live().live?.sceneId).toBe('molo'))
    await user.click(within(onAir).getByRole('button', { name: 'Testi' }))
    const texts = screen.getByRole('group', { name: 'Testi della scena in onda' })
    const title = within(texts).getByRole('button', { name: 'Porto di Nerea' })
    const date = within(texts).getByRole('button', { name: /^Anno 1012/ })
    expect(title).toHaveAttribute('aria-pressed', 'true')
    expect(date).toHaveAttribute('aria-pressed', 'false')

    await user.click(date)
    expect(live().textVisibility).toEqual({ title: true, date: true })
    // The keys work with the panel closed: in it, they belong to the quick text.
    await user.keyboard('{Escape}1')
    expect(live().textVisibility).toEqual({ title: false, date: true })
    // T hides every text while any is on screen, then shows them all.
    await user.keyboard('t')
    expect(live().textVisibility).toEqual({ title: false, date: false })
    await user.keyboard('T')
    expect(live().textVisibility).toEqual({ title: true, date: true })
    // No third text: the key does nothing.
    await user.keyboard('3')
    expect(live().textVisibility).toEqual({ title: true, date: true })
  })

  it('writes a quick text and shows it to the players', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const onAir = await screen.findByRole('region', { name: /^In onda/ })
    await user.click(within(onAir).getByRole('button', { name: 'Testi' }))
    const panel = screen.getByRole('dialog', { name: 'Testi' })
    const show = within(panel).getByRole('button', { name: 'Mostra ai giocatori' })
    expect(show).toBeDisabled()

    const field = within(panel).getByRole('textbox', { name: 'Testo rapido' })
    await user.type(field, 'Tre giorni dopo')
    await user.click(within(panel).getByRole('button', { name: 'Grande' }))
    await user.click(show)
    expect(live().quickText).toMatchObject({
      text: 'Tre giorni dopo',
      visible: true,
      style: { sizePx: 112 },
    })
    expect(show).toHaveAttribute('aria-pressed', 'true')

    // Typing in the panel never fires the Regia's keys.
    expect(live().blackout.on).toBe(false)
    // Ctrl+Enter in the field hides it.
    await user.click(field)
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(live().quickText?.visible).toBe(false)
  })

  it('without areas, offers to create the first one', async () => {
    await Promise.all([library.db.areas.clear(), library.db.scenes.clear()])
    const user = userEvent.setup()
    renderMaster('/master/stage')
    await user.click(await screen.findByRole('button', { name: 'Crea la prima area' }))
    expect(await screen.findByRole('heading', { name: 'Prima area' })).toBeInTheDocument()
  })
})
