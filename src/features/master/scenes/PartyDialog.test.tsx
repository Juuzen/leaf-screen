import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore, showStore } from '@/app/store'
import { createEmptyBattle, createEmptyShow, createEncounter, createUnit } from '@/domain'

import {
  confirmParty,
  fakeDialogs,
  partyDialog as dialog,
  renderMaster,
} from '../renderMaster.test-utils'
import { useRegia } from '../stage/regiaStore'
import { usePartyChoice } from './useSendEncounter'

const lyra = createUnit({ id: 'lyra', kind: 'party', name: 'Lyra', maxHp: 40 })
const bastian = createUnit({ id: 'bastian', kind: 'party', name: 'Bastian', maxHp: 60 })
const odo = createUnit({ id: 'odo', kind: 'party', name: 'Odo', maxHp: 50, fielded: false })

const battle = () => battleStore.getState().battle
const allies = () =>
  battle()
    .combatants.filter((c) => c.side === 'ally')
    .map((c) => c.name)
const box = async (name: RegExp) => within(await dialog()).getByRole('checkbox', { name })

describe('choosing the party of an encounter', () => {
  beforeEach(async () => {
    localStorage.clear()
    fakeDialogs()
    usePartyChoice.setState({ encounter: null })
    battleStore.setState({ battle: createEmptyBattle(), lastError: null })
    showStore.setState({ show: createEmptyShow() })
    useRegia.setState({ areaId: null, sceneId: null })
    await Promise.all([library.db.units, library.db.scenes, library.db.areas].map((t) => t.clear()))
    for (const unit of [lyra, bastian, odo]) await library.saveUnit(unit)
    const porto = await library.createArea('Porto')
    await library.addScene(createEncounter('agguato', 'Agguato'), porto.id)
  })

  it('starts from who takes the field by default, for this battle only', async () => {
    const user = userEvent.setup()
    renderMaster('/master/encounters')
    await user.click(await screen.findByRole('button', { name: 'Manda in onda' }))
    expect(await dialog()).toHaveTextContent('Agguato')
    expect(battle().phase).toBe('idle')
    expect(await box(/Lyra/)).toBeChecked()
    expect(await box(/Bastian/)).toBeChecked()
    expect(await box(/Odo/)).not.toBeChecked()

    await user.click(await box(/Bastian/))
    await user.click(await box(/Odo/))
    await confirmParty(user)
    await screen.findByRole('region', { name: 'Campo' })
    expect(allies()).toEqual(['Lyra', 'Odo'])
    const party = await library.listUnits('party')
    expect(party.map((u) => [u.name, u.fielded])).toEqual([
      ['Bastian', true],
      ['Lyra', true],
      ['Odo', false],
    ])
    expect(screen.queryByRole('dialog', { name: 'Chi scende in campo?' })).toBeNull()
  })

  it('from the Regia, Enter asks and Enter again sends; giving up starts nothing', async () => {
    const user = userEvent.setup()
    renderMaster('/master/stage')
    const card = () => screen.findByRole('button', { name: 'Agguato' })
    ;(await card()).focus()
    await user.keyboard('{Enter}')
    await user.click(within(await dialog()).getByRole('button', { name: 'Annulla' }))
    expect(battle().phase).toBe('idle')

    ;(await card()).focus()
    await user.keyboard('{Enter}')
    await waitFor(async () =>
      expect(within(await dialog()).getByRole('button', { name: 'Manda in onda' })).toHaveFocus(),
    )
    await user.keyboard('{Enter}')
    await waitFor(() => expect(battle().phase).toBe('active'))
    expect(allies()).toEqual(['Bastian', 'Lyra'])
  })

  it('can send the enemies alone', async () => {
    const user = userEvent.setup()
    renderMaster('/master/encounters')
    await user.click(await screen.findByRole('button', { name: 'Manda in onda' }))
    await user.click(await box(/Lyra/))
    await user.click(await box(/Bastian/))
    expect(await dialog()).toHaveTextContent('Nessuno del party in campo.')
    await confirmParty(user)
    await waitFor(() => expect(battle().phase).toBe('active'))
    expect(allies()).toEqual([])
  })

  it('after a battle just ended, shows the PV the party has left', async () => {
    const user = userEvent.setup()
    const router = renderMaster('/master/encounters')
    await user.click(await screen.findByRole('button', { name: 'Manda in onda' }))
    await confirmParty(user)
    await waitFor(() => expect(battle().phase).toBe('active'))
    act(() => {
      const { dispatch } = battleStore.getState()
      dispatch({ type: 'DAMAGE', id: battle().combatants[1]!.id, amount: 33 })
      dispatch({ type: 'END_BATTLE', outcome: { kind: 'flee', text: '' }, now: Date.now() })
    })
    await act(() => router.navigate('/master/encounters'))
    await user.click(await screen.findByRole('button', { name: 'Manda in onda' }))
    expect(await box(/Lyra/)).toHaveAccessibleName(/7\/40/)
  })

  it('does not ask over a battle in progress: it says why it cannot', async () => {
    battleStore.setState({ battle: { ...createEmptyBattle('Altra'), phase: 'active' } })
    const user = userEvent.setup()
    renderMaster('/master/stage')
    await user.dblClick(await screen.findByRole('button', { name: 'Agguato' }))
    await waitFor(() => expect(battleStore.getState().lastError?.code).toBe('BATTLE_IN_PROGRESS'))
    expect(screen.queryByRole('dialog', { name: 'Chi scende in campo?' })).toBeNull()
  })
})
