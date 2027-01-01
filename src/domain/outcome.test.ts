import { describe, expect, it } from 'vitest'

import { createDefaultSoundSettings } from './asset'
import { createEmptyBattle, type BattleState } from './battle'
import { createCombatant } from './combatant'
import {
  autoOutcome,
  DEFAULT_OUTCOMES,
  EncounterOutcomesSchema,
  NO_OWN_OUTCOMES,
  OutcomeDefaultsSchema,
  OutcomeSchema,
  resolveOutcomes,
  suggestedOutcome,
  type EncounterOutcomes,
} from './outcome'
import { outcomeMusic } from './sounds'

const fighters = (heroHp: number, orcHp: number[]): BattleState => ({
  ...createEmptyBattle(),
  phase: 'active',
  combatants: [
    createCombatant({ id: 'hero', name: 'Lyra', side: 'ally', maxHp: 30, hp: heroHp }),
    ...orcHp.map((hp, i) =>
      createCombatant({ id: `orc${i}`, name: `Orco ${i + 1}`, side: 'enemy', maxHp: 30, hp }),
    ),
  ],
})

describe('suggestedOutcome', () => {
  it('suggests victory when every enemy is KO, defeat when the whole party is', () => {
    expect(suggestedOutcome(fighters(30, [0, 0]))).toBe('victory')
    expect(suggestedOutcome(fighters(30, [0, 5]))).toBeNull()
    expect(suggestedOutcome(fighters(0, [5]))).toBe('defeat')
  })

  it('needs someone on the side, and a battle in progress', () => {
    expect(suggestedOutcome(fighters(30, []))).toBeNull()
    expect(suggestedOutcome({ ...fighters(30, [0]), phase: 'idle' })).toBeNull()
  })
})

describe('autoOutcome', () => {
  it('is the obvious ending, unless the GM wants to call it', () => {
    const won = fighters(30, [0, 0])
    expect(autoOutcome(won)).toBe('victory')
    expect(autoOutcome(fighters(30, [0, 5]))).toBeNull()
    expect(autoOutcome({ ...won, phase: 'ended' })).toBeNull()
    const victory = { ...DEFAULT_OUTCOMES.victory, auto: false }
    const outcomes = { ...DEFAULT_OUTCOMES, victory }
    expect(autoOutcome({ ...won, outcomes })).toBeNull()
    expect(autoOutcome({ ...fighters(0, [5]), outcomes })).toBe('defeat')
  })
})

describe('outcomes saved before a battle could end by itself', () => {
  const look = { text: '', seconds: 10 }

  it('do, after three seconds', () => {
    const saved = { victory: look, defeat: look, flee: look, custom: look }
    const side = { ...look, auto: true, delaySeconds: 3 }
    expect(OutcomeDefaultsSchema.parse(saved)).toEqual({ ...saved, victory: side, defeat: side })
  })

  it('follow the general ones, in an encounter', () => {
    const own = { text: '', seconds: null }
    const side = { ...own, music: null }
    const saved = { victory: side, defeat: side, flee: own, custom: own }
    expect(EncounterOutcomesSchema.parse(saved)).toEqual(NO_OWN_OUTCOMES)
  })
})

describe('OutcomeSchema', () => {
  it('trims the text, and wants it for custom endings only', () => {
    expect(OutcomeSchema.parse({ kind: 'victory', text: ' ' })).toEqual({
      kind: 'victory',
      text: '',
    })
    expect(OutcomeSchema.safeParse({ kind: 'custom', text: '' }).success).toBe(false)
    expect(OutcomeSchema.safeParse({ kind: 'custom', text: 'Tregua' }).success).toBe(true)
  })
})

describe('resolveOutcomes', () => {
  const vinto = { ...DEFAULT_OUTCOMES.victory, text: 'Vinto', seconds: 20 }
  const general = { ...DEFAULT_OUTCOMES, victory: vinto }
  const own = (victory: Partial<EncounterOutcomes['victory']>): EncounterOutcomes => ({
    ...NO_OWN_OUTCOMES,
    victory: { ...NO_OWN_OUTCOMES.victory, ...victory },
  })

  it('takes from the encounter what it says, and the rest from the settings', () => {
    expect(resolveOutcomes(own({ text: 'Il drago cade!' }), general)).toEqual({
      ...DEFAULT_OUTCOMES,
      victory: { ...vinto, text: 'Il drago cade!' },
    })
    const changes = { seconds: 5, auto: false, delaySeconds: 0 }
    expect(resolveOutcomes(own(changes), general).victory).toEqual({ ...vinto, ...changes })
  })

  it('is the settings for an encounter with nothing of its own', () => {
    expect(resolveOutcomes(NO_OWN_OUTCOMES, general)).toEqual(general)
  })
})

describe('outcomeMusic', () => {
  const settings = createDefaultSoundSettings()
  settings.outcomes.victory = { assetId: 'fanfare', loop: false }
  const own = (music: EncounterOutcomes['victory']['music']): EncounterOutcomes => ({
    ...NO_OWN_OUTCOMES,
    victory: { ...NO_OWN_OUTCOMES.victory, music },
  })

  it('is the music chosen for victory and defeat; the other endings have none', () => {
    expect(outcomeMusic('victory', undefined, settings)?.assetId).toBe('fanfare')
    expect(outcomeMusic('defeat', undefined, settings)?.assetId).toBeNull()
    expect(outcomeMusic('flee', NO_OWN_OUTCOMES, settings)).toBeNull()
    expect(outcomeMusic(undefined, NO_OWN_OUTCOMES, settings)).toBeNull()
  })

  it("is the encounter's own when it has one, silence included", () => {
    const hymn = { assetId: 'hymn', loop: true }
    expect(outcomeMusic('victory', own(hymn), settings)).toEqual(hymn)
    expect(outcomeMusic('victory', own({ assetId: null, loop: false }), settings)).toEqual({
      assetId: null,
      loop: false,
    })
    expect(outcomeMusic('victory', own(null), settings)?.assetId).toBe('fanfare')
  })
})
