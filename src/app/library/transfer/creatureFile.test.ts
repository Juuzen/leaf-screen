import { describe, expect, it } from 'vitest'

import { derivedStats, UnitSchema, type Unit } from '@/domain'

import { CreatureFileError, parseCreature } from './creatureFile'
import { EMBER_WYRM } from './creatureFile.fixture'

const read = (creature: unknown): Unit => {
  let n = 0
  return parseCreature(JSON.stringify(creature), { newId: () => `id-${++n}`, untitled: 'Unnamed' })
}
const ability = (unit: Unit, name: string) => unit.abilities.find((a) => a.name === name)

describe('reading a creature', () => {
  const wyrm = read(EMBER_WYRM)

  it('fills the profile and works out PV, PM and defenses', () => {
    expect(UnitSchema.safeParse(wyrm).success).toBe(true)
    expect(wyrm).toMatchObject({
      kind: 'enemy',
      name: 'Ember Wyrm',
      tag: 'Volcano',
      notes: 'It sleeps under the ash.',
      maxHp: 360,
      hp: 360,
      maxMp: 190,
      mp: 190,
      profile: {
        level: 45,
        rank: 'champion3',
        species: 'monster',
        traits: 'Coiled, patient, smouldering',
        attributes: { dexterity: 8, insight: 10, might: 6, willpower: 10 },
        statusImmunities: ['weak', 'poisoned'],
      },
    })
    expect(wyrm.profile?.affinities).toEqual({
      fire: 'absorbs',
      ice: 'vulnerable',
      air: 'resistant',
      dark: 'immune',
    })
    expect(derivedStats(wyrm.profile!)).toMatchObject({
      defense: 8,
      magicDefense: 10,
      initiative: 16,
    })
  })

  it('keeps special rules and notes apart, for the GM', () => {
    expect(wyrm.profile?.rules.map((r) => [r.section, r.name, r.text])).toEqual([
      ['special', 'Smoulder', 'Whoever touches it is burnt.'],
      ['notes', 'Tactics', 'Opens with the rain.'],
    ])
  })

  it('turns attacks into abilities with their check, damage and effect', () => {
    expect(ability(wyrm, 'Ash Fang')).toMatchObject({
      type: 'melee',
      kind: 'damage',
      element: 'poison',
      amountHint: 20,
      check: { attributes: ['might', 'insight'], bonus: 4 },
      effect: 'ready:poison-cloud',
      text: 'This attack has **multi (3)**.\nIt ignores resistances.',
    })
    expect(ability(wyrm, 'Scorching Gale')).toMatchObject({
      type: 'ranged',
      element: 'air',
      amountHint: 15,
      check: { attributes: ['insight', 'willpower'], bonus: 4 },
      effect: 'ready:tornado',
    })
  })

  it('reads offensive spells with a check, and a cost that depends on the targets', () => {
    expect(ability(wyrm, 'Cinder Rain')).toMatchObject({
      type: 'offensiveSpell',
      kind: 'damage',
      element: 'fire',
      mpCostHint: 10,
      amountHint: null,
      check: { attributes: ['insight', 'willpower'], bonus: 4 },
      target: 'Up to three creatures',
      duration: 'Instantaneous',
      text: '**10 x T**\nEach target suffers 20 fire damage.',
    })
  })

  it('a spell that is not offensive has no check, and "physical" there means nothing', () => {
    expect(ability(wyrm, 'Molten Shell')).toMatchObject({
      type: 'spell',
      kind: null,
      element: null,
      effect: null,
      check: null,
      mpCostHint: 10,
      text: 'The wyrm hardens.',
    })
  })

  it('other actions are abilities of no type', () => {
    expect(ability(wyrm, 'Burrow')).toMatchObject({ type: 'other', kind: null, effect: null })
  })
})

describe('odd creatures', () => {
  const bare = {
    name: '',
    lvl: '20',
    species: 'Variant Humanoid',
    attributes: { dexterity: 10, insight: 8, might: 8, will: 6 },
  }

  it('reads a file with almost nothing in it', () => {
    expect(read(bare)).toMatchObject({
      name: 'Unnamed',
      maxHp: 80,
      maxMp: 50,
      abilities: [],
      profile: { rank: 'soldier', species: 'humanoid', rules: [] },
    })
  })

  it('takes numbers and texts written in another way', () => {
    const unit = read({
      ...bare,
      attributes: { dexterity: '10', insight: '8', might: '8', will: '6' },
      extra: { hp: '20', mp: '10', precision: true },
      attacks: [
        {
          name: 'Jab',
          range: 'melee',
          attr1: 'dexterity',
          attr2: 'might',
          type: 'physical',
          special: 'Quick.',
          flathit: '1',
          flatdmg: '5',
        },
        null,
      ],
      affinities: null,
      special: 'nothing',
    })
    expect(unit).toMatchObject({ maxHp: 100, maxMp: 60 })
    expect(unit.abilities).toHaveLength(1)
    expect(unit.abilities[0]).toMatchObject({ text: 'Quick.', amountHint: 15, check: { bonus: 6 } })
  })

  it('a weapon attack takes check, damage and type from the weapon', () => {
    const weapon = {
      name: 'Bow',
      att1: 'dexterity',
      att2: 'insight',
      prec: 1,
      damage: 8,
      type: 'physical',
      range: 'distance',
    }
    const unit = read({
      ...bare,
      weaponattacks: [{ name: 'Shot', weapon, extraDamage: true, special: [] }],
    })
    expect(unit.abilities[0]).toMatchObject({
      name: 'Shot',
      type: 'ranged',
      element: 'physical',
      effect: 'ready:arrow',
      amountHint: 18,
      check: { attributes: ['dexterity', 'insight'], bonus: 3 },
    })
  })

  it('gear is listed by name, each weapon once, and armor slows down', () => {
    const weapon = { name: 'Bow', att1: 'dexterity', att2: 'insight', prec: 0, damage: 8 }
    const armed = read({
      ...bare,
      extra: { init: true, extrainit: '2' },
      armor: { name: 'Steel plate', def: 11, defbonus: 0, mdefbonus: 0, init: -3 },
      shield: { name: 'Bronze shield', def: 0, defbonus: 2, mdefbonus: 0, init: 0 },
      weaponattacks: [
        { name: 'Shot', weapon },
        { name: 'Volley', weapon },
      ],
      raregear: [{ name: 'Ash ring', effect: 'It **glows**.' }],
    })
    expect(armed.profile?.rules.map((r) => [r.section, r.name, r.text])).toEqual([
      ['gear', 'Steel plate', ''],
      ['gear', 'Bronze shield', ''],
      ['gear', 'Bow', ''],
      ['gear', 'Ash ring', 'It **glows**.'],
    ])
    expect(armed.profile?.initiativeBonus).toBe(4 + 2 - 3)
  })

  it('gear without a number or a name is no gear', () => {
    const nothing = { def: 0, defbonus: 0, mdefbonus: 0, init: 0 }
    const bareHanded = read({
      ...bare,
      armor: { ...nothing, name: 'Nessuna armatura' },
      shield: { ...nothing, name: '', defbonus: 2 },
    })
    expect(bareHanded.profile?.rules).toEqual([])
  })

  it('reads how much of a villain it is, its phases and its parts', () => {
    const villain = { villain: 'supreme', phases: '2', multipart: 'Head and tail' }
    expect(read({ ...bare, ...villain }).profile).toMatchObject({
      villain: 'supreme',
      phases: 2,
      multipart: 'Head and tail',
    })
    for (const said of [{}, { villain: '', phases: '' }, { villain: 'other', phases: -1 }]) {
      expect(read({ ...bare, ...said }).profile).toMatchObject({
        villain: null,
        phases: 0,
        multipart: '',
      })
    }
  })

  it('keeps the rank of a champion, in a file without immunities nor tags', () => {
    const champion = read({
      ...bare,
      lvl: 50,
      rank: 'champion4',
      attributes: { dexterity: 10, insight: 6, might: 10, will: 10 },
      extra: { def: 4, mDef: 2 },
    })
    expect(champion).toMatchObject({ maxHp: 600, maxMp: 200, profile: { rank: 'champion4' } })
    expect(derivedStats(champion.profile!)).toMatchObject({
      defense: 14,
      magicDefense: 8,
      initiative: 12,
    })
  })

  it('an attack without damage leaves kind and amount unsaid', () => {
    const attack = {
      name: 'Glare',
      range: 'distance',
      attr1: 'insight',
      attr2: 'will',
      type: 'nodmg',
      special: [],
    }
    expect(read({ ...bare, attacks: [attack] }).abilities[0]).toMatchObject({
      kind: null,
      element: null,
      amountHint: null,
      effect: null,
    })
  })

  it('armor and overrides fix a defense, bonuses add to the die', () => {
    const armored = read({
      ...bare,
      armor: { def: 11, defbonus: 0, mdefbonus: 1 },
      shield: { def: 0, defbonus: 2, mdefbonus: 2 },
      extra: { def: 1 },
    })
    expect(armored.profile).toMatchObject({
      defense: { base: 'fixed', value: 14 },
      magicDefense: { base: 'die', value: 3 },
    })
    const overridden = read({
      ...bare,
      extra: { def: 13, defOverride: true, mDef: 9, mDefOverride: true },
      shield: { defbonus: 2, mdefbonus: 2 },
    })
    expect(overridden.profile).toMatchObject({
      defense: { base: 'fixed', value: 13 },
      magicDefense: { base: 'fixed', value: 9 },
    })
  })

  it('cuts what is longer than a sheet can hold', () => {
    const unit = read({
      ...bare,
      name: 'x'.repeat(80),
      description: 'y'.repeat(3000),
      actions: [{ name: 'z'.repeat(80), effect: 'w'.repeat(6000) }],
    })
    expect(unit.name).toHaveLength(60)
    expect(unit.notes).toHaveLength(2000)
    expect(unit.abilities[0]?.text).toHaveLength(5000)
  })
})

describe('files that are not an enemy', () => {
  const problemOf = (text: string) => {
    try {
      parseCreature(text, { newId: () => 'id', untitled: 'Unnamed' })
      return null
    } catch (error) {
      return error instanceof CreatureFileError ? error.problem : error
    }
  }

  it('says why each one is refused', () => {
    const { attributes: _attributes, ...incomplete } = EMBER_WYRM
    expect(problemOf('not json')).toBe('notCreature')
    expect(problemOf('[1, 2]')).toBe('notCreature')
    expect(problemOf(JSON.stringify({ ...EMBER_WYRM, dataType: 'pc' }))).toBe('notCreature')
    expect(problemOf(JSON.stringify({ ...EMBER_WYRM, rank: 'companion' }))).toBe('unsupportedRank')
    expect(problemOf(JSON.stringify(incomplete))).toBe('invalid')
    expect(problemOf(JSON.stringify({ ...EMBER_WYRM, lvl: 500 }))).toBe('invalid')
  })
})
