import { z } from 'zod'

import type { Combatant } from './combatant'
import { derivedStats, ProfileSchema, RankSchema, SpeciesSchema } from './profile'
import { AbilitySchema, type Ability, type Unit } from './unit'

/**
 * How much of an enemy the players have learnt, each level on top of the one before.
 * 1: rank, species, maximum HP and MP. 2: traits, attributes, defenses, affinities.
 * 3: attacks and spells.
 */
export const StudyLevelSchema = z.literal([1, 2, 3])
export type StudyLevel = z.infer<typeof StudyLevelSchema>

const StudyAbilitySchema = AbilitySchema.pick({
  id: true,
  name: true,
  type: true,
  check: true,
  element: true,
  target: true,
  duration: true,
}).extend({
  /** Added to the high roll. */
  amount: z.int().min(0).nullable(),
  mpCost: z.int().min(0).nullable(),
  /** The text, cut into pieces that fit the window. */
  parts: z.array(z.string()),
})
export type StudyAbility = z.infer<typeof StudyAbilitySchema>

/**
 * The study window on the player screen, as a snapshot with only what its level reveals: what
 * is still unknown (or only for the GM) never leaves the Master.
 */
export const LiveStudySchema = z.object({
  combatantId: z.string().min(1),
  name: z.string(),
  level: StudyLevelSchema,
  /** The entry at the top of the window: see `studyEntries`. */
  entryId: z.string().min(1),
  identity: z.object({
    /** null = an enemy without a profile. */
    rank: RankSchema.nullable(),
    species: SpeciesSchema.nullable(),
    maxHp: z.int().min(1),
    maxMp: z.int().min(0),
  }),
  defenses: ProfileSchema.pick({ traits: true, attributes: true, affinities: true })
    .extend({ defense: z.int().min(0), magicDefense: z.int().min(0) })
    .nullable(),
  abilities: z.array(StudyAbilitySchema),
})
export type LiveStudy = z.infer<typeof LiveStudySchema>

const FIRST_ENTRY = 'identity'

/** Attacks and spells: the other actions stay a surprise. */
export const isStudied = ({ type }: Pick<Ability, 'type'>) => type !== null && type !== 'other'

/** The levels that would show something: the first one always does. */
export function availableLevels(unit: Unit | undefined): StudyLevel[] {
  const levels: StudyLevel[] = [1]
  if (unit?.profile) levels.push(2)
  if (unit?.abilities.some(isStudied)) levels.push(3)
  return levels
}

/** What there is to read of an ability. */
export function studyAbility(ability: Ability): StudyAbility {
  const { id, name, type, check, element, target, duration } = ability
  return {
    id,
    name,
    type,
    check,
    element,
    target,
    duration,
    // Elsewhere the amount is only a reminder for the GM: it is damage when it is rolled.
    amount: check && ability.kind === 'damage' ? ability.amountHint : null,
    mpCost: ability.mpCostHint,
    parts: splitText(ability.text),
  }
}

/** What the players see of a combatant at a level; `unit` is its sheet, if it has one. */
export function studyOf(
  combatant: Pick<Combatant, 'id' | 'name' | 'maxHp' | 'maxMp'>,
  unit: Unit | undefined,
  level: StudyLevel,
): LiveStudy {
  const profile = unit?.profile ?? null
  const stats = profile && derivedStats(profile)
  return {
    combatantId: combatant.id,
    // The species is studied, not the copy: no number after the name.
    name: unit?.name ?? combatant.name,
    level,
    entryId: FIRST_ENTRY,
    identity: {
      rank: profile?.rank ?? null,
      species: profile?.species ?? null,
      maxHp: combatant.maxHp,
      maxMp: combatant.maxMp,
    },
    defenses:
      level >= 2 && profile && stats
        ? {
            traits: profile.traits,
            attributes: profile.attributes,
            affinities: profile.affinities,
            defense: stats.defense,
            magicDefense: stats.magicDefense,
          }
        : null,
    abilities: level >= 3 ? (unit?.abilities ?? []).filter(isStudied).map(studyAbility) : [],
  }
}

export type StudyEntry =
  | { id: string; kind: 'identity' | 'traits' | 'affinities' }
  /** One piece of an ability; `part` counts from 0. */
  | { id: string; kind: 'ability'; ability: StudyAbility; part: number; parts: number }

/**
 * The places the window can scroll to, in the order they are shown. The GM moves among them
 * without seeing the player screen, so each one is short enough to fit in the window.
 */
export function studyEntries(study: LiveStudy): StudyEntry[] {
  const entries: StudyEntry[] = [{ id: FIRST_ENTRY, kind: 'identity' }]
  if (study.defenses) {
    entries.push({ id: 'traits', kind: 'traits' }, { id: 'affinities', kind: 'affinities' })
  }
  for (const ability of study.abilities) {
    const parts = Math.max(1, ability.parts.length)
    for (let part = 0; part < parts; part++) {
      entries.push({ id: `ability:${ability.id}:${part}`, kind: 'ability', ability, part, parts })
    }
  }
  return entries
}

/** What fits in the window at its text size: so many characters, on so many lines of their own. */
const MAX_PART_LENGTH = 900
const MAX_PART_LINES = 8

/** Where to cut a text too long: after a sentence or a line, else between words. */
function cutPoint(head: string): number {
  let sentence = 0
  for (const match of head.matchAll(/[.!?…][^\s\w]*\s|\n/g)) {
    sentence = match.index + match[0].length
  }
  if (sentence > head.length / 2) return sentence
  return head.lastIndexOf(' ') + 1 || head.length
}

/** Cuts a text into pieces that fit the window, losing no word; bold goes on across a cut. */
export function splitText(text: string, max = MAX_PART_LENGTH): string[] {
  const parts: string[] = []
  let rest = text.trim()
  while (rest !== '') {
    const lines = rest.split('\n')
    if (rest.length <= max && lines.length <= MAX_PART_LINES) {
      parts.push(rest)
      break
    }
    // Two characters are left for the mark that closes a bold cut in half.
    const head = lines
      .slice(0, MAX_PART_LINES)
      .join('\n')
      .concat('\n')
      .slice(0, max - 2)
    const at = cutPoint(head)
    let part = rest.slice(0, at).trimEnd()
    rest = rest.slice(at).trimStart()
    if (part.split('**').length % 2 === 0) {
      part += '**'
      rest = `**${rest}`
    }
    parts.push(part)
  }
  return parts
}
