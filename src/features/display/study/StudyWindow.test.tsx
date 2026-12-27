import { render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  AbilitySchema,
  applyShowCommand,
  combatantFromUnit,
  createCombatant,
  createEmptyBattle,
  createEmptyShow,
  createProfile,
  createUnit,
  studyOf,
  type ShowState,
  type StudyLevel,
} from '@/domain'

import { ProgramScreen } from '../program/ProgramScreen'

const fang = AbilitySchema.parse({
  id: 'fang',
  name: 'Zanna di cenere',
  effect: null,
  kind: 'damage',
  statuses: [],
  mpCostHint: null,
  amountHint: 20,
  type: 'melee',
  element: 'poison',
  check: { attributes: ['might', 'insight'], bonus: 4 },
  text: 'Ha **multi (3)**.',
})
const wyrm = createUnit({
  id: 'wyrm',
  kind: 'enemy',
  name: 'Viverna',
  maxHp: 360,
  maxMp: 190,
  abilities: [fang],
  profile: {
    ...createProfile(),
    rank: 'champion3',
    species: 'monster',
    traits: 'Paziente, alata',
    attributes: { dexterity: 8, insight: 10, might: 6, willpower: 10 },
    affinities: { ice: 'vulnerable' },
  },
})
const combatant = createCombatant(combatantFromUnit(wyrm, 'w1', 'Viverna 1'))
const battle = { ...createEmptyBattle(), phase: 'active' as const, combatants: [combatant] }

const inBattle = applyShowCommand(createEmptyShow(), { type: 'ENTER_BATTLE' })
const studying = (level: StudyLevel) =>
  applyShowCommand(inBattle, { type: 'SET_STUDY', study: studyOf(combatant, wyrm, level) })
const ui = (show: ShowState) => <ProgramScreen battle={battle} show={show} />
const studyWindow = () => screen.queryByRole('region', { name: 'Studio: Viverna' })

afterEach(() => vi.restoreAllMocks())

describe('study window', () => {
  it('level 1 shows who the enemy is, and nothing more', () => {
    render(ui(studying(1)))
    const shown = studyWindow()!
    expect(shown).toHaveTextContent('Campione (3)')
    expect(shown).toHaveTextContent('Mostro')
    expect(shown).toHaveTextContent('360')
    expect(shown).toHaveTextContent('190')
    expect(shown).not.toHaveTextContent('Paziente')
  })

  it('level 3 adds defenses, affinities and abilities, with their bold', () => {
    render(ui(studying(3)))
    const shown = studyWindow()!
    expect(shown).toHaveTextContent('Paziente, alata')
    expect(shown).toHaveTextContent('d8')
    const ice = within(shown).getByText('Ghiaccio').closest('li')!
    expect(ice).toHaveTextContent('VU')
    expect(within(shown).getByText('Fuoco').closest('li')).toHaveTextContent('—')
    expect(shown).toHaveTextContent('[VIG + INT] +4')
    expect(shown).toHaveTextContent('[TM + 20]')
    expect(within(shown).getByText('multi (3)').tagName).toBe('STRONG')
    expect(shown).not.toHaveTextContent('**')
  })

  it('an enemy without a profile has only its maximums', () => {
    const bare = studyOf(combatant, { ...wyrm, profile: null }, 1)
    render(ui(applyShowCommand(inBattle, { type: 'SET_STUDY', study: bare })))
    expect(studyWindow()).toHaveTextContent('360')
    expect(studyWindow()).not.toHaveTextContent('Rango')
  })

  it('is not there without a study, and goes away when it closes', async () => {
    const { rerender } = render(ui(inBattle))
    expect(studyWindow()).toBeNull()
    rerender(ui(studying(1)))
    expect(studyWindow()).toBeInTheDocument()
    rerender(ui(inBattle))
    await waitFor(() => expect(studyWindow()).toBeNull())
  })

  it('stays under the black screen', () => {
    render(ui(applyShowCommand(studying(1), { type: 'SET_BLACKOUT', on: true })))
    const order = studyWindow()!.compareDocumentPosition(screen.getByTestId('blackout'))
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('brings the chosen entry to the top', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return { traits: 180, affinities: 420 }[this.dataset.entry ?? ''] ?? 0
    })
    const { rerender } = render(ui(studying(2)))
    const goTo = (entryId: string) =>
      rerender(ui(applyShowCommand(studying(2), { type: 'SET_STUDY_ENTRY', entryId })))
    goTo('affinities')
    expect(screen.getByTestId('study-body').scrollTop).toBe(420)
    goTo('traits')
    expect(screen.getByTestId('study-body').scrollTop).toBe(180)
  })
})
