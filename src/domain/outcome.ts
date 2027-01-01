import { z } from 'zod'

import { OutcomeMusicSchema } from './asset'
import type { BattleState } from './battle'
import { isKnockedOut } from './combatant'

/**
 * How a battle ended. Victory and defeat have their own banner style (and music); flee and
 * custom are plain text, custom with the GM's own words.
 */
export const OUTCOME_KINDS = ['victory', 'defeat', 'flee', 'custom'] as const
export const OutcomeKindSchema = z.enum(OUTCOME_KINDS)
export type OutcomeKind = z.infer<typeof OutcomeKindSchema>

/** The endings where a whole side is down: these have music too. */
export const SIDE_OUTCOMES = ['victory', 'defeat'] as const
export type SideOutcome = (typeof SIDE_OUTCOMES)[number]

export const MAX_OUTCOME_TEXT = 40

/** How long the banner stays before the players go back to the scene. */
export const DEFAULT_OUTCOME_SECONDS = 10
export const OutcomeSecondsSchema = z.number().min(1).max(300)

/** How long after the last animation a battle that ends by itself shows the banner. */
const DEFAULT_DELAY_SECONDS = 3
const DelaySecondsSchema = z.number().min(0).max(60)

const OutcomeTextSchema = z.string().trim().max(MAX_OUTCOME_TEXT)

/** How an ending shows, as in the settings: no text = the kind's own words ("Vittoria!"). */
const OutcomeLookSchema = z.object({ text: OutcomeTextSchema, seconds: OutcomeSecondsSchema })
/** With a whole side down the battle may end by itself. Older data does not say: it does. */
const SideLookSchema = OutcomeLookSchema.extend({
  auto: z.boolean().default(true),
  delaySeconds: DelaySecondsSchema.default(DEFAULT_DELAY_SECONDS),
})
export const OutcomeDefaultsSchema = z.object({
  victory: SideLookSchema,
  defeat: SideLookSchema,
  flee: OutcomeLookSchema,
  custom: OutcomeLookSchema,
})
export type OutcomeDefaults = z.infer<typeof OutcomeDefaultsSchema>

const DEFAULT_LOOK = { text: '', seconds: DEFAULT_OUTCOME_SECONDS }
const DEFAULT_SIDE_LOOK = {
  ...DEFAULT_LOOK,
  auto: true,
  delaySeconds: DEFAULT_DELAY_SECONDS,
}
export const DEFAULT_OUTCOMES: OutcomeDefaults = {
  victory: DEFAULT_SIDE_LOOK,
  defeat: DEFAULT_SIDE_LOOK,
  flee: DEFAULT_LOOK,
  custom: DEFAULT_LOOK,
}

/** The endings of one encounter: no text, or null, = as in the settings. */
const OwnLookSchema = z.object({
  text: OutcomeTextSchema,
  seconds: OutcomeSecondsSchema.nullable(),
})
/** Music without a file is a choice too: silence. */
const OwnSideLookSchema = OwnLookSchema.extend({
  music: OutcomeMusicSchema.nullable(),
  auto: z.boolean().nullable().default(null),
  delaySeconds: DelaySecondsSchema.nullable().default(null),
})
export const EncounterOutcomesSchema = z.object({
  victory: OwnSideLookSchema,
  defeat: OwnSideLookSchema,
  flee: OwnLookSchema,
  custom: OwnLookSchema,
})
export type EncounterOutcomes = z.infer<typeof EncounterOutcomesSchema>

const NO_OWN_LOOK = { text: '', seconds: null }
const NO_OWN_SIDE_LOOK = { ...NO_OWN_LOOK, music: null, auto: null, delaySeconds: null }
export const NO_OWN_OUTCOMES: EncounterOutcomes = {
  victory: NO_OWN_SIDE_LOOK,
  defeat: NO_OWN_SIDE_LOOK,
  flee: NO_OWN_LOOK,
  custom: NO_OWN_LOOK,
}

/** What an encounter says of its endings, and the settings for the rest. */
export function resolveOutcomes(own: EncounterOutcomes, general: OutcomeDefaults): OutcomeDefaults {
  const resolve = (kind: OutcomeKind) => ({
    text: own[kind].text || general[kind].text,
    seconds: own[kind].seconds ?? general[kind].seconds,
  })
  const resolveSide = (kind: SideOutcome) => ({
    ...resolve(kind),
    auto: own[kind].auto ?? general[kind].auto,
    delaySeconds: own[kind].delaySeconds ?? general[kind].delaySeconds,
  })
  return {
    victory: resolveSide('victory'),
    defeat: resolveSide('defeat'),
    flee: resolve('flee'),
    custom: resolve('custom'),
  }
}

export const OutcomeSchema = z
  .object({
    kind: OutcomeKindSchema,
    /** The banner's words; empty = the kind's default ("Vittoria!"). Custom needs its own. */
    text: OutcomeTextSchema,
  })
  .refine((o) => o.kind !== 'custom' || o.text.length > 0, {
    message: 'a custom outcome needs its text',
    path: ['text'],
  })
export type Outcome = z.infer<typeof OutcomeSchema>

/**
 * The obvious ending, if any: every enemy KO is a victory, the whole party KO a defeat (a
 * side with nobody on it does not count).
 */
export function suggestedOutcome(state: BattleState): SideOutcome | null {
  if (state.phase !== 'active') return null
  const allDown = (side: 'ally' | 'enemy') => {
    const fighters = state.combatants.filter((c) => c.side === side)
    return fighters.length > 0 && fighters.every(isKnockedOut)
  }
  if (allDown('ally')) return 'defeat'
  if (allDown('enemy')) return 'victory'
  return null
}

/** The ending this battle comes to by itself, if any; otherwise the GM calls it. */
export function autoOutcome(state: BattleState): SideOutcome | null {
  const kind = suggestedOutcome(state)
  return kind && state.outcomes[kind].auto ? kind : null
}
