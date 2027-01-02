import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore, showStore } from '@/app/store'
import {
  NO_AUDIO,
  DEFAULT_FRAMING,
  DEFAULT_OUTCOMES,
  DEFAULT_SHOW_DEFAULTS,
  createEncounter,
  createDefaultSoundSettings,
  createEmptyBattle,
  createEmptyShow,
  createNarrativeScene,
  createTextOverlay,
  createUnit,
  NO_OWN_OUTCOMES,
  type Area,
  type Encounter,
} from '@/domain'
import { resolveSlots } from '@/features/display'

import { confirmParty, fakeDialogs, renderMaster } from '../renderMaster.test-utils'
import { useRegia } from '../stage/regiaStore'

const lyra = createUnit({ id: 'lyra', kind: 'party', name: 'Lyra', maxHp: 40 })
const goblin = createUnit({ id: 'gob', kind: 'enemy', name: 'Goblin', maxHp: 20, tag: 'Bestia' })

let porto: Area
let foresta: Area

async function reset() {
  localStorage.clear()
  battleStore.setState({ battle: createEmptyBattle(), lastError: null })
  showStore.setState({ show: createEmptyShow() })
  useRegia.setState({ areaId: null, sceneId: null })
  await Promise.all([library.db.units.clear(), library.db.scenes.clear(), library.db.areas.clear()])
  await Promise.all([library.saveUnit(lyra), library.saveUnit(goblin)])
  porto = await library.createArea('Porto')
  foresta = await library.createArea('Foresta')
}

describe('Battle scene editor', () => {
  beforeEach(reset)
  beforeEach(fakeDialogs)

  it('makes a new encounter from the Regia and sends it on air, on the Battle page', async () => {
    const user = userEvent.setup()
    const router = renderMaster('/master/stage')
    await user.click(await screen.findByRole('button', { name: 'Nuovo incontro' }))
    const editor = await screen.findByRole('article', { name: 'Nuovo incontro' })

    const name = within(editor).getByLabelText("Nome dell'incontro")
    expect(name).toHaveFocus()
    await user.clear(name)
    await user.type(name, 'Agguato al porto')
    // The party is chosen when it goes on air, not here.
    expect(within(editor).queryByRole('checkbox', { name: /Lyra/ })).toBeNull()
    await user.selectOptions(within(editor).getByLabelText('Aggiungi nemico'), 'Goblin (Bestia)')
    await user.click(within(editor).getByRole('button', { name: 'Uno in più: Goblin' }))
    expect(within(editor).getByText('2 nemici')).toBeInTheDocument()

    await waitFor(async () =>
      expect(await library.listScenes()).toMatchObject([
        {
          name: 'Agguato al porto',
          labels: [],
          enemies: [{ unitId: 'gob', count: 2 }],
        },
      ]),
    )

    await user.click(within(editor).getByRole('button', { name: 'Manda in onda' }))
    await confirmParty(user)
    await waitFor(() => expect(router.state.location.pathname).toBe('/master/battle'))
    expect(await screen.findByRole('region', { name: 'Campo' })).toBeInTheDocument()
    expect(battleStore.getState().battle.phase).toBe('active')
    expect(battleStore.getState().battle.combatants.map((c) => c.name)).toEqual([
      'Lyra',
      'Goblin 1',
      'Goblin 2',
    ])
  }, 15_000) // the longest path of the Master: Regia, editor, Battle page

  describe('its outcomes', () => {
    const saved = async () => (await library.getScene('s')) as Encounter
    const outcomes = async () => (await saved()).outcomes

    async function openOutcomes() {
      await library.addScene(createEncounter('s', 'Bosco'), porto.id)
      const user = userEvent.setup()
      renderMaster('/master/scenes/s')
      const editor = await screen.findByRole('article', { name: 'Bosco' })
      await user.click(within(editor).getByRole('tab', { name: 'Esiti' }))
      const victory = within(within(editor).getByRole('region', { name: 'Vittoria' }))
      return { user, victory }
    }

    it('follow the general ones until changed, one by one', async () => {
      const { user, victory } = await openOutcomes()
      const time = victory.getByLabelText('Durata')
      expect(within(time).getByRole('option', { selected: true })).toHaveTextContent(
        'Predefinita (10 s)',
      )
      const back = victory.getByRole('button', { name: 'Torna agli esiti generali' })
      expect(back).toBeDisabled()

      await user.selectOptions(time, '30 s')
      const own = { ...NO_OWN_OUTCOMES.victory, seconds: 30 }
      await waitFor(async () =>
        expect(await outcomes()).toEqual({ ...NO_OWN_OUTCOMES, victory: own }),
      )
      await user.click(back)
      await waitFor(async () => expect(await outcomes()).toEqual(NO_OWN_OUTCOMES))
      expect(back).toBeDisabled()
    })

    it('one can end by itself, or not, against the general rule', async () => {
      const victory = { ...DEFAULT_OUTCOMES.victory, auto: false, delaySeconds: 8 }
      const general = { ...DEFAULT_OUTCOMES, victory }
      await library.saveShowDefaults({ ...DEFAULT_SHOW_DEFAULTS, outcomes: general })
      const { user, victory: card } = await openOutcomes()
      const auto = card.getByRole('switch', { name: /Termina da sola/ })
      await waitFor(() => expect(auto).not.toBeChecked())
      await user.click(auto)
      const after = card.getByLabelText('Banner dopo')
      expect(within(after).getByRole('option', { selected: true })).toHaveTextContent(
        'Predefinita (8 s)',
      )
      await waitFor(async () =>
        expect((await outcomes()).victory).toEqual({ ...NO_OWN_OUTCOMES.victory, auto: true }),
      )
      await library.db.settings.clear()
    })

    it('the general music can be looped here, or silenced', async () => {
      const blob = new Blob(['x'], { type: 'audio/ogg' })
      const fanfare = await library.addAsset({ name: 'Fanfara', blob, role: 'music' })
      const sounds = createDefaultSoundSettings()
      sounds.outcomes.victory = { assetId: fanfare.id, loop: false }
      await library.saveSoundSettings(sounds)

      const { user, victory } = await openOutcomes()
      expect(await victory.findByText('Fanfara')).toBeInTheDocument()
      expect(victory.getByText('Predefinita')).toBeInTheDocument()
      await user.click(victory.getByRole('switch', { name: 'In loop' }))
      await waitFor(async () =>
        expect((await outcomes()).victory.music).toEqual({ assetId: fanfare.id, loop: true }),
      )
      expect(victory.queryByText('Predefinita')).not.toBeInTheDocument()

      await user.click(victory.getByRole('button', { name: 'Musica: Togli' }))
      await waitFor(async () => expect((await outcomes()).victory.music?.assetId).toBeNull())
      expect((await library.getSoundSettings()).outcomes.victory.assetId).toBe(fanfare.id)
      await library.db.settings.clear()
    })
  })

  it('a deleted enemy sheet disappears from the scene', async () => {
    await library.saveScene({
      id: 's',
      kind: 'battle',
      fadeSeconds: null,
      outcomes: NO_OWN_OUTCOMES,
      areaId: porto.id,
      order: 0,
      name: 'Bosco',
      labels: [],
      enemies: [{ unitId: 'gob', count: 3 }],
      backgroundAssetId: null,
      audio: NO_AUDIO,
      intro: null,
      effects: [],
      transition: null,
      layout: {},
      updatedAt: 0,
    })
    await library.deleteUnit('gob')
    renderMaster('/master/scenes/s')
    const editor = await screen.findByRole('article', { name: 'Bosco' })
    expect(within(editor).getByText('Nessun nemico in questa scena.')).toBeInTheDocument()
  })

  it('lays out the sprites in the live preview, saves them and brings them on the field', async () => {
    await library.saveScene({
      id: 's',
      kind: 'battle',
      fadeSeconds: null,
      outcomes: NO_OWN_OUTCOMES,
      areaId: porto.id,
      order: 0,
      name: 'Bosco',
      labels: [],
      enemies: [{ unitId: 'gob', count: 2 }],
      backgroundAssetId: null,
      audio: NO_AUDIO,
      intro: null,
      effects: [],
      transition: null,
      layout: {},
      updatedAt: 0,
    })
    const user = userEvent.setup()
    renderMaster('/master/scenes/s')
    const editor = await screen.findByRole('article', { name: 'Bosco' })
    expect(await within(editor).findByText(/Formazione automatica/)).toBeInTheDocument()
    await user.click(within(editor).getByRole('tab', { name: 'Disposizione' }))
    const open = within(editor).getByRole('button', { name: 'Apri anteprima live' })
    await user.click(open)

    const preview = await screen.findByRole('dialog', { name: 'Anteprima live' })
    const list = within(preview).getByRole('navigation', { name: 'Sprite della scena' })
    await user.click(within(list).getByRole('button', { name: /Goblin 2/ }))
    const inspector = within(preview).getByRole('complementary', { name: 'Proprietà dello sprite' })
    expect(within(inspector).getByRole('heading', { name: 'Goblin 2' })).toBeInTheDocument()

    // Keyboard: 10 px right, mirrored, one layer forward.
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}f{PageUp}')
    // Inspector: exact size.
    const scale = within(inspector).getByLabelText('Scala %')
    await user.clear(scale)
    await user.type(scale, '150{Enter}')
    expect(scale).not.toHaveFocus()

    const [, auto] = resolveSlots(
      [
        { placement: null, depth: null },
        { placement: null, depth: null },
      ],
      'enemy',
    )
    await waitFor(async () =>
      expect((await library.listEncounters())[0]?.layout).toEqual({
        'enemy:gob:2': {
          transform: { x: auto!.x + 10, y: auto!.y, scale: 1.5, rotation: 0 },
          depth: 1,
          flip: true,
        },
      }),
    )

    // Esc deselects, then closes; focus goes back to where the GM opened it.
    await user.keyboard('{Escape}{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(open).toHaveFocus()
    expect(within(editor).getByText(/1 sprite disposto a mano/)).toBeInTheDocument()

    await user.click(within(editor).getByRole('button', { name: 'Manda in onda' }))
    await confirmParty(user)
    await waitFor(() => {
      const goblin2 = battleStore.getState().battle.combatants.find((c) => c.name === 'Goblin 2')
      expect(goblin2).toMatchObject({ placement: { scale: 1.5 }, depth: 1, flipSprite: true })
    })
  })

  it('gives labels to an encounter, spelled as they already are elsewhere', async () => {
    await library.addScene(
      { ...(createEncounter('altro', 'Altro') as Encounter), labels: ['Porto'] },
      null,
    )
    await library.addScene(createEncounter('e1', 'Agguato'), null)
    const user = userEvent.setup()
    renderMaster('/master/scenes/e1')
    const field = await screen.findByLabelText('Etichette')
    await waitFor(() =>
      expect(document.querySelector('datalist option')).toHaveAttribute('value', 'Porto'),
    )
    await user.type(field, 'porto{Enter}notte,Boss')
    await user.tab()
    const saved = async () => ((await library.getScene('e1')) as Encounter).labels
    await waitFor(async () => expect(await saved()).toEqual(['Porto', 'notte', 'Boss']))
    await user.click(screen.getByRole('button', { name: 'Togli etichetta notte' }))
    expect(field).toHaveFocus()
    await waitFor(async () => expect(await saved()).toEqual(['Porto', 'Boss']))
  })

  it('restores the default layout, keeping the mirroring', async () => {
    const transform = { x: 300, y: 600, scale: 2, rotation: 15 }
    await library.saveScene({
      id: 's',
      kind: 'battle',
      fadeSeconds: null,
      outcomes: NO_OWN_OUTCOMES,
      areaId: porto.id,
      order: 0,
      name: 'Bosco',
      labels: [],
      enemies: [{ unitId: 'gob', count: 2 }],
      backgroundAssetId: null,
      audio: NO_AUDIO,
      intro: null,
      effects: [],
      transition: null,
      layout: {
        'enemy:gob:1': { transform, depth: 2, flip: true },
        'enemy:gob:2': { transform, depth: null, flip: false },
      },
      updatedAt: 0,
    })
    const user = userEvent.setup()
    renderMaster('/master/scenes/s')
    const editor = await screen.findByRole('article', { name: 'Bosco' })
    expect(await within(editor).findByText(/2 sprite disposti a mano/)).toBeInTheDocument()
    await user.click(within(editor).getByRole('tab', { name: 'Disposizione' }))
    await user.click(within(editor).getByRole('button', { name: 'Ripristina layout di default' }))
    await user.click(within(editor).getByRole('button', { name: /Conferma: tutti in formazione/ }))
    await waitFor(async () =>
      expect((await library.listEncounters())[0]?.layout).toEqual({
        'enemy:gob:1': { transform: null, depth: null, flip: true },
      }),
    )
    expect(await within(editor).findByText(/Formazione automatica/)).toBeInTheDocument()
  })
})

describe('Narrative scene editor', () => {
  beforeEach(async () => {
    await reset()
    await library.addScene(createNarrativeScene('molo', 'Molo'), porto.id)
    await library.addScene(createEncounter('agguato', 'Agguato'), porto.id)
  })

  it('saves name and transition by itself and sends the scene on air', async () => {
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    const editor = await screen.findByRole('article', { name: 'Molo' })
    expect(screen.getByRole('heading', { name: 'Scena' })).toBeInTheDocument()

    const name = within(editor).getByLabelText('Nome della scena')
    expect(name).not.toHaveFocus()
    await user.clear(name)
    expect(within(editor).getByText('Serve un nome.')).toBeInTheDocument()
    await user.type(name, "Il molo all'alba")
    await user.selectOptions(within(editor).getByLabelText('Dissolvenza in entrata'), '3 s')
    await waitFor(async () =>
      expect(await library.getScene('molo')).toMatchObject({
        name: "Il molo all'alba",
        fadeSeconds: 3,
      }),
    )

    await user.click(within(editor).getByRole('button', { name: 'Manda in onda' }))
    await waitFor(() =>
      expect(showStore.getState().show.live).toMatchObject({
        sceneId: 'molo',
        name: "Il molo all'alba",
        fadeSeconds: 3,
      }),
    )
    expect(within(editor).getByRole('button', { name: 'In onda ora' })).toBeDisabled()

    // Over a battle in progress, also from here the GM is asked first.
    act(() => {
      battleStore.setState({ battle: { ...createEmptyBattle('Agguato'), phase: 'active' } })
      showStore.getState().dispatch({ type: 'ENTER_BATTLE' })
    })
    fakeDialogs()
    await user.click(within(editor).getByRole('button', { name: 'Manda in onda' }))
    const question = await screen.findByRole('alertdialog')
    expect(question).toHaveTextContent("Il molo all'alba")
    await user.click(within(question).getByRole('button', { name: 'Continua la battaglia' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(showStore.getState().show.mode).toBe('battle')
  })

  it('a new scene focuses its name', async () => {
    renderMaster('/master/scenes/molo?new=1')
    expect(await screen.findByLabelText('Nome della scena')).toHaveFocus()
  })

  it('moves the scene to another area and goes back to the Regia with it selected', async () => {
    const user = userEvent.setup()
    const router = renderMaster('/master/scenes/molo')
    await screen.findByRole('article', { name: 'Molo' })
    await user.selectOptions(await screen.findByLabelText('Area'), 'Foresta')
    await waitFor(async () => expect((await library.getScene('molo'))?.areaId).toBe(foresta.id))
    // The page hears of it a little after: the link goes to the area that the page knows.
    await waitFor(() => expect(screen.getByLabelText('Area')).toHaveDisplayValue('Foresta'))

    await user.click(screen.getByRole('link', { name: 'Torna alla Regia' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/master/stage'))
    expect(await screen.findByRole('heading', { name: 'Foresta' })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Scene di Foresta' })
    expect(within(list).getByRole('button', { name: 'Molo' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it.each([
    ['molo', 'Molo', 'Elimina scena', '/master/stage'],
    ['agguato', 'Agguato', 'Elimina incontro', '/master/encounters'],
  ])('asks before deleting %s, then goes back to its section', async (id, name, action, home) => {
    fakeDialogs()
    const user = userEvent.setup()
    const router = renderMaster(`/master/scenes/${id}`)
    await screen.findByRole('article', { name })

    await user.click(screen.getByRole('button', { name: action }))
    const dialog = screen.getByRole('alertdialog', { name: `Eliminare «${name}»?` })
    await user.click(within(dialog).getByRole('button', { name: 'Annulla' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await library.getScene(id)).toBeDefined()

    await user.click(screen.getByRole('button', { name: action }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: action }))
    await waitFor(() => expect(router.state.location.pathname).toBe(home))
    expect(await library.getScene(id)).toBeUndefined()
  })

  it.each([
    ['molo', 'Elimina scena'],
    ['agguato', 'Elimina incontro'],
  ])('%s: on air comes last in the top bar, the area sits by the name', async (id, remove) => {
    renderMaster(`/master/scenes/${id}`)
    const onAir = await screen.findByRole('button', { name: 'Manda in onda' })
    const bar = screen.getByRole('button', { name: remove }).closest('header')!
    expect(within(bar).getAllByRole('button').at(-1)).toBe(onAir)
    expect(within(bar).queryByLabelText('Area')).not.toBeInTheDocument()
    const name = screen.getByLabelText(/^Nome dell/)
    const area = await screen.findByLabelText('Area')
    expect(name.compareDocumentPosition(area)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('duplicates an encounter from the top of its page', async () => {
    const user = userEvent.setup()
    renderMaster('/master/scenes/agguato')
    await user.click(await screen.findByRole('button', { name: 'Duplica incontro' }))
    expect(await screen.findByRole('article', { name: 'Agguato (copia)' })).toBeInTheDocument()
    expect(await library.listEncounters()).toHaveLength(2)
  })

  it('shows one part at a time, by click and by arrow keys', async () => {
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    await user.click(await screen.findByRole('tab', { name: 'Effetti' }))
    expect(screen.getByRole('region', { name: 'Effetti di scena' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Immagine di sfondo' })).not.toBeInTheDocument()

    await user.keyboard('{ArrowLeft}{ArrowLeft}') // past the first one: round to the last
    expect(screen.getByRole('tab', { name: 'Audio' })).toHaveFocus()
    expect(screen.getByRole('region', { name: 'Suoni ambientali' })).toBeInTheDocument()
  })

  it('a text picked on the preview opens its tab, and moves in the dialog too', async () => {
    fakeDialogs()
    const text = createTextOverlay('insegna', 'Locanda')
    const scene = await library.getScene('molo')
    if (scene?.kind !== 'narrative') throw new Error('expected a scene')
    await library.saveScene({ ...scene, texts: [text] })
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    const editor = await screen.findByRole('article', { name: 'Molo' })
    expect(within(editor).getByRole('tab', { name: 'Immagine' })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    await user.click(within(editor).getByRole('button', { name: 'Anteprima' }))
    const dialog = within(editor).getByRole('dialog', { name: 'Anteprima' })
    const onStage = within(dialog).getByRole('button', { name: /^Testo 1: Locanda/ })
    onStage.focus()
    await user.keyboard('{ArrowRight}')
    expect(onStage).toHaveFocus()
    expect(within(editor).getByRole('tab', { name: 'Testi' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await waitFor(async () =>
      expect(await library.getScene('molo')).toMatchObject({
        texts: [{ position: { x: text.position.x + 1, y: text.position.y } }],
      }),
    )
  })

  it('says so when the scene no longer exists', async () => {
    renderMaster('/master/scenes/gone')
    expect(await screen.findByText('Questa scena non esiste più.')).toBeInTheDocument()
  })
})

describe('Narrative scene texts', () => {
  beforeEach(async () => {
    await reset()
    await library.addScene(createNarrativeScene('molo', 'Molo'), porto.id)
  })

  const savedTexts = async () => {
    const scene = await library.getScene('molo')
    return scene?.kind === 'narrative' ? scene.texts : []
  }

  it('adds a text, styles it, places it on the stage and saves it', async () => {
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    const editor = await screen.findByRole('article', { name: 'Molo' })
    await user.click(within(editor).getByRole('tab', { name: 'Testi' }))
    const texts = within(editor).getByRole('region', { name: 'Testi' })

    await user.click(within(texts).getByRole('button', { name: 'Aggiungi testo' }))
    const inspector = within(texts).getByRole('tabpanel')
    const words = within(inspector).getByRole('textbox', { name: 'Testo' })
    await user.clear(words)
    await user.type(words, 'Porto di Nerea')
    await user.selectOptions(within(inspector).getByLabelText('Font'), 'Uncial Antiqua')
    fireEvent.change(within(inspector).getByLabelText('Grandezza (px)'), {
      target: { value: '96' },
    })
    await user.click(within(inspector).getByRole('button', { name: 'A sinistra' }))
    await user.click(within(inspector).getByRole('button', { name: 'Contorno' }))
    await user.click(within(inspector).getByRole('button', { name: 'Quando decido io' }))
    await user.selectOptions(within(inspector).getByLabelText('Sparisce'), 'Dopo 8 s')

    // On the stage: focus the text and nudge it with the arrows.
    const onStage = within(editor).getByRole('button', { name: /^Testo 1: Porto di Nerea/ })
    onStage.focus()
    await user.keyboard('{ArrowRight}{Shift>}{ArrowUp}{/Shift}')

    await waitFor(async () =>
      expect(await savedTexts()).toEqual([
        expect.objectContaining({
          text: 'Porto di Nerea',
          style: expect.objectContaining({
            fontId: 'builtin:uncial',
            sizePx: 96,
            align: 'left',
            outline: true,
          }),
          anchor: 'center', // the alignment does not move the text
          position: { x: 961, y: 854 },
          autoShow: false,
          autoHideSeconds: 8,
        }),
      ]),
    )
    expect(within(texts).getByRole('tab', { name: /Porto di Nerea.*nascosto/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('deletes a text from its tab and picks the next one', async () => {
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    await user.click(await screen.findByRole('tab', { name: 'Testi' }))
    const texts = screen.getByRole('region', { name: 'Testi' })
    const add = within(texts).getByRole('button', { name: 'Aggiungi testo' })
    for (let i = 0; i < 3; i++) await user.click(add)
    await waitFor(async () => expect(await savedTexts()).toHaveLength(3))
    const [, second, third] = await savedTexts()

    // Another tab than the open one: the open one stays.
    await user.click(within(texts).getByRole('button', { name: 'Elimina testo 1' }))
    await waitFor(async () => expect(await savedTexts()).toEqual([second, third]))
    expect(within(texts).getByRole('tab', { name: /^2/, selected: true })).toHaveFocus()

    await user.keyboard('{Delete}')
    await waitFor(async () => expect(await savedTexts()).toEqual([second]))
    expect(within(texts).getByRole('tab', { name: /^1/, selected: true })).toHaveFocus()
    await user.click(within(texts).getByRole('button', { name: 'Elimina testo 1' }))
    expect(within(texts).getByText('Nessun testo: aggiungine uno.')).toBeInTheDocument()
  })

  it('stops at nine texts, and keeps those of an older scene that has more', async () => {
    const scene = await library.getScene('molo')
    if (scene?.kind !== 'narrative') throw new Error('expected a scene')
    const many = Array.from({ length: 10 }, (_, i) => createTextOverlay(`t${i}`, `Testo${i}`))
    await library.saveScene({ ...scene, texts: many })
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    await user.click(await screen.findByRole('tab', { name: 'Testi' }))
    const texts = screen.getByRole('region', { name: 'Testi' })
    const add = within(texts).getByRole('button', { name: 'Aggiungi testo' })
    expect(within(texts).getAllByRole('tab')).toHaveLength(10)
    await user.click(within(texts).getByRole('button', { name: 'Elimina testo 10' }))
    await waitFor(async () => expect(await savedTexts()).toHaveLength(9))
    expect(add).toBeDisabled()
    await user.click(within(texts).getByRole('button', { name: 'Elimina testo 9' }))
    expect(add).toBeEnabled()
  })

  it('shows on the preview only the text being edited', async () => {
    const scene = await library.getScene('molo')
    if (scene?.kind !== 'narrative') throw new Error('expected a scene')
    await library.saveScene({
      ...scene,
      heading: { ...scene.heading, title: 'Porto' },
      texts: [createTextOverlay('a', 'Alba'), createTextOverlay('b', 'Locanda')],
    })
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    const editor = await screen.findByRole('article', { name: 'Molo' })
    const onStage = () =>
      within(editor)
        .getAllByTestId(/^stage-text-/)
        .map((el) => el.dataset.testid)
    expect(onStage()).toHaveLength(3)

    await user.click(within(editor).getByRole('tab', { name: 'Testi' }))
    expect(onStage()).toEqual(['stage-text-a'])
    await user.click(within(editor).getByRole('tab', { name: /Locanda/ }))
    expect(onStage()).toEqual(['stage-text-b'])
    await user.click(within(editor).getByRole('tab', { name: 'Titolo' }))
    expect(onStage()).toEqual(['stage-text-heading'])
  })
})

describe('Narrative scene audio', () => {
  beforeEach(async () => {
    await reset()
    await library.addScene(createNarrativeScene('molo', 'Molo'), porto.id)
  })

  it('adds the music and sets its fade', async () => {
    const theme = await library.addAsset({
      name: 'Tema del porto',
      blob: new Blob(['x'], { type: 'audio/ogg' }),
      role: 'music',
    })
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    const editor = await screen.findByRole('article', { name: 'Molo' })
    await user.click(within(editor).getByRole('tab', { name: 'Audio' }))
    const music = await within(editor).findByRole('region', { name: 'Musica' })
    await user.click(within(music).getByRole('button', { name: 'Aggiungi musica' }))
    await user.click(await within(music).findByRole('button', { name: 'Tema del porto' }))
    const row = await within(music).findByRole('listitem', { name: 'Tema del porto' })
    // The first track starts with the scene.
    expect(within(row).getByRole('button', { name: /parte da sola/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(within(row).getByRole('button', { name: 'Impostazioni di Tema del porto' }))
    const fade = within(row).getByLabelText('Dissolvenza')
    expect(fade).toHaveDisplayValue('Predefinita (2 s)')
    await user.selectOptions(fade, '5 s')

    await waitFor(async () => {
      const scene = await library.getScene('molo')
      expect(scene?.audio.music).toMatchObject([
        { assetId: theme.id, settings: { fadeSeconds: 5 } },
      ])
      expect(scene?.audio.defaultMusicId).toBe(scene?.audio.music[0]?.id)
    })
  })

  it('a video scene can play its own sound', async () => {
    const sea = await library.addAsset({
      name: 'Mare',
      blob: new Blob(['x'], { type: 'video/mp4' }),
      role: 'background',
    })
    const scene = await library.getScene('molo')
    await library.saveScene({
      ...scene!,
      media: { assetId: sea.id, videoAudio: false, framing: DEFAULT_FRAMING },
    })
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    const editor = await screen.findByRole('article', { name: 'Molo' })
    const toggle = await within(editor).findByRole('switch', { name: /Suono del video/ })
    await user.click(toggle)
    await waitFor(async () =>
      expect(await library.getScene('molo')).toMatchObject({
        media: { assetId: sea.id, videoAudio: true, framing: DEFAULT_FRAMING },
      }),
    )
  })

  it('writes the title block, places it and shows it from the Regia with 0', async () => {
    const user = userEvent.setup()
    renderMaster('/master/scenes/molo')
    const editor = await screen.findByRole('article', { name: 'Molo' })
    await user.click(within(editor).getByRole('tab', { name: 'Titolo' }))
    const section = within(editor).getByRole('region', { name: 'Titolo e sottotitolo' })
    expect(within(section).queryByText('Compare')).not.toBeInTheDocument()

    await user.type(within(section).getByLabelText('Titolo'), 'Porto')
    await user.click(within(section).getByRole('button', { name: 'In alto a destra' }))
    await user.selectOptions(within(section).getByLabelText('Sparisce'), 'Mai')
    await user.click(within(section).getByRole('button', { name: 'Quando decido io' }))
    expect(within(section).queryByLabelText('Sparisce')).not.toBeInTheDocument()
    const block = within(editor).getByTestId('stage-text-heading')
    // The alignment follows the position until it is chosen; then the position leaves it alone.
    expect(block).toHaveStyle({ textAlign: 'right' })
    await user.click(within(section).getByRole('button', { name: 'A sinistra' }))
    await user.click(within(section).getByRole('button', { name: 'In basso al centro' }))
    await user.click(within(section).getByRole('button', { name: 'In alto a destra' }))
    expect(block).toHaveStyle({ textAlign: 'left' })

    const size = within(section).getByLabelText('Grandezza (px)')
    await user.clear(size)
    await user.type(size, '999')
    await user.tab()
    expect(size).toHaveValue(400) // the largest there is
    // Back to the settings, then the scene's own again.
    const toDefault = within(section).getByRole('button', { name: /^Torna allo stile/ })
    await user.click(toDefault)
    expect(size).toHaveValue(96)
    expect(toDefault).toBeDisabled()
    await user.click(within(section).getByRole('button', { name: 'A sinistra' }))
    await user.clear(size)
    await user.type(size, '120')

    expect(within(section).queryByRole('tooltip')).not.toBeInTheDocument()
    await user.hover(within(section).getByRole('button', { name: 'Informazioni: Dissolvenza' }))
    expect(within(section).getByRole('tooltip')).toHaveTextContent(/svanire gradualmente/)
    block.focus()
    await user.keyboard('{ArrowLeft}')
    await waitFor(async () =>
      expect(await library.getScene('molo')).toMatchObject({
        heading: {
          title: 'Porto',
          stay: 'manual',
          align: 'left',
          sizePx: 120,
          fontId: null, // untouched: as in the settings
          place: { anchor: 'top-right', position: { x: 1823, y: 96 } },
        },
      }),
    )
  })
})
