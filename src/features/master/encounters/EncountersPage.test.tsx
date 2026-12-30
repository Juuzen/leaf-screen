import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore } from '@/app/store'
import { createEmptyBattle, createEncounter, type NewScene } from '@/domain'

import { fakeDialogs, renderMaster } from '../renderMaster.test-utils'
import { useEncounterList } from './encounterList'

const add = (name: string, labels: string[] = [], areaId: string | null = null) =>
  library.addScene({ ...createEncounter(name, name), labels } as NewScene, areaId)
const table = () => screen.findByRole('table', { name: 'Incontri' })
const row = async (name: string) =>
  within(await table()).findByRole('row', { name: new RegExp(name) })
/** The encounters shown, top to bottom. */
const shown = () =>
  screen.queryAllByRole('rowheader').map((cell) => within(cell).getByRole('link').textContent)

describe('Encounters', () => {
  beforeEach(async () => {
    fakeDialogs()
    battleStore.setState({ battle: createEmptyBattle(), lastError: null })
    useEncounterList.setState(useEncounterList.getInitialState())
    // Nobody in the party: nothing to choose, encounters start at once.
    await Promise.all([library.db.areas, library.db.scenes, library.db.units].map((t) => t.clear()))
  })

  it('lists every encounter with its area, or none', async () => {
    const porto = await library.createArea('Porto')
    await library.addScene(createEncounter('a', 'Agguato'), porto.id)
    await library.addScene(createEncounter('z', 'Zuffa'), null)
    renderMaster('/master/encounters')
    await waitFor(async () => expect(await row('Agguato')).toHaveTextContent('Porto'))
    expect(await row('Zuffa')).toHaveTextContent('Senza area')
    expect(shown()).toEqual(['Agguato', 'Zuffa'])
  })

  it('creates one in no area, and coming back from its editor lands here', async () => {
    const user = userEvent.setup()
    const router = renderMaster('/master/encounters')
    await user.click(await screen.findByRole('button', { name: 'Nuovo incontro' }))
    expect(await screen.findByLabelText("Nome dell'incontro")).toHaveFocus()
    expect(await library.listEncounters()).toMatchObject([{ areaId: null }])
    await user.click(screen.getByRole('link', { name: 'Torna agli incontri' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/master/encounters'))
  })

  it('sends one on air, and no other until that battle is over', async () => {
    await library.addScene(createEncounter('a', 'Agguato'), null)
    await library.addScene(createEncounter('z', 'Zuffa'), null)
    const user = userEvent.setup()
    const router = renderMaster('/master/encounters')
    await user.click(within(await row('Agguato')).getByRole('button', { name: 'Manda in onda' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/master/battle'))

    await act(() => router.navigate('/master/encounters'))
    expect(within(await row('Agguato')).getByRole('button', { name: 'In onda ora' })).toBeDisabled()
    const other = within(await row('Zuffa')).getByRole('button', { name: 'Manda in onda' })
    expect(other).toBeDisabled()
    expect(screen.getByText(/C'è già una battaglia in corso/)).toBeInTheDocument()

    // With the banner up, the next one can take its place.
    act(() => {
      const outcome = { kind: 'victory', text: '' } as const
      battleStore.getState().dispatch({ type: 'END_BATTLE', outcome, now: Date.now() })
    })
    await user.click(other)
    await waitFor(() => expect(battleStore.getState().battle.encounterId).toBe('z'))
  })

  it('finds by name and by labels, and is found as it was left', async () => {
    await add('Agguato', ['Porto', 'Notte'])
    await add('Cripta', ['Notte'])
    await add('Zuffa')
    const user = userEvent.setup()
    const router = renderMaster('/master/encounters')
    const labels = await screen.findByRole('group', { name: 'Filtra per etichetta' })
    await user.click(within(labels).getByRole('button', { name: 'Notte' }))
    expect(shown()).toEqual(['Agguato', 'Cripta'])
    await user.click(within(labels).getByRole('button', { name: 'Porto' }))
    expect(shown()).toEqual(['Agguato'])
    await user.click(within(labels).getByRole('button', { name: 'Porto' }))
    await user.type(screen.getByRole('searchbox', { name: 'Cerca per nome' }), 'crip')
    expect(shown()).toEqual(['Cripta'])

    await user.click(screen.getByRole('link', { name: 'Cripta' }))
    await user.click(await screen.findByRole('link', { name: 'Torna agli incontri' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/master/encounters'))
    await table()
    expect(shown()).toEqual(['Cripta'])
  })

  it('clears the filters when nothing matches', async () => {
    await add('Agguato')
    const user = userEvent.setup()
    renderMaster('/master/encounters')
    await user.type(await screen.findByRole('searchbox', { name: 'Cerca per nome' }), 'drago')
    expect(screen.queryByRole('table')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Togli i filtri' }))
    expect(shown()).toEqual(['Agguato'])
  })

  it('no longer filters by a label that is gone', async () => {
    await add('Agguato', ['Notte'])
    await add('Zuffa')
    const user = userEvent.setup()
    renderMaster('/master/encounters')
    await user.click(await screen.findByRole('button', { name: 'Notte' }))
    expect(shown()).toEqual(['Agguato'])
    const encounter = (await library.getScene('Agguato'))!
    await library.saveScene({ ...encounter, labels: [] } as typeof encounter)
    await waitFor(() => expect(shown()).toEqual(['Agguato', 'Zuffa']))
  })

  it('shows ten at a time, and deletes from the menu of a row', async () => {
    for (let i = 1; i <= 11; i++) await add(`Incontro ${String(i).padStart(2, '0')}`)
    const user = userEvent.setup()
    renderMaster('/master/encounters')
    await table()
    expect(shown()).toHaveLength(10)
    expect(screen.getByText('1–10 di 11')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pagina precedente' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Pagina successiva' }))
    expect(shown()).toEqual(['Incontro 11'])

    // The last page is gone with its only row.
    await user.click(screen.getByRole('button', { name: 'Azioni per Incontro 11' }))
    await user.click(screen.getByRole('menuitem', { name: 'Elimina incontro' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Elimina incontro' }))
    await waitFor(() => expect(shown()).toHaveLength(10))
    expect(screen.queryByRole('button', { name: 'Pagina successiva' })).toBeNull()
  })
})
