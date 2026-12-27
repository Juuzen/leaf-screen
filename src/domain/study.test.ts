import { describe, expect, it } from 'vitest'

import { applyCommand, type BattleCommand } from './commands'
import { createCombatant, type Combatant } from './combatant'
import { createEmptyBattle, type BattleState } from './battle'
import { createProfile } from './profile'
import { projectForPlayers } from './projection'
import { resolveLiveScene, applyShowCommand, createEmptyShow, type ShowState } from './show'
import { DEFAULT_SHOW_DEFAULTS } from './showDefaults'
import { createNarrativeScene, type NarrativeScene } from './scene'
import { availableLevels, splitText, studyEntries, studyOf } from './study'
import { AbilitySchema, combatantFromUnit, createUnit, UnitSchema } from './unit'

const ability = (id: string, fields: object = {}) =>
  AbilitySchema.parse({
    id,
    name: id,
    effect: null,
    kind: null,
    statuses: [],
    mpCostHint: null,
    amountHint: null,
    ...fields,
  })

const wyrm = UnitSchema.parse(
  createUnit({
    id: 'wyrm',
    kind: 'enemy',
    name: 'Viverna',
    maxHp: 100,
    maxMp: 40,
    abilities: [
      ability('fang', {
        type: 'melee',
        kind: 'damage',
        check: { attributes: ['might', 'might'], bonus: 1 },
        amountHint: 10,
        text: 'Morde.',
      }),
      ability('burrow', { type: 'other', text: 'SEGRETO-AZIONE' }),
      // The amount of a sheet made by hand is a reminder for the GM, not a formula.
      ability('rain', { type: 'offensiveSpell', kind: 'damage', mpCostHint: 10, amountHint: 33 }),
    ],
    profile: {
      ...createProfile(),
      rank: 'elite',
      traits: 'Paziente',
      affinities: { ice: 'vulnerable' },
      statusImmunities: ['weak'],
      rules: [
        { id: 'r', name: 'SEGRETO-REGOLA', text: 'SEGRETO-TESTO', section: 'special' },
        { id: 'g', name: 'SEGRETO-SCUDO', text: '', section: 'gear' },
      ],
      villain: 'supreme',
      phases: 2,
      multipart: 'SEGRETO-PARTI',
    },
  }),
)
const first: Combatant = createCombatant(combatantFromUnit(wyrm, 'w1', 'Viverna 1'))
const quick: Combatant = createCombatant({ id: 'q', name: 'Ombra', side: 'enemy', maxHp: 9 })

describe('what a study shows', () => {
  it('level 1: who it is, and nothing of what is still unknown', () => {
    const study = studyOf(first, wyrm, 1)
    expect(study).toMatchObject({
      combatantId: 'w1',
      name: 'Viverna',
      level: 1,
      identity: { rank: 'elite', species: 'beast', maxHp: 100, maxMp: 40 },
      defenses: null,
      abilities: [],
    })
  })

  it('level 2 adds traits, attributes, defenses and affinities', () => {
    expect(studyOf(first, wyrm, 2)).toMatchObject({
      defenses: {
        traits: 'Paziente',
        defense: 8,
        magicDefense: 8,
        affinities: { ice: 'vulnerable' },
      },
      abilities: [],
    })
  })

  it('level 3 adds attacks and spells; other actions and special rules stay with the GM', () => {
    const study = studyOf(first, wyrm, 3)
    expect(study.abilities).toMatchObject([
      { name: 'fang', amount: 10, mpCost: null, parts: ['Morde.'] },
      { name: 'rain', amount: null, mpCost: 10, parts: [] },
    ])
    const sent = JSON.stringify(study)
    expect(sent).not.toContain('SEGRETO')
    for (const field of ['villain', 'phases', 'multipart', 'initiative']) {
      expect(sent).not.toContain(field)
    }
    expect(sent).not.toContain('statusImmunities')
  })

  it('offers only the levels a sheet has something for', () => {
    expect(availableLevels(wyrm)).toEqual([1, 2, 3])
    expect(availableLevels({ ...wyrm, profile: null })).toEqual([1, 3])
    expect(availableLevels({ ...wyrm, abilities: [ability('x', { type: 'other' })] })).toEqual([
      1, 2,
    ])
    expect(availableLevels(undefined)).toEqual([1])
  })

  it('an enemy without a sheet shows its name and maximums', () => {
    expect(studyOf(quick, undefined, 1)).toMatchObject({
      name: 'Ombra',
      identity: { rank: null, species: null, maxHp: 9, maxMp: 0 },
    })
  })
})

describe('entries of a study', () => {
  it('list what is shown, in order, one for each part of a long text', () => {
    const long = {
      ...wyrm,
      abilities: [ability('fang', { type: 'melee', text: 'Parola. '.repeat(250) })],
    }
    const study = studyOf(first, long, 3)
    const entries = studyEntries(study)
    expect(entries.slice(0, 4).map((e) => e.kind)).toEqual([
      'identity',
      'traits',
      'affinities',
      'ability',
    ])
    expect(entries.filter((e) => e.kind === 'ability')).toHaveLength(
      study.abilities[0]!.parts.length,
    )
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length)
    expect(studyEntries(studyOf(first, wyrm, 1)).map((e) => e.kind)).toEqual(['identity'])
  })
})

describe('splitText', () => {
  const words = (texts: string[]) => texts.join(' ').replaceAll('**', '').split(/\s+/)

  it('cuts at the end of a sentence and loses nothing', () => {
    const text = 'Una frase di prova, con qualche parola. '.repeat(50).trim()
    const parts = splitText(text)
    expect(parts.length).toBeGreaterThanOrEqual(3)
    expect(parts.every((p) => p.length <= 900 && p.endsWith('.'))).toBe(true)
    expect(words(parts)).toEqual(text.split(/\s+/))
  })

  it('without sentences it cuts between words, without words wherever it must', () => {
    const parts = splitText('parola '.repeat(300))
    expect(parts.every((p) => p.length <= 900 && p.endsWith('parola'))).toBe(true)
    const solid = splitText('x'.repeat(2000))
    expect(solid.join('')).toBe('x'.repeat(2000))
    expect(solid.every((p) => p.length <= 900)).toBe(true)
  })

  it('a text of many short lines is cut too: height counts, not only length', () => {
    const lines = Array.from({ length: 40 }, (_, i) => `riga ${i}`)
    const parts = splitText(lines.join('\n'))
    expect(parts.length).toBeGreaterThanOrEqual(4)
    expect(parts.join('\n')).toBe(lines.join('\n'))
  })

  it('bold that crosses a cut goes on in the next part', () => {
    const parts = splitText(`**${'parola '.repeat(200).trim()}**`)
    expect(parts.length).toBeGreaterThan(1)
    for (const part of parts) {
      expect(part.startsWith('**') && part.endsWith('**')).toBe(true)
      expect(part.length).toBeLessThanOrEqual(900)
    }
  })

  it('short and empty texts', () => {
    expect(splitText('Breve.')).toEqual(['Breve.'])
    expect(splitText('  ')).toEqual([])
  })
})

describe('the study on air', () => {
  const inBattle = applyShowCommand(createEmptyShow(), { type: 'ENTER_BATTLE' })
  const study = studyOf(first, wyrm, 3)
  const open = (state: ShowState = inBattle) =>
    applyShowCommand(state, { type: 'SET_STUDY', study })
  const goTo = (state: ShowState, entryId: string) =>
    applyShowCommand(state, { type: 'SET_STUDY_ENTRY', entryId })

  it('opens only over a battle, and moves only among its entries', () => {
    expect(open(createEmptyShow()).study).toBeNull()
    const shown = open()
    expect(shown.study?.entryId).toBe('identity')
    const moved = goTo(shown, 'traits')
    expect(moved.study?.entryId).toBe('traits')
    expect(goTo(moved, 'nope')).toBe(moved)
    expect(goTo(moved, 'traits')).toBe(moved)
    expect(goTo(inBattle, 'traits')).toBe(inBattle)
  })

  it('changing level keeps the entry on top while it is still there', () => {
    const moved = goTo(open(), 'traits')
    const lower = (level: 1 | 2) =>
      applyShowCommand(moved, { type: 'SET_STUDY', study: studyOf(first, wyrm, level) })
    expect(lower(2).study?.entryId).toBe('traits')
    expect(lower(1).study?.entryId).toBe('identity')
  })

  it('closes when the battle leaves the screen, and on command', () => {
    const scene = resolveLiveScene(
      {
        ...(createNarrativeScene('m', 'M') as NarrativeScene),
        areaId: 'a',
        order: 0,
        updatedAt: 0,
      },
      DEFAULT_SHOW_DEFAULTS,
    )
    expect(applyShowCommand(open(), { type: 'GO_LIVE', scene }).study).toBeNull()
    expect(applyShowCommand(open(), { type: 'EXIT_BATTLE' }).study).toBeNull()
    expect(applyShowCommand(open(), { type: 'SET_STUDY', study: null }).study).toBeNull()
    expect(applyShowCommand(inBattle, { type: 'SET_STUDY', study: null })).toBe(inBattle)
  })
})

describe('levels remembered in battle', () => {
  const second = createCombatant(combatantFromUnit(wyrm, 'w2', 'Viverna 2'))
  const fight: BattleState = {
    ...createEmptyBattle(),
    phase: 'active',
    combatants: [first, second, quick],
  }
  const run = (state: BattleState, command: BattleCommand) => {
    const result = applyCommand(state, command)
    if (!result.ok) throw new Error(result.error.message)
    return result.state
  }

  it('are shared by the copies of a sheet and never sent to the players', () => {
    const known = run(fight, { type: 'SET_STUDY_LEVEL', id: 'w1', level: 2 })
    expect(known.studied).toEqual({ 'unit:wyrm': 2 })
    expect(run(known, { type: 'SET_STUDY_LEVEL', id: 'w2', level: 2 })).toBe(known)
    expect(projectForPlayers(known).studied).toEqual({})
    expect(applyCommand(fight, { type: 'SET_STUDY_LEVEL', id: 'zz', level: 2 }).ok).toBe(false)
  })

  it('are forgotten when the encounter ends', () => {
    const known = run(fight, { type: 'SET_STUDY_LEVEL', id: 'w1', level: 2 })
    expect(run(known, { type: 'END_ENCOUNTER' }).studied).toEqual({})
  })
})
