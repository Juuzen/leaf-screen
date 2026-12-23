import { describe, expect, it } from 'vitest'

import { library } from '@/app/library/library'
import { UnitSchema } from '@/domain'

import { importFultimator } from './importFultimator'
import { ATLAS_PC, CORE_PC, HOMEBREW_PC } from './samples'

/** Every text of the file, wherever it is. */
const texts = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []

const names = { attributes: ['dexterity', 'insight', 'might', 'willpower', 'will'] }
/** Words that become a choice of the sheet (an attribute, a damage type) and not a text. */
const CODES = new Set([...names.attributes, 'physical', 'default', 'pc'])

describe('importing from Fultimator', () => {
  it.each([
    ['core classes', CORE_PC],
    ['an Atlas class and a Quirk', ATLAS_PC],
    ['home-made content', HOMEBREW_PC],
  ])('keeps every text of a character with %s', async (_, pc) => {
    const { unit } = importFultimator(pc)
    expect(UnitSchema.safeParse(unit).error).toBeUndefined()
    const kept = JSON.stringify(unit)
    const lost = texts(pc).filter((t) => t && !CODES.has(t) && !kept.includes(t))
    expect(lost).toEqual([])

    await library.saveUnit(unit)
    expect((await library.getUnits([unit.id])).get(unit.id)?.character).toEqual(unit.character)
  })

  it('works out attacks and spells', () => {
    const { unit } = importFultimator(CORE_PC)
    expect(unit.abilities.map((a) => [a.name, a.rules])).toMatchObject([
      [
        'Spada di prova',
        {
          check: { attributes: ['dexterity', 'might'], modifier: 2 },
          amount: { highRoll: true, flat: 6 },
          cost: null,
        },
      ],
      [
        'Vampa',
        {
          check: { attributes: ['insight', 'willpower'], modifier: 2 },
          amount: { highRoll: true, flat: 15 },
          cost: { resource: 'mp', amount: 10, perTarget: true },
          maxTargets: 3,
        },
      ],
      ['Scudo', { check: null, amount: null }],
    ])
    expect(unit.character?.bonds[0]).toEqual({
      name: 'Mirto',
      feelings: ['admiration', 'loyalty'],
    })
    expect(unit.character).toMatchObject({ defense: 10, magicDefense: 10, ip: 5 })
  })

  it('says which fields it did not know', () => {
    expect(importFultimator(HOMEBREW_PC).unread).toEqual(['orologioDelDestino'])
    expect(importFultimator(CORE_PC).unread).toEqual([])
  })

  it('refuses what is not a character', () => {
    expect(() => importFultimator({ name: 'Goblin' })).toThrow(/lvl|info/)
  })

  it('leaves a sheet saved before the change as it was', () => {
    const { character: _, abilities, ...rest } = importFultimator(CORE_PC).unit
    const old = { ...rest, abilities: abilities.map(({ rules: __, ...a }) => a) }
    const read = UnitSchema.parse(old)
    expect(read.character).toBeNull()
    expect(read.abilities.every((a) => a.rules === null)).toBe(true)
  })
})
