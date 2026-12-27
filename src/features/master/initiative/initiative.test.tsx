import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { battleStore } from '@/app/store'
import { createCombatant, createEmptyBattle, type BattleState, type Side } from '@/domain'

import { useActionDraft } from '../action/actionDraft'
import { renderMaster } from '../renderMaster.test-utils'

const battle = () => battleStore.getState().battle
const taken = () => battle().initiative?.taken.map((t) => t.id)
const run = battleStore.getState().dispatch

function seed(first: Side | null = 'ally', state: Partial<BattleState> = {}) {
  battleStore.setState({
    battle: {
      ...createEmptyBattle(),
      phase: 'active',
      combatants: [
        createCombatant({ id: 'lyra', name: 'Lyra', side: 'ally', maxHp: 40 }),
        createCombatant({ id: 'kaito', name: 'Kaito', side: 'ally', maxHp: 40 }),
        createCombatant({ id: 'orc', name: 'Orco', side: 'enemy', maxHp: 50, turns: 2 }),
      ],
      ...state,
    },
    lastError: null,
  })
  if (first) run({ type: 'SET_INITIATIVE', first })
}

function setup() {
  const user = userEvent.setup()
  renderMaster()
  return user
}
type User = ReturnType<typeof setup>

const bar = () => screen.getByRole('region', { name: 'Iniziativa' })
const places = () =>
  within(within(bar()).getByRole('list', { name: 'Ordine dei turni' })).getAllByRole('listitem')
const detail = () => screen.getByRole('region', { name: 'Dettaglio' })
const button = (name: string) => within(detail()).getByRole('button', { name })
const advance = () => within(detail()).queryByRole('switch', { name: /Fa avanzare l'iniziativa/ })
const select = (user: User, name: string) => user.click(screen.getByRole('button', { name }))

beforeEach(() => {
  localStorage.clear()
  useActionDraft.setState(useActionDraft.getInitialState())
  seed()
})

describe('initiative bar', () => {
  it('asks who won the initiative, then shows the round', async () => {
    seed(null)
    const user = setup()
    expect(within(bar()).getByText("Chi ha l'iniziativa?")).toBeInTheDocument()
    await user.click(within(bar()).getByRole('button', { name: 'Nemici' }))

    expect(battle().initiative).toMatchObject({ first: 'enemy', round: 1 })
    expect(within(bar()).getByText('Round 1')).toBeInTheDocument()
    expect(places().map((p) => p.textContent)).toEqual(['N', 'P', 'N', 'P'])
    expect(places()[0]).toHaveAttribute('aria-current', 'step')
  })

  it('is there only while the battle is on', () => {
    seed(null, { phase: 'preparation' })
    setup()
    expect(screen.queryByRole('region', { name: 'Iniziativa' })).toBeNull()
  })

  it('frees the last turn, and only when there is one', async () => {
    const user = setup()
    const free = within(bar()).getByRole('button', { name: 'Libera ultimo turno' })
    expect(free).toBeDisabled()
    await select(user, 'Lyra')
    await user.click(button('Salta turno'))
    expect(taken()).toEqual(['lyra'])
    await user.click(free)
    expect(taken()).toEqual([])
  })

  it('starts over with the other side, or goes away', async () => {
    const user = setup()
    const menu = () =>
      user.click(within(bar()).getByRole('button', { name: "Altre azioni sull'iniziativa" }))
    await menu()
    await user.click(screen.getByRole('menuitem', { name: 'Ricomincia: prima i nemici' }))
    expect(battle().initiative).toMatchObject({ first: 'enemy', round: 1, taken: [] })
    await menu()
    await user.click(screen.getByRole('menuitem', { name: "Togli l'iniziativa" }))
    expect(battle().initiative).toBeNull()
  })
})

describe('taking a turn', () => {
  it('a common action takes the turn in one click, without a target', async () => {
    const user = setup()
    await select(user, 'Lyra')
    expect(advance()).toBeChecked()
    await user.click(button('Guardia'))
    expect(taken()).toEqual(['lyra'])
  })

  it('sends the common action to the players, with its name', async () => {
    const names: string[] = []
    const stop = battleStore.changes.subscribe(({ events }) => {
      for (const e of events) if (e.type === 'ACTION_PERFORMED') names.push(e.name)
    })
    const user = setup()
    await select(user, 'Lyra')
    for (const name of ['Guardia', 'Obiettivo', 'Studio', 'Equipaggiamento']) {
      await user.click(button(name))
    }
    stop()
    expect(names).toEqual(['Guardia', 'Obiettivo', 'Studio', 'Equipaggiamento'])
  })

  it('hindering goes through the composer and is not remembered as a free action', async () => {
    const user = setup()
    await select(user, 'Lyra')
    await user.click(button('Intralcio'))
    const composer = screen.getByRole('form', { name: 'Lyra agisce' })
    expect(within(composer).getByLabelText('Nome azione')).toHaveValue('Intralcio')
    await user.click(within(composer).getByRole('checkbox', { name: 'Bersaglio: Orco' }))
    await user.click(within(composer).getByRole('button', { name: 'Aggiungi Lento' }))
    await user.click(within(composer).getByRole('button', { name: 'Agisci' }))

    expect(battle().combatants.find((c) => c.id === 'orc')?.statuses).toEqual(['slow'])
    expect(battle().battleAbilities).toEqual({})
    expect(taken()).toEqual(['lyra'])
  })

  it('with the switch off the action leaves the turns alone; then it is on again', async () => {
    const user = setup()
    await select(user, 'Lyra')
    await user.click(advance()!)
    // The choice holds while going into the composer and back.
    await user.click(button('Intralcio'))
    expect(advance()).not.toBeChecked()
    await user.click(button('Abilità'))
    expect(advance()).not.toBeChecked()
    await user.click(button('Guardia'))
    expect(taken()).toEqual([])
    expect(advance()).toBeChecked()
  })

  it('warns when it is the other side: the action is done, the turns stay', async () => {
    const user = setup()
    await select(user, 'Orco')
    expect(within(detail()).getByRole('note')).toHaveTextContent('Tocca al party')
    expect(advance()).toBeNull()
    expect(button('Salta turno')).toBeDisabled()
    await user.click(button('Guardia'))
    expect(taken()).toEqual([])
  })

  it('warns when who acts has no turns left', async () => {
    run({ type: 'TAKE_TURN', id: 'lyra' })
    run({ type: 'TAKE_TURN', id: 'orc' })
    const user = setup()
    await select(user, 'Lyra')
    expect(within(detail()).getByRole('note')).toHaveTextContent('Lyra ha già agito')
    await user.click(button('Intralcio'))
    expect(within(detail()).getByRole('note')).toHaveTextContent('Lyra ha già agito')
  })

  it('says nothing of turns without an initiative', async () => {
    seed(null)
    const user = setup()
    await select(user, 'Lyra')
    expect(advance()).toBeNull()
    expect(within(detail()).queryByRole('note')).toBeNull()
    expect(within(detail()).queryByRole('button', { name: 'Salta turno' })).toBeNull()
    expect(button('Guardia')).toBeEnabled()
  })
})

describe('turns of an enemy added on the fly', () => {
  it('asks for them only for enemies; empty means one', async () => {
    const user = setup()
    await user.click(
      within(screen.getByRole('region', { name: 'Campo' })).getByRole('button', {
        name: 'Schiera',
      }),
    )
    await user.click(screen.getByRole('tab', { name: 'Al volo' }))
    const form = () => screen.getByRole('form', { name: 'Aggiungi' })
    const add = async (name: string, turns: string) => {
      await user.type(within(form()).getByLabelText('Nome'), name)
      const hp = within(form()).getByLabelText('PV max')
      await user.clear(hp)
      await user.type(hp, '20')
      const field = within(form()).getByLabelText('Turni')
      await user.clear(field)
      if (turns) await user.type(field, turns)
      await user.click(within(form()).getByRole('button', { name: 'Aggiungi' }))
    }
    await add('Goblin', '')
    await add('Drago', '3')
    await add('Troppi', '9')
    const turns = Object.fromEntries(battle().combatants.map((c) => [c.name, c.turns]))
    expect(turns).toMatchObject({ Goblin: 1, Drago: 3 })
    expect(turns).not.toHaveProperty('Troppi')
    await waitFor(() => expect(places()).toHaveLength(8))
  })
})
