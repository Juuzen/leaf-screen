import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore } from '@/app/store'
import { createEmptyBattle, createEncounter } from '@/domain'

import { renderMaster } from '../renderMaster.test-utils'

describe('Encounters', () => {
  beforeEach(async () => {
    battleStore.setState({ battle: createEmptyBattle(), lastError: null })
    // Nobody in the party: nothing to choose, encounters start at once.
    await Promise.all([library.db.areas, library.db.scenes, library.db.units].map((t) => t.clear()))
  })

  it('lists every encounter with its area, or none', async () => {
    const porto = await library.createArea('Porto')
    await library.addScene(createEncounter('a', 'Agguato'), porto.id)
    await library.addScene(createEncounter('z', 'Zuffa'), null)
    renderMaster('/master/encounters')
    const region = await screen.findByRole('region', { name: 'Incontri' })
    const [first, second] = await within(region).findAllByRole('listitem')
    expect(first).toHaveTextContent('Agguato')
    await waitFor(() => expect(first).toHaveTextContent('Porto'))
    expect(second).toHaveTextContent(/Zuffa.*Senza area/)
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
    const row = async (name: string) =>
      (await screen.findByRole('region', { name: 'Incontri' })) &&
      (await screen.findByText(name)).closest('li')!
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
})
