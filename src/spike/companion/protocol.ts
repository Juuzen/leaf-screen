import { z } from 'zod'

import {
  AbilitySchema,
  BATTLE_PHASES,
  CharacterSchema,
  SideSchema,
  StatusIdSchema,
  type Roll,
} from '@/domain'

/**
 * SPIKE. Master ↔ phones, apart from the Display's protocol: each phone has its own view and
 * says only what its player wants; the Master rolls and decides.
 */
export const COMPANION_VERSION = 1
const v = z.literal(COMPANION_VERSION)
const id = z.string().min(1).max(80)

export const PhoneMessageSchema = z.discriminatedUnion('type', [
  /** `token`: made by the phone and kept there, so it finds its character again. */
  z.object({ v, type: z.literal('HELLO'), token: z.string().min(16).max(80) }),
  z.object({ v, type: z.literal('CLAIM'), unitId: id }),
  z.object({ v, type: z.literal('RELEASE') }),
  /** `requestId`: sent twice, it still rolls once. */
  z.object({
    v,
    type: z.literal('INTENT'),
    requestId: id,
    abilityId: id,
    targetIds: z.array(id).min(1).max(10),
  }),
  z.object({
    v,
    type: z.literal('TRAIT'),
    proposalId: id,
    dice: z
      .array(z.union([z.literal(0), z.literal(1)]))
      .min(1)
      .max(2),
  }),
  z.object({ v, type: z.literal('BOND'), proposalId: id, bond: z.int().min(0).max(5) }),
  z.object({ v, type: z.literal('SUBMIT'), proposalId: id }),
  z.object({ v, type: z.literal('PING'), at: z.number() }),
])
export type PhoneMessage = z.infer<typeof PhoneMessageSchema>
/** A phone message without its version, as the page writes it. */
export type PhoneRequest = PhoneMessage extends infer M
  ? M extends unknown
    ? Omit<M, 'v'>
    : never
  : never

const GaugeSchema = z.object({ value: z.int(), max: z.int() })
export const PublicCombatantSchema = z.object({
  id,
  name: z.string(),
  side: SideSchema,
  statuses: z.array(StatusIdSchema),
  crisis: z.boolean(),
  ko: z.boolean(),
  /** null = the GM has not revealed them: the number never leaves the Master. */
  hp: GaugeSchema.nullable(),
  mp: GaugeSchema.nullable(),
})
export type PublicCombatant = z.infer<typeof PublicCombatantSchema>

const RollSchema = z.custom<Roll>((r) => typeof r === 'object' && r !== null)

/** rolled: the player may still spend Fabula Points. pending: the GM has it. */
export const ProposalSchema = z.object({
  id,
  requestId: id,
  unitId: id,
  actorId: id,
  abilityId: id,
  targetIds: z.array(id),
  roll: RollSchema.nullable(),
  amount: z.int().min(0).nullable(),
  status: z.enum(['rolled', 'pending', 'approved', 'rejected']),
  at: z.number(),
})
export type Proposal = z.infer<typeof ProposalSchema>

export const PlayerSheetSchema = z.object({
  unitId: id,
  name: z.string(),
  hp: GaugeSchema,
  mp: GaugeSchema,
  /** Their id on the field; null = not in the encounter. */
  combatantId: id.nullable(),
  statuses: z.array(StatusIdSchema),
  character: CharacterSchema.nullable(),
  abilities: z.array(AbilitySchema),
})
export type PlayerSheet = z.infer<typeof PlayerSheetSchema>

export const NOTICES = [
  'taken',
  'notYours',
  'notNow',
  'busy',
  'badTargets',
  'notEnough',
  'noFabula',
  'cannotInvoke',
] as const
export type Notice = (typeof NOTICES)[number]

export const MasterMessageSchema = z.discriminatedUnion('type', [
  /** Always the whole view, like the Display's STATE: a lost message never matters. */
  z.object({
    v,
    type: z.literal('VIEW'),
    roster: z.array(z.object({ unitId: id, name: z.string(), taken: z.boolean() })),
    sheet: PlayerSheetSchema.nullable(),
    phase: z.enum(BATTLE_PHASES),
    field: z.array(PublicCombatantSchema),
    proposals: z.array(ProposalSchema),
  }),
  z.object({ v, type: z.literal('NOTICE'), code: z.enum(NOTICES) }),
  z.object({ v, type: z.literal('PONG'), at: z.number() }),
])
export type MasterMessage = z.infer<typeof MasterMessageSchema>
export type View = Extract<MasterMessage, { type: 'VIEW' }>

function parse<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    const parsed = schema.safeParse(JSON.parse(text))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
export const parsePhoneMessage = (text: string) => parse(PhoneMessageSchema, text)
export const parseMasterMessage = (text: string) => parse(MasterMessageSchema, text)
