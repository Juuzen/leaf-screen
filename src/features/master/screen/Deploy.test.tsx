import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { battleStore } from '@/app/store'
import { NO_AUDIO, createEmptyBattle, createUnit, NO_OWN_OUTCOMES, type Encounter } from '@/domain'

import { useActionDraft } from '../action/actionDraft'
import { usePreviewWindow } from '../preview/previewWindowStore'
import { confirmParty, fakeDialogs, renderMaster } from '../renderMaster.test-utils'

const battle = () => battleStore.getState().battle
const names = (side: 'ally' | 'enemy') =>
  battle()
    .combatants.filter((c) => c.side === side)
    .map((c) => c.name)

const lyra = createUnit({
  id: 'lyra',
  kind: 'party',
  name: 'Lyra',
  maxHp: 40,
  maxMp: 30,
  hp: 18,
  mp: 6,
  abilities: [
    {
      id: 'fire',
      name: 'Palla di fuoco',
      effect: 'fire',
      soundAssetId: null,
      type: null,
      element: null,
      iterations: null,
      text: '',
      check: null,
      target: '',
      duration: '',
      kind: 'damage',
      statuses: ['shaken'],
      mpCostHint: 10,
      amountHint: 25,
    },
  ],
})
const bastian = createUnit({ id: 'bastian', kind: 'party', name: 'Bastian', maxHp: 60 })
const goblin = createUnit({ id: 'gob', kind: 'enemy', name: 'Goblin', maxHp: 20 })

const scene: Encounter = {
  id: 'porto',
  kind: 'battle',
  fadeSeconds: null,
  outcomes: NO_OWN_OUTCOMES,
  areaId: 'area',
  order: 0,
  name: 'Agguato al porto',
  labels: [],
  enemies: [{ unitId: 'gob', count: 2 }],
  backgroundAssetId: null,
  audio: NO_AUDIO,
  intro: null,
  effects: [],
  transition: null,
  layout: {},
  updatedAt: 0,
}

/** The panel for reinforcements, in a battle with nobody in it yet. */
async function openPanel(user: ReturnType<typeof userEvent.setup>, tab: string) {
  battleStore.setState({ battle: { ...createEmptyBattle(), phase: 'active' } })
  renderMaster()
  await user.click(await screen.findByRole('button', { name: 'Schiera' }))
  await user.click(await screen.findByRole('tab', { name: tab }))
}

describe('Deploy panel', () => {
  beforeEach(async () => {
    localStorage.clear()
    fakeDialogs()
    useActionDraft.setState(useActionDraft.getInitialState())
    usePreviewWindow.setState({ ...usePreviewWindow.getInitialState(), open: false })
    battleStore.setState({ battle: createEmptyBattle(), lastError: null })
    await library.db.units.clear()
    await library.db.scenes.clear()
    await Promise.all([lyra, bastian, goblin].map((u) => library.saveUnit(u)))
    await library.saveScene(scene)
  })

  it('with no battle the page offers the encounters: one goes on air from here', async () => {
    const user = userEvent.setup()
    renderMaster()
    const list = await screen.findByRole('list', { name: 'Nessuna battaglia in corso' })
    const row = within(list).getByText('Agguato al porto').closest('li')!
    await user.click(within(row).getByRole('button', { name: 'Manda in onda' }))
    await user.click(await screen.findByRole('checkbox', { name: /Bastian/ }))
    await confirmParty(user)

    await screen.findByRole('region', { name: 'Campo' })
    expect(battle()).toMatchObject({ name: 'Agguato al porto', phase: 'active' })
    expect(names('ally')).toEqual(['Lyra'])
    expect(names('enemy')).toEqual(['Goblin 1', 'Goblin 2'])
    expect(battle().combatants[0]).toMatchObject({ hp: 18, mp: 6, unitId: 'lyra' })
    expect(screen.getByRole('button', { name: 'Schiera' })).toBeInTheDocument()
  })

  it('says so when some sheets of the encounter are gone', async () => {
    await library.saveScene({ ...scene, enemies: [{ unitId: 'gone', count: 1 }] })
    const user = userEvent.setup()
    renderMaster()
    await user.click(await screen.findByRole('button', { name: 'Manda in onda' }))
    await confirmParty(user)
    expect(await screen.findByText(/1 scheda di questo incontro non esiste più/)).toBeVisible()
  })

  it('deploys party members once each, then the rest in one go', async () => {
    const user = userEvent.setup()
    await openPanel(user, 'Party')
    await user.click(await screen.findByRole('button', { name: 'Schiera Lyra' }))
    expect(names('ally')).toEqual(['Lyra'])
    expect(screen.queryByRole('button', { name: 'Schiera Lyra' })).not.toBeInTheDocument()
    expect(screen.getByText('In campo')).toBeInTheDocument()

    act(() => battleStore.setState({ battle: { ...battle(), combatants: [] } }))
    await user.click(await screen.findByRole('button', { name: 'Schiera tutto il party' }))
    expect(names('ally')).toEqual(['Bastian', 'Lyra'])
  })

  it('deploys enemies ×N, continuing the numbering already on the field', async () => {
    const user = userEvent.setup()
    await openPanel(user, 'Nemici')
    await user.click(await screen.findByRole('button', { name: 'Uno in più: Goblin' }))
    await user.click(screen.getByRole('button', { name: 'Uno in più: Goblin' }))
    await user.click(screen.getByRole('button', { name: 'Schiera ×3 Goblin' }))
    expect(names('enemy')).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3'])

    await user.click(screen.getByRole('button', { name: 'Uno in meno: Goblin' }))
    await user.click(screen.getByRole('button', { name: 'Uno in meno: Goblin' }))
    await user.click(screen.getByRole('button', { name: 'Schiera ×1 Goblin' }))
    expect(names('enemy')).toEqual(['Goblin 1', 'Goblin 2', 'Goblin 3', 'Goblin 4'])
  })
})
