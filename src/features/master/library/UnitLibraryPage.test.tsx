import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { EMBER_WYRM } from '@/app/library/transfer/creatureFile.fixture'
import { parseCreature } from '@/app/library/transfer/creatureFile'
import { battleStore } from '@/app/store'
import { combatantFromUnit, createCombatant, createEmptyBattle, createUnit } from '@/domain'

import { renderMaster } from '../renderMaster.test-utils'

const lyra = createUnit({ id: 'lyra', kind: 'party', name: 'Lyra', maxHp: 40, maxMp: 30 })
const goblin = createUnit({ id: 'gob', kind: 'enemy', name: 'Goblin', maxHp: 20, tag: 'Bestia' })
const drake = createUnit({ id: 'drake', kind: 'enemy', name: 'Drago', maxHp: 120, tag: 'Boss' })

const wyrm = parseCreature(JSON.stringify(EMBER_WYRM), {
  newId: () => crypto.randomUUID(),
  untitled: '?',
})

const stored = async (id: string) => (await library.getUnits([id])).get(id)

function seedBattle(phase: 'idle' | 'active' = 'idle') {
  battleStore.setState({
    battle: { ...createEmptyBattle(), phase },
    lastError: null,
  })
}

describe('unit libraries', () => {
  beforeEach(async () => {
    localStorage.clear()
    seedBattle()
    await library.db.units.clear()
    await library.db.scenes.clear()
  })

  it('creates an enemy sheet and saves edits by itself', async () => {
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    expect(await screen.findByText(/Il bestiario è vuoto/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Nuovo nemico' }))
    const editor = await screen.findByRole('article', { name: 'Nuovo nemico' })
    const name = within(editor).getByLabelText('Nome')
    expect(name).toHaveFocus()

    await user.clear(name)
    await user.type(name, 'Goblin')
    const maxHp = within(editor).getByLabelText('PV max')
    await user.clear(maxHp)
    await user.type(maxHp, '25')

    await waitFor(async () =>
      expect(await library.listUnits('enemy')).toMatchObject([
        { name: 'Goblin', maxHp: 25, hp: 25 },
      ]),
    )
    expect(within(editor).getByRole('status')).toHaveTextContent('Salvato')
  })

  it('keeps the turns per round of an enemy without a profile, also on the field', async () => {
    await library.saveUnit(goblin)
    battleStore.setState({
      battle: {
        ...createEmptyBattle(),
        combatants: [createCombatant(combatantFromUnit(goblin, 'g1'))],
      },
    })
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })
    const turns = within(editor).getByLabelText('Turni per round')
    expect(turns).toHaveValue(1)
    await user.clear(turns)
    await user.type(turns, '3')
    await waitFor(() => expect(battleStore.getState().battle.combatants[0]?.turns).toBe(3))
    expect((await stored('gob'))?.turns).toBe(3)

    await user.clear(turns)
    await user.type(turns, '9')
    expect(within(editor).getByText('Da 1 a 6 turni.')).toBeInTheDocument()

    // With a profile the rank says it.
    await user.click(within(editor).getByRole('switch', { name: /Profilo/ }))
    expect(within(editor).queryByLabelText('Turni per round')).toBeNull()
  })

  it('does not save an invalid sheet and says why', async () => {
    await library.saveUnit(goblin)
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })

    await user.clear(within(editor).getByLabelText('Nome'))
    expect(within(editor).getByText('Serve un nome.')).toBeInTheDocument()
    expect(within(editor).getByRole('status')).toHaveTextContent('Non salvato')
    await new Promise((r) => setTimeout(r, 500))
    expect((await stored('gob'))?.name).toBe('Goblin')
  })

  it('adds an ability whose MP cost and amount are only reminders', async () => {
    await library.saveUnit(goblin)
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })

    await user.click(within(editor).getByRole('button', { name: 'Aggiungi abilità' }))
    const ability = within(editor).getByRole('listitem', { name: 'Nuova abilità' })
    const abilityName = within(ability).getByLabelText('Nome abilità')
    await user.clear(abilityName)
    await user.type(abilityName, 'Morso')
    await user.click(within(ability).getByRole('radio', { name: 'Danno PV' }))
    await user.click(within(ability).getByRole('radio', { name: 'Attacco a distanza' }))
    await user.selectOptions(within(ability).getByLabelText('Elemento'), 'Ghiaccio')
    expect(ability.querySelector('[data-symbol="ice"]')).toBeInTheDocument()
    await user.click(within(ability).getByRole('button', { name: 'Avvelenato' }))
    await user.type(within(ability).getByLabelText('Valore'), '8')

    await waitFor(async () =>
      expect((await stored('gob'))?.abilities).toMatchObject([
        {
          name: 'Morso',
          type: 'ranged',
          element: 'ice',
          kind: 'damage',
          statuses: ['poisoned'],
          amountHint: 8,
          mpCostHint: null,
        },
      ]),
    )
  })

  it('searches by name and filters enemies by category', async () => {
    await Promise.all([library.saveUnit(goblin), library.saveUnit(drake)])
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const list = await screen.findByRole('list', { name: 'Schede dei nemici' })
    expect(within(list).getAllByRole('button')).toHaveLength(2)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria' }), 'Boss')
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([expect.stringContaining('Drago')])
    await user.selectOptions(screen.getByRole('combobox', { name: 'Categoria' }), '')
    await user.type(screen.getByLabelText('Cerca per nome'), 'gob')
    expect(
      within(list)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([expect.stringContaining('Goblin')])
  })

  it('stays editable in battle: deployed copies follow the sheet, keeping their number', async () => {
    await library.saveUnit(goblin)
    battleStore.setState({
      battle: {
        ...createEmptyBattle(),
        phase: 'active',
        combatants: [
          createCombatant({ ...combatantFromUnit(goblin, 'g1', 'Goblin 1'), hp: 15 }),
          createCombatant(combatantFromUnit(goblin, 'g2', 'Goblin 2')),
        ],
      },
      lastError: null,
    })
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })
    expect(screen.getByRole('button', { name: 'Nuovo nemico' })).toBeEnabled()
    expect(within(editor).getByText(/toglila dalla battaglia/)).toBeInTheDocument()

    const name = within(editor).getByLabelText('Nome')
    await user.clear(name)
    await user.type(name, 'Orco')
    const maxHp = within(editor).getByLabelText('PV max')
    await user.clear(maxHp)
    await user.type(maxHp, '12')

    await waitFor(() =>
      expect(battleStore.getState().battle.combatants).toMatchObject([
        { name: 'Orco 1', maxHp: 12, hp: 12 },
        { name: 'Orco 2', maxHp: 12, hp: 12 },
      ]),
    )
  })

  it("shows a deployed party member's live PV/PM, read-only", async () => {
    await library.saveUnit(lyra)
    battleStore.setState({
      battle: {
        ...createEmptyBattle(),
        phase: 'active',
        combatants: [createCombatant({ ...combatantFromUnit(lyra, 'c-lyra'), hp: 9, mp: 4 })],
      },
      lastError: null,
    })
    renderMaster('/master/party')
    const editor = await screen.findByRole('article', { name: 'Lyra' })
    expect(within(editor).getByText('9 / 40')).toBeInTheDocument()
    expect(within(editor).getByText('4 / 30')).toBeInTheDocument()
    expect(within(editor).queryByLabelText('PV attuali')).not.toBeInTheDocument()
  })

  it('imports creatures from JSON files, each on its own, and says why one is refused', async () => {
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    await screen.findByText(/Il bestiario è vuoto/)

    const json = (name: string, content: unknown) =>
      new File([JSON.stringify(content)], name, { type: 'application/json' })
    await user.upload(screen.getByLabelText('Importa da JSON'), [
      json('hero.json', { ...EMBER_WYRM, dataType: 'pc' }),
      json('wyrm.json', EMBER_WYRM),
    ])

    const report = await screen.findByRole('status', { name: 'Importazione' })
    expect(report).toHaveTextContent('Ember Wyrm')
    expect(report).toHaveTextContent('hero.json: non è la scheda di un nemico.')
    expect(await library.listUnits('enemy')).toMatchObject([{ name: 'Ember Wyrm', maxHp: 360 }])
    expect(await screen.findByRole('article', { name: 'Ember Wyrm' })).toBeInTheDocument()
  })

  it('with a profile PV and PM follow the level, on the sheet and on the field', async () => {
    await library.saveUnit(wyrm)
    battleStore.setState({
      battle: {
        ...createEmptyBattle(),
        phase: 'active',
        combatants: [createCombatant(combatantFromUnit(wyrm, 'w1'))],
      },
      lastError: null,
    })
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Ember Wyrm' })
    expect(within(editor).queryByLabelText('PV max')).not.toBeInTheDocument()
    expect(within(editor).getByText('360')).toBeInTheDocument()

    const level = within(editor).getByLabelText('Livello')
    await user.clear(level)
    expect(within(editor).getByRole('status')).toHaveTextContent('Non salvato')
    await user.type(level, '50')

    await waitFor(async () => expect(await stored(wyrm.id)).toMatchObject({ maxHp: 390, hp: 390 }))
    await waitFor(() =>
      expect(battleStore.getState().battle.combatants[0]).toMatchObject({ maxHp: 390 }),
    )
  })

  it('edits affinities, defenses, rules and the text of abilities', async () => {
    await library.saveUnit(wyrm)
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Ember Wyrm' })

    await user.selectOptions(within(editor).getByLabelText('Terra'), 'Resistente')
    await user.selectOptions(within(editor).getByLabelText('Ghiaccio'), 'Normale')
    await user.click(within(editor).getByRole('button', { name: 'Rimuovi voce: Tactics' }))
    const defense = within(editor).getByRole('group', { name: 'Difesa' })
    await user.clear(within(defense).getByLabelText('Bonus'))
    await user.type(within(defense).getByLabelText('Bonus'), '2')
    expect(defense).toHaveTextContent('= 10')
    const fang = within(editor).getByRole('listitem', { name: 'Ash Fang' })
    await user.clear(within(fang).getByLabelText('Testo'))
    await user.type(within(fang).getByLabelText('Testo'), 'Bites.')
    await user.selectOptions(within(fang).getByLabelText('Prova'), 'Destrezza')

    await waitFor(async () => {
      const saved = await stored(wyrm.id)
      expect(saved?.profile?.affinities).toEqual({
        fire: 'absorbs',
        air: 'resistant',
        dark: 'immune',
        earth: 'resistant',
      })
      expect(saved?.profile?.defense).toEqual({ base: 'die', value: 2 })
      expect(saved?.profile?.rules.map((r) => r.name)).toEqual(['Smoulder'])
      expect(saved?.abilities[0]).toMatchObject({
        text: 'Bites.',
        check: { attributes: ['dexterity', 'insight'], bonus: 4 },
      })
    })
  })

  it('edits what only the GM reads: initiative, villain, phases, parts and gear', async () => {
    await library.saveUnit(wyrm)
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Ember Wyrm' })
    const saved = async () => (await stored(wyrm.id))?.profile

    const initiative = within(editor).getByRole('group', { name: 'Iniziativa' })
    expect(initiative).toHaveTextContent('= 16')
    const bonus = within(initiative).getByLabelText('Bonus')
    await user.clear(bonus)
    expect(within(editor).getByRole('status')).toHaveTextContent('Non salvato')
    expect(initiative).toHaveTextContent('= —')
    await user.type(bonus, '-3')
    expect(initiative).toHaveTextContent('= 9')

    await user.selectOptions(within(editor).getByLabelText('Cattivo'), 'Cattivo supremo')
    await user.clear(within(editor).getByLabelText('Fasi'))
    await user.type(within(editor).getByLabelText('Fasi'), '2')
    await user.type(within(editor).getByLabelText('Parti'), 'Testa e coda')

    const notes = within(editor).getByRole('group', { name: 'Note' })
    await user.selectOptions(within(notes).getByLabelText('Sezione'), 'Equipaggiamento')
    const gear = within(editor).getByRole('group', { name: 'Equipaggiamento' })
    expect(within(gear).getByDisplayValue('Tactics')).toBeInTheDocument()
    await user.click(within(notes).getByRole('button', { name: 'Aggiungi nota' }))

    await waitFor(async () =>
      expect(await saved()).toMatchObject({
        initiativeBonus: -3,
        villain: 'supreme',
        phases: 2,
        multipart: 'Testa e coda',
        rules: [
          { name: 'Smoulder', section: 'special' },
          { name: 'Tactics', section: 'gear' },
          { name: 'Nuova voce', section: 'notes' },
        ],
      }),
    )
  })

  it('the profile can be added and taken away: the last PV stay, and can be typed again', async () => {
    await library.saveUnit(goblin)
    const user = userEvent.setup()
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })
    const toggle = within(editor).getByRole('switch', { name: /Profilo del PNG/ })
    expect(toggle).not.toBeChecked()

    await user.click(toggle)
    // Level 5, soldier, all d8: 2 × 5 + 5 × 8.
    await waitFor(async () => expect((await stored('gob'))?.maxHp).toBe(50))
    await user.selectOptions(within(editor).getByLabelText('Rango'), 'Elite')
    await waitFor(async () => expect((await stored('gob'))?.maxHp).toBe(100))

    await user.click(toggle)
    expect(within(editor).getByLabelText('PV max')).toHaveValue(100)
    await waitFor(async () => expect((await stored('gob'))?.profile).toBeNull())

    // Taken away by mistake: it comes back as it was.
    await user.click(toggle)
    expect(within(editor).getByLabelText('Rango')).toHaveDisplayValue('Elite')
  })

  it('a character has no profile and no rules text', async () => {
    await library.saveUnit(lyra)
    const user = userEvent.setup()
    renderMaster('/master/party')
    const editor = await screen.findByRole('article', { name: 'Lyra' })
    await user.click(within(editor).getByRole('button', { name: 'Aggiungi abilità' }))
    expect(within(editor).queryByRole('switch', { name: /Profilo del PNG/ })).toBeNull()
    expect(within(editor).queryByLabelText('Testo')).toBeNull()
  })

  it('deletes a sheet after confirmation', async () => {
    await Promise.all([library.saveUnit(goblin), library.saveUnit(drake)])
    const user = userEvent.setup()
    renderMaster('/master/enemies?id=gob')
    const editor = await screen.findByRole('article', { name: 'Goblin' })

    await user.click(within(editor).getByRole('button', { name: 'Elimina scheda' }))
    await user.click(within(editor).getByRole('button', { name: 'Conferma: elimina Goblin' }))
    expect(await screen.findByRole('article', { name: 'Drago' })).toBeInTheDocument()
    expect(await stored('gob')).toBeUndefined()
  })

  it('party: current PV/PM come back from the field, and a rest restores them', async () => {
    await library.saveUnit(lyra)
    battleStore.setState({
      battle: {
        ...createEmptyBattle('Agguato'),
        phase: 'active',
        combatants: [
          createCombatant({ ...combatantFromUnit(lyra, 'c-lyra'), hp: 9, mp: 4 }),
          createCombatant({ id: 'orc', name: 'Orco', side: 'enemy', maxHp: 50 }),
        ],
      },
      lastError: null,
    })
    renderMaster('/master/party')
    await screen.findByRole('article', { name: 'Lyra' })
    // The command is in the Regia.
    expect(screen.queryByRole('button', { name: 'Riposo' })).not.toBeInTheDocument()

    act(() => {
      battleStore.getState().dispatch({ type: 'END_ENCOUNTER' })
    })
    const editor = await screen.findByRole('article', { name: 'Lyra' })
    await waitFor(() => expect(within(editor).getByLabelText('PV attuali')).toHaveValue(9))
    expect(within(editor).getByLabelText('PM attuali')).toHaveValue(4)
    expect(await stored('lyra')).toMatchObject({ hp: 9, mp: 4 })

    await act(() => library.restParty())
    await waitFor(() => expect(within(editor).getByLabelText('PV attuali')).toHaveValue(40))
  })

  describe('the party formation', () => {
    const bastian = createUnit({ id: 'bastian', kind: 'party', name: 'Bastian', maxHp: 60 })

    const openLayout = async (user: ReturnType<typeof userEvent.setup>) => {
      const open = await screen.findByRole('button', { name: 'Disposizione incontro' })
      await waitFor(() => expect(open).toBeEnabled())
      await user.click(open)
      return screen.findByRole('dialog', { name: 'Anteprima live' })
    }

    it('needs someone in the party', async () => {
      renderMaster('/master/party')
      expect(await screen.findByRole('button', { name: 'Disposizione incontro' })).toBeDisabled()
    })

    it('is set once for every encounter, and saves by itself', async () => {
      await library.saveUnit(lyra)
      await library.saveUnit(bastian)
      const user = userEvent.setup()
      renderMaster('/master/party')
      const preview = await openLayout(user)
      const list = within(preview).getByRole('navigation', { name: 'Sprite della scena' })
      await user.click(within(list).getByRole('button', { name: /^Lyra/ }))
      await user.keyboard('f{PageUp}{ArrowUp}')

      await waitFor(async () =>
        expect((await stored('lyra'))?.formation).toMatchObject({
          transform: expect.anything(),
          depth: 1,
          flip: true,
        }),
      )
      expect((await stored('bastian'))?.formation.transform).toBeNull()

      // Back to the automatic formation: the place is forgotten in the library too.
      await user.keyboard('0')
      await waitFor(async () =>
        expect((await stored('lyra'))?.formation).toEqual({
          transform: null,
          depth: null,
          flip: true,
        }),
      )
    })

    it('hides someone only in the preview, as if they were not there', async () => {
      await library.saveUnit(lyra)
      await library.saveUnit(bastian)
      const user = userEvent.setup()
      renderMaster('/master/party')
      let preview = await openLayout(user)
      const mentions = () => within(preview).queryAllByText('Bastian').length
      const before = mentions()
      await user.click(within(preview).getByRole('button', { name: 'Nascondi Bastian' }))
      expect(mentions()).toBeLessThan(before)
      expect(within(preview).getByRole('button', { name: 'Mostra Bastian' })).toBeInTheDocument()

      // Everyone hidden: the list stays, to bring them back.
      await user.click(within(preview).getByRole('button', { name: 'Nascondi Lyra' }))
      expect(within(preview).getByRole('button', { name: 'Mostra Lyra' })).toBeInTheDocument()

      await user.click(within(preview).getByRole('button', { name: 'Chiudi' }))
      expect(await stored('bastian')).toMatchObject({ fielded: true })
      preview = await openLayout(user)
      expect(within(preview).getByRole('button', { name: 'Nascondi Bastian' })).toBeInTheDocument()
    })
  })

  it('says who takes the field by default, from the list and from the sheet', async () => {
    await library.saveUnit(lyra)
    const user = userEvent.setup()
    renderMaster('/master/party')
    const inList = await screen.findByRole('checkbox', { name: 'Schiera Lyra di default' })
    const editor = await screen.findByRole('article', { name: 'Lyra' })
    const inSheet = within(editor).getByRole('switch', { name: /Schierato di default/ })
    expect(inList).toBeChecked()

    await user.click(inList)
    await waitFor(() => expect(inSheet).not.toBeChecked())
    // An edit of the sheet right after does not bring it back.
    await user.type(within(editor).getByLabelText('Nome'), 'n')
    await waitFor(async () =>
      expect(await stored('lyra')).toMatchObject({ name: 'Lyran', fielded: false }),
    )

    await user.click(inSheet)
    await waitFor(() => expect(inSheet).toBeChecked())
    expect(await stored('lyra')).toMatchObject({ name: 'Lyran', fielded: true })
  })

  it('an enemy has no default place on the field', async () => {
    await library.saveUnit(goblin)
    renderMaster('/master/enemies')
    const editor = await screen.findByRole('article', { name: 'Goblin' })
    expect(within(editor).queryByRole('switch', { name: /Schierato di default/ })).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Disposizione incontro' })).toBeNull()
  })
})
