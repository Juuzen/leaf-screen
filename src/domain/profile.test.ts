import { describe, expect, it } from 'vitest'

import { createProfile, derivedStats, ProfileSchema, type Profile } from './profile'

const queen: Profile = {
  ...createProfile(),
  level: 45,
  rank: 'champion3',
  attributes: { dexterity: 8, insight: 10, might: 6, willpower: 10 },
}

describe('derived stats of a profile', () => {
  it('multiplies PV by the soldiers a champion replaces and doubles its PM', () => {
    expect(derivedStats(queen)).toEqual({
      maxHp: 360,
      maxMp: 190,
      defense: 8,
      magicDefense: 10,
      initiative: 12,
    })
  })

  it('an elite has twice the PV and its own PM', () => {
    expect(derivedStats({ ...queen, rank: 'elite' })).toMatchObject({ maxHp: 240, maxMp: 95 })
  })

  it('adds the bonuses before the rank multiplies them', () => {
    expect(derivedStats({ ...queen, rank: 'elite', hpBonus: 10 }).maxHp).toBe(260)
    expect(derivedStats({ ...queen, mpBonus: 10 }).maxMp).toBe(210)
  })

  it('a defense is the die plus a bonus, or a fixed number', () => {
    const profile: Profile = {
      ...queen,
      defense: { base: 'fixed', value: 12 },
      magicDefense: { base: 'die', value: 2 },
    }
    expect(derivedStats(profile)).toMatchObject({ defense: 12, magicDefense: 12 })
  })

  it('initiative is half of Dexterity and Insight, plus what the rank and the bonus add', () => {
    const initiative = (changes: Partial<Profile>) =>
      derivedStats({ ...queen, ...changes }).initiative
    expect(initiative({ initiativeBonus: 4 })).toBe(16)
    expect(initiative({ rank: 'elite' })).toBe(11)
    expect(initiative({ rank: 'soldier' })).toBe(9)
    expect(initiative({ rank: 'soldier', initiativeBonus: -3 })).toBe(6)
  })

  it('a new profile is valid', () => {
    expect(ProfileSchema.safeParse(createProfile()).success).toBe(true)
  })
})
