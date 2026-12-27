import { z } from 'zod'

import { ELEMENTS } from './element'
import { StatusIdSchema } from './status'

/** The four attributes of a creature; each one is a die. */
export const ATTRIBUTES = ['dexterity', 'insight', 'might', 'willpower'] as const
export const AttributeSchema = z.enum(ATTRIBUTES)
export type Attribute = z.infer<typeof AttributeSchema>

export const DIE_SIZES = [6, 8, 10, 12] as const
export const DieSizeSchema = z.literal(DIE_SIZES)
export type DieSize = z.infer<typeof DieSizeSchema>

/** A champion's number is how many soldiers it replaces. */
export const RANKS = [
  'soldier',
  'elite',
  'champion1',
  'champion2',
  'champion3',
  'champion4',
  'champion5',
  'champion6',
] as const
export const RankSchema = z.enum(RANKS)
export type Rank = z.infer<typeof RankSchema>

export const SPECIES = [
  'beast',
  'construct',
  'demon',
  'elemental',
  'humanoid',
  'monster',
  'plant',
  'undead',
] as const
export const SpeciesSchema = z.enum(SPECIES)
export type Species = z.infer<typeof SpeciesSchema>

export const AFFINITIES = ['vulnerable', 'resistant', 'immune', 'absorbs'] as const
export const AffinitySchema = z.enum(AFFINITIES)
export type Affinity = z.infer<typeof AffinitySchema>

/** The damage types a creature can have an affinity to. */
export const AffinityElementSchema = z.enum(ELEMENTS).exclude(['nonElemental'])
export const AFFINITY_ELEMENTS = AffinityElementSchema.options
export type AffinityElement = z.infer<typeof AffinityElementSchema>

/** A villain of the story, by how much it weighs. */
export const VILLAINS = ['minor', 'major', 'supreme'] as const
export const VillainSchema = z.enum(VILLAINS)
export type Villain = z.infer<typeof VillainSchema>

/** The groups the entries only the GM reads are kept in. */
export const RULE_SECTIONS = ['special', 'gear', 'notes'] as const
export const RuleSectionSchema = z.enum(RULE_SECTIONS)
export type RuleSection = z.infer<typeof RuleSectionSchema>

/** A defense: the attribute's die plus `value`, or `value` alone (as with heavy armor). */
export const DefenseSchema = z.object({
  base: z.enum(['die', 'fixed']),
  value: z.int().min(0),
})
export type Defense = z.infer<typeof DefenseSchema>

export const MIN_LEVEL = 1
export const MAX_LEVEL = 99

/** What the rules know about an enemy. Its PV, PM, defenses and initiative come from here. */
export const ProfileSchema = z.object({
  level: z.int().min(MIN_LEVEL).max(MAX_LEVEL),
  rank: RankSchema,
  species: SpeciesSchema,
  traits: z.string().max(300),
  attributes: z.record(AttributeSchema, DieSizeSchema),
  /** Added before the rank multiplies. */
  hpBonus: z.int().min(0),
  mpBonus: z.int().min(0),
  defense: DefenseSchema,
  magicDefense: DefenseSchema,
  /** A damage type left out is neutral. */
  affinities: z.partialRecord(AffinityElementSchema, AffinitySchema),
  // From here on, GM only: the players never see any of it. Older profiles have only the
  // immunities and the rules, without a section.
  /** Can be negative, as with heavy armor. */
  initiativeBonus: z.int().default(0),
  /** null = not a villain. */
  villain: VillainSchema.nullable().default(null),
  /** 0 = not said. */
  phases: z.int().min(0).default(0),
  /** How it is split into parts, in the GM's words. */
  multipart: z.string().max(300).default(''),
  statusImmunities: z.array(StatusIdSchema),
  rules: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().trim().min(1).max(60),
      text: z.string().max(5000),
      section: RuleSectionSchema.default('special'),
    }),
  ),
})
export type Profile = z.infer<typeof ProfileSchema>

export function createProfile(): Profile {
  return {
    level: 5,
    rank: 'soldier',
    species: 'beast',
    traits: '',
    attributes: { dexterity: 8, insight: 8, might: 8, willpower: 8 },
    hpBonus: 0,
    mpBonus: 0,
    defense: { base: 'die', value: 0 },
    magicDefense: { base: 'die', value: 0 },
    affinities: {},
    initiativeBonus: 0,
    villain: null,
    phases: 0,
    multipart: '',
    statusImmunities: [],
    rules: [],
  }
}

/** How many soldiers a champion replaces; null for the other ranks. */
function championSize(rank: Rank): number | null {
  return rank.startsWith('champion') ? Number(rank.slice('champion'.length)) : null
}

/** How many times a rank acts in a round: as many as the soldiers it stands for. */
export const rankTurns = (rank: Rank): number => championSize(rank) ?? (rank === 'elite' ? 2 : 1)

const defenseValue = ({ base, value }: Defense, die: DieSize) =>
  base === 'fixed' ? value : die + value

export type DerivedStats = {
  maxHp: number
  maxMp: number
  defense: number
  magicDefense: number
  initiative: number
}

/** The numbers the rules give to a profile. Never stored apart from PV and PM on the sheet. */
export function derivedStats(profile: Profile): DerivedStats {
  const { level, rank, attributes } = profile
  const champion = championSize(rank)
  const hpFactor = rankTurns(rank)
  const rankInitiative = rank === 'soldier' ? 0 : hpFactor
  return {
    maxHp: (2 * level + 5 * attributes.might + profile.hpBonus) * hpFactor,
    maxMp: (level + 5 * attributes.willpower + profile.mpBonus) * (champion ? 2 : 1),
    defense: defenseValue(profile.defense, attributes.dexterity),
    magicDefense: defenseValue(profile.magicDefense, attributes.insight),
    initiative:
      (attributes.dexterity + attributes.insight) / 2 + rankInitiative + profile.initiativeBonus,
  }
}
