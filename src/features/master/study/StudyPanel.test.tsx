import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { EMBER_WYRM } from '@/app/library/transfer/creatureFile.fixture'
import { parseCreature } from '@/app/library/transfer/creatureFile'
import { battleStore, showStore } from '@/app/store'
import {
  combatantFromUnit,
  createCombatant,
  createEmptyBattle,
  createEmptyShow,
  createUnit,
  type BattlePhase,
} from '@/domain'

import { useActionDraft } from '../action/actionDraft'
import { usePreviewWindow } from '../preview/previewWindowStore'
import { renderMaster } from '../renderMaster.test-utils'

const wyrm = parseCreature(JSON.stringify(EMBER_WYRM), {
  newId: () => crypto.randomUUID(),
  untitled: '?',
})
const lyra = createUnit({ id: 'lyra', kind: 'party', name: 'Lyra', maxHp: 40 })
const study = () => showStore.getState().show.study

function seed(phase: BattlePhase = 'active', mode: 'battle' | 'scene' = 'battle') {
  battleStore.setState({
    battle: {
      ...createEmptyBattle(),
      phase,
      combatants: [
        createCombatant(combatantFromUnit(lyra, 'lyra')),
        createCombatant(combatantFromUnit(wyrm, 'w1', 'Ember Wyrm 1')),
        createCombatant(combatantFromUnit(wyrm, 'w2', 'Ember Wyrm 2')),
        createCombatant({ id: 'q', name: 'Ombra', side: 'enemy', maxHp: 9 }),
      ],
    },
    lastError: null,
  })
  showStore.setState({ show: { ...createEmptyShow(), mode } })
}

async function selectCombatant(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name }))
  return screen.getByRole('region', { name: 'Dettaglio' })
}
const panel = () => screen.queryByRole('region', { name: /In onda: Studio/ })
const level = (name: RegExp) => within(panel()!).getByRole('radio', { name })
const current = () => panel()!.querySelector('[aria-current="true"]')

describe('studying an enemy in battle', () => {
  beforeEach(async () => {
    localStorage.clear()
    useActionDraft.setState(useActionDraft.getInitialState())
    usePreviewWindow.setState({ ...usePreviewWindow.getInitialState(), open: false })
    await library.db.units.clear()
    await Promise.all([library.saveUnit(wyrm), library.saveUnit(lyra)])
    seed()
  })

  it('goes on air at the first level, grows, and scrolls by entries', async () => {
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Ember Wyrm 1')
    const button = within(detail).getByRole('button', { name: 'Finestra di Studio' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await user.click(button)
    await waitFor(() => expect(study()).toMatchObject({ name: 'Ember Wyrm', level: 1 }))
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(within(panel()!).getByRole('button', { name: 'Voce precedente' })).toBeDisabled()
    expect(within(panel()!).getByRole('button', { name: 'Voce successiva' })).toBeDisabled()

    await waitFor(() => expect(level(/A\+B\+C/)).toBeEnabled())
    await user.click(level(/A\+B\+C/))
    await waitFor(() => expect(study()?.level).toBe(3))
    expect(current()).toHaveTextContent('Chi è')

    await user.click(within(panel()!).getByRole('button', { name: 'Voce successiva' }))
    expect(study()?.entryId).toBe('traits')
    await user.click(within(panel()!).getByRole('button', { name: 'Ash Fang' }))
    expect(current()).toHaveTextContent('Ash Fang')
    // What is only for the GM is no entry either.
    expect(within(panel()!).queryByRole('button', { name: 'Burrow' })).toBeNull()

    await user.click(within(panel()!).getByRole('button', { name: 'Chiudi lo studio' }))
    expect(study()).toBeNull()
    expect(panel()).toBeNull()
  })

  it('opens again at the level reached, from another copy too', async () => {
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Ember Wyrm 1')
    await user.click(within(detail).getByRole('button', { name: 'Finestra di Studio' }))
    await waitFor(() => expect(panel()).toBeInTheDocument())
    await waitFor(() => expect(level(/^A\+B ·/)).toBeEnabled())
    await user.click(level(/^A\+B ·/))
    await waitFor(() => expect(study()?.level).toBe(2))
    // Pressed again, the same button closes it.
    await user.click(within(detail).getByRole('button', { name: 'Finestra di Studio' }))
    expect(study()).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Altre azioni di Ember Wyrm 2' }))
    await user.click(screen.getByRole('menuitem', { name: 'Finestra di Studio' }))
    await waitFor(() => expect(study()).toMatchObject({ combatantId: 'w2', level: 2 }))
  })

  it('an enemy that left the field can still be scrolled and closed', async () => {
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Ember Wyrm 1')
    await user.click(within(detail).getByRole('button', { name: 'Finestra di Studio' }))
    await waitFor(() => expect(panel()).toBeInTheDocument())
    await waitFor(() => expect(level(/A\+B\+C/)).toBeEnabled())
    await user.click(level(/A\+B\+C/))
    await waitFor(() => expect(study()?.level).toBe(3))

    act(() => {
      battleStore.getState().dispatch({ type: 'REMOVE_COMBATANT', id: 'w1' })
    })
    expect(level(/^A ·/)).toBeDisabled()
    await user.click(within(panel()!).getByRole('button', { name: 'Voce successiva' }))
    expect(study()?.entryId).toBe('traits')
    await user.click(within(panel()!).getByRole('button', { name: 'Chiudi lo studio' }))
    expect(study()).toBeNull()
  })

  it('an enemy added on the fly has the first level only', async () => {
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Ombra')
    await user.click(within(detail).getByRole('button', { name: 'Finestra di Studio' }))
    await waitFor(() => expect(study()).toMatchObject({ name: 'Ombra', level: 1 }))
    expect(level(/^A ·/)).toBeEnabled()
    expect(level(/^A\+B ·/)).toBeDisabled()
    expect(level(/A\+B\+C/)).toBeDisabled()
  })

  it('shows and hides the quick info of one enemy from the detail', async () => {
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Ember Wyrm 1')
    const revealed = () => battleStore.getState().battle.combatants.map((c) => c.revealStats)
    await user.click(within(detail).getByRole('button', { name: 'Mostra PV/PM ai giocatori' }))
    expect(revealed()).toEqual([false, true, false, false])
    await user.click(within(detail).getByRole('button', { name: 'Nascondi PV/PM ai giocatori' }))
    expect(revealed()).toEqual([false, false, false, false])
  })

  it('keeps the special rules at hand for the GM', async () => {
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Ember Wyrm 1')
    const sheet = (await within(detail).findByText('Scheda')).closest('details')!
    expect(sheet).toHaveTextContent('Campione (3)')
    expect(sheet).toHaveTextContent('DES d8 · INT d10 · VIG d6 · VOL d10')
    expect(sheet).toHaveTextContent('DIF 8 · D.MAG 10 · Iniziativa 16')
    // What an attack rolls, also when it has nothing else to say.
    const attacks = within(sheet).getByRole('region', { name: 'Attacchi e incantesimi' })
    expect(attacks).toHaveTextContent('Ash Fang[VIG + INT] +4[TM + 20] Veleno')
    expect(attacks).toHaveTextContent('Scorching Gale[INT + VOL] +4[TM + 15] Aria')
    expect(attacks).not.toHaveTextContent('Burrow')
    const titles = within(sheet).getAllByRole('heading', { level: 4 })
    expect(titles.map((h) => h.textContent)).toEqual([
      'Regole speciali',
      'Attacchi e incantesimi',
      'Altre azioni',
      'Note',
    ])
    expect(sheet).toHaveTextContent('Whoever touches it is burnt.')
    expect(sheet).toHaveTextContent('The wyrm goes under the ground.')
  })

  it('a character has neither button', async () => {
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Lyra')
    expect(within(detail).queryByRole('button', { name: 'Finestra di Studio' })).toBeNull()
    expect(within(detail).queryByRole('button', { name: /PV\/PM/ })).toBeNull()
  })

  it('waits for the battle, and for the screen, saying why', async () => {
    seed('preparation')
    const user = userEvent.setup()
    renderMaster()
    const detail = await selectCombatant(user, 'Ember Wyrm 1')
    const button = within(detail).getByRole('button', { name: 'Finestra di Studio' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', 'Si apre a battaglia iniziata.')
    act(() => seed('active', 'scene'))
    expect(button).toHaveAttribute('title', 'I giocatori vedono la scena, non la battaglia.')
    act(() => seed())
    expect(button).toBeEnabled()
  })
})
