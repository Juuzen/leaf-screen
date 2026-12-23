import { z } from 'zod'

import { AttributeSchema } from './profile'

/** SPIKE (companion): the full character sheet, party only. See docs/COMPANION_FEASIBILITY.md. */
export const DieSchema = z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)])
export type Die = z.infer<typeof DieSchema>

export const FEELINGS = [
  'admiration',
  'loyalty',
  'affection',
  'inferiority',
  'mistrust',
  'hatred',
] as const
export const BondSchema = z.object({
  name: z.string().trim().min(1).max(60),
  /** The bond is as strong as the feelings it holds. */
  feelings: z.array(z.enum(FEELINGS)).max(3),
})
export type Bond = z.infer<typeof BondSchema>

/** What the app can work out about an ability; whatever else it does is in `text`. */
export const AbilityRulesSchema = z.object({
  /** null = no check: it simply happens. */
  check: z
    .object({ attributes: z.tuple([AttributeSchema, AttributeSchema]), modifier: z.int() })
    .nullable(),
  /** null = no number, only statuses or text. */
  amount: z.object({ highRoll: z.boolean(), flat: z.int() }).nullable(),
  cost: z
    .object({ resource: z.enum(['mp', 'ip']), amount: z.int().min(0), perTarget: z.boolean() })
    .nullable(),
  maxTargets: z.int().min(1).max(10),
  text: z.string().max(4000),
})
export type AbilityRules = z.infer<typeof AbilityRulesSchema>

const text = (max: number) => z.string().max(max)
const count = z.int().min(0)

export const CharacterSchema = z.object({
  level: z.int().min(1).max(60),
  attributes: z.object({
    dexterity: DieSchema,
    insight: DieSchema,
    might: DieSchema,
    willpower: DieSchema,
  }),
  identity: text(200),
  theme: text(200),
  origin: text(200),
  bonds: z.array(BondSchema).max(6),
  fabulaPoints: count,
  ip: count,
  maxIp: count,
  defense: count,
  magicDefense: count,
  initiative: z.int(),
  exp: count,
  zenit: count,
  classes: z.array(
    z.object({
      name: text(60),
      level: z.int().min(0),
      skills: z.array(z.object({ name: text(80), level: count, text: text(4000) })),
    }),
  ),
  equipment: z.array(z.object({ name: text(80), equipped: z.boolean(), text: text(2000) })),
  /** Anything with no place of its own: Quirks, Zero Powers, house rules, Atlas classes. */
  sections: z.array(
    z.object({
      title: text(80),
      text: text(8000),
      counter: z.object({ value: count, max: z.int().min(1) }).nullable(),
    }),
  ),
  /** Unlike the sheet's `notes`, the player reads these. */
  playerNotes: text(8000),
})
export type Character = z.infer<typeof CharacterSchema>
