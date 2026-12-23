import { z } from 'zod'

import {
  createUnit,
  derivedStats,
  DieSizeSchema,
  ELEMENTS,
  MAX_LEVEL,
  MIN_LEVEL,
  RankSchema,
  readyEffectRef,
  SpeciesSchema,
  STATUS_IDS,
  UnitSchema,
  VillainSchema,
  type Ability,
  type Affinity,
  type Attribute,
  type Defense,
  type EffectRef,
  type Element,
  type Profile,
  type RuleSection,
  type Unit,
} from '@/domain'
import { READY_EFFECTS } from '@/effects'

/**
 * Why a file is refused. notCreature: not JSON, or something else than an enemy.
 * unsupportedRank: a companion or a vehicle, which follow rules of their own. invalid: level or
 * attributes are missing or out of range.
 */
export type CreatureProblem = 'notCreature' | 'unsupportedRank' | 'invalid'

export class CreatureFileError extends Error {
  readonly problem: CreatureProblem
  constructor(problem: CreatureProblem, detail?: unknown) {
    super(`Cannot read creature file: ${problem}`, { cause: detail })
    this.problem = problem
  }
}

// The file comes from tools we do not control: whatever is missing or oddly typed falls back to
// "nothing said". Only level and attributes are needed, since every number depends on them.
const num = z.coerce.number().transform(Math.trunc).catch(0)
const die = z.coerce.number().pipe(DieSizeSchema)
const flag = z.boolean().catch(false)
const str = z.union([z.string(), z.number().transform(String)]).catch('')
const lines = z
  .union([z.array(str).transform((texts) => texts.filter(Boolean).join('\n')), z.string()])
  .catch('')
const table = z.record(z.string(), z.unknown()).catch({})
const listOf = <T>(item: z.ZodType<T>) =>
  z
    .array(z.unknown())
    .catch([])
    .transform((rows) =>
      rows.flatMap((row) => {
        const parsed = item.safeParse(row)
        return parsed.success ? [parsed.data] : []
      }),
    )

const EntrySchema = z.object({ name: str, effect: str })
const GearSchema = z
  .object({ name: str, def: num, defbonus: num, mdefbonus: num, init: num })
  .nullish()
  .catch(null)

const attackFields = {
  name: str,
  type: str,
  special: lines,
  extraDamage: flag,
  flathit: num,
  flatdmg: num,
}
const AttackSchema = z.object({ ...attackFields, range: str, attr1: str, attr2: str })
const WeaponAttackSchema = z.object({
  ...attackFields,
  weapon: z.object({
    name: str,
    att1: str,
    att2: str,
    prec: num,
    damage: num,
    type: str,
    range: str,
  }),
})
const SpellSchema = z.object({
  name: str,
  type: str,
  damagetype: str,
  attr1: str,
  attr2: str,
  mp: str,
  target: str,
  duration: str,
  effect: str,
  special: lines,
})

const CreatureSchema = z.object({
  name: str,
  lvl: z.coerce.number().int().min(MIN_LEVEL).max(MAX_LEVEL),
  attributes: z.object({
    dexterity: die,
    insight: die,
    might: die,
    will: die,
  }),
  species: str,
  traits: str,
  description: str,
  villain: VillainSchema.nullable().catch(null),
  phases: num,
  multipart: str,
  extra: z.preprocess(
    (extra) => (typeof extra === 'object' && extra !== null ? extra : {}),
    z.object({
      hp: num,
      mp: num,
      def: num,
      mDef: num,
      defOverride: flag,
      mDefOverride: flag,
      precision: flag,
      magic: flag,
      init: flag,
      extrainit: num,
    }),
  ),
  armor: GearSchema,
  shield: GearSchema,
  affinities: table,
  immunities: table,
  tags: listOf(z.object({ name: str })),
  attacks: listOf(AttackSchema),
  weaponattacks: listOf(WeaponAttackSchema),
  spells: listOf(SpellSchema),
  actions: listOf(EntrySchema),
  special: listOf(EntrySchema),
  raregear: listOf(EntrySchema),
  notes: listOf(EntrySchema),
})
type Creature = z.infer<typeof CreatureSchema>

const ATTRIBUTE_OF: Record<string, Attribute | undefined> = {
  dexterity: 'dexterity',
  insight: 'insight',
  might: 'might',
  will: 'willpower',
}
const AFFINITY_OF: Record<string, Affinity | undefined> = {
  vu: 'vulnerable',
  rs: 'resistant',
  im: 'immune',
  ab: 'absorbs',
}
const NO_DAMAGE = 'nodmg'

/** The damage type behind a name of the file; null for "no damage" and for names unknown. */
function elementOf(type: string): Element | null {
  const name = type === 'wind' ? 'air' : type
  return ELEMENTS.find((e) => e === name) ?? null
}

/** The first ready effect of the damage type that strikes once; arrows for physical shots. */
function effectOf(element: Element | null, ranged: boolean): EffectRef | null {
  if (element === null) return null
  if (element === 'physical' && ranged) return readyEffectRef('arrow')
  const effect = READY_EFFECTS.find((e) => e.type === element && !e.multiple)
  return effect ? readyEffectRef(effect.id) : null
}

function checkOf(first: string, second: string, bonus: number): Ability['check'] {
  const a = ATTRIBUTE_OF[first]
  const b = ATTRIBUTE_OF[second]
  return a && b ? { attributes: [a, b], bonus } : null
}

/** Bold comes with two asterisks or more; the app writes it with two. */
const cleanText = (...parts: string[]) =>
  parts
    .filter(Boolean)
    .join('\n')
    .replace(/\*{2,}/g, '**')
    .slice(0, 5000)

function affinitiesOf(creature: Creature): Profile['affinities'] {
  const affinities: Profile['affinities'] = {}
  for (const [type, value] of Object.entries(creature.affinities)) {
    const element = elementOf(type)
    const affinity = AFFINITY_OF[String(value)]
    if (element && element !== 'nonElemental' && affinity) affinities[element] = affinity
  }
  return affinities
}

function defensesOf({ extra, armor, shield }: Creature): Pick<Profile, 'defense' | 'magicDefense'> {
  const bonus = (armor?.defbonus ?? 0) + (shield?.def ?? 0) + (shield?.defbonus ?? 0)
  const magicBonus = (armor?.mdefbonus ?? 0) + (shield?.mdefbonus ?? 0)
  const armorDef = armor?.def ?? 0
  const defense = (base: Defense['base'], value: number): Defense => ({
    base,
    value: Math.max(0, value),
  })
  return {
    defense: extra.defOverride
      ? defense('fixed', extra.def)
      : defense(armorDef > 0 ? 'fixed' : 'die', armorDef + bonus + extra.def),
    magicDefense: extra.mDefOverride
      ? defense('fixed', extra.mDef)
      : defense('die', magicBonus + extra.mDef),
  }
}

/**
 * The names of what it wears and wields: their numbers are already in the defenses, the
 * initiative and the attacks. "No armor" is told by its numbers, whatever its language.
 */
function gearOf({ armor, shield, weaponattacks }: Creature): string[] {
  const worn = [armor, shield].flatMap((g) =>
    g && (g.def || g.defbonus || g.mdefbonus || g.init) ? [g.name] : [],
  )
  const names = [...worn, ...weaponattacks.map((a) => a.weapon.name)]
  return [...new Set(names.filter((name) => name.trim()))]
}

/**
 * Turns the JSON of a creature, as the community tools export it, into an enemy sheet. Damage
 * and check bonuses are worked out here once; PV, PM and defenses follow the profile.
 */
export function parseCreature(
  text: string,
  { newId, untitled }: { newId: () => string; untitled: string },
): Unit {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    throw new CreatureFileError('notCreature', error)
  }
  const head = z
    .object({ dataType: z.literal('npc').optional(), rank: z.string().nullish() })
    .safeParse(json)
  if (!head.success) throw new CreatureFileError('notCreature', head.error)
  const rank = RankSchema.safeParse(head.data.rank || 'soldier')
  if (!rank.success) throw new CreatureFileError('unsupportedRank', rank.error)
  const parsed = CreatureSchema.safeParse(json)
  if (!parsed.success) throw new CreatureFileError('invalid', parsed.error)
  const creature = parsed.data
  const { lvl: level, attributes, extra } = creature

  const nameOf = (...names: string[]) =>
    names
      .map((n) => n.trim())
      .find(Boolean)
      ?.slice(0, 60) ?? untitled
  const ability = (fields: Partial<Ability> & Pick<Ability, 'name' | 'type'>): Ability => ({
    id: newId(),
    effect: null,
    soundAssetId: null,
    kind: null,
    statuses: [],
    mpCostHint: null,
    amountHint: null,
    element: null,
    iterations: null,
    text: '',
    check: null,
    target: '',
    duration: '',
    rules: null,
    ...fields,
  })

  const attack = (
    a: z.infer<typeof AttackSchema>,
    weapon: { prec: number; damage: number } | null,
  ): Ability => {
    const ranged = a.range === 'distance'
    const element = elementOf(a.type)
    const harmless = a.type === NO_DAMAGE
    const damage =
      (weapon ? weapon.damage : 5) +
      Math.floor(level / 20) * 5 +
      (a.extraDamage ? 5 : 0) +
      a.flatdmg
    const bonus =
      Math.floor(level / 10) + (extra.precision ? 3 : 0) + a.flathit + (weapon?.prec ?? 0)
    return ability({
      name: nameOf(a.name),
      type: ranged ? 'ranged' : 'melee',
      kind: harmless ? null : 'damage',
      amountHint: harmless ? null : Math.max(0, damage),
      element,
      effect: effectOf(element, ranged),
      check: checkOf(a.attr1, a.attr2, bonus),
      text: cleanText(a.special),
    })
  }

  const spell = (s: z.infer<typeof SpellSchema>): Ability => {
    const offensive = s.type === 'offensive'
    // The tool starts every spell at "physical": on a spell it says nothing.
    const element = s.damagetype === 'physical' ? null : elementOf(s.damagetype)
    const mp = s.mp.trim()
    const cost = /^\d+/.exec(mp)?.[0]
    return ability({
      name: nameOf(s.name),
      type: offensive ? 'offensiveSpell' : 'spell',
      kind: offensive && s.damagetype !== NO_DAMAGE ? 'damage' : null,
      mpCostHint: cost ? Number(cost) : null,
      element,
      effect: effectOf(element, false),
      check: offensive
        ? checkOf(s.attr1, s.attr2, Math.floor(level / 10) + (extra.magic ? 3 : 0))
        : null,
      target: s.target.slice(0, 100),
      duration: s.duration.slice(0, 100),
      // A cost such as "10 x T" is more than a number: it stays readable.
      text: cleanText(cost === mp ? '' : mp && `**${mp}**`, s.effect, s.special),
    })
  }

  const rulesIn = (section: RuleSection, entries: z.infer<typeof EntrySchema>[]) =>
    entries.map((entry) => ({
      id: newId(),
      name: nameOf(entry.name),
      text: cleanText(entry.effect),
      section,
    }))

  const profile: Profile = {
    level,
    rank: rank.data,
    // "Variant Humanoid" is a humanoid.
    species: SpeciesSchema.catch('beast').parse(creature.species.toLowerCase().split(' ').pop()),
    traits: creature.traits.slice(0, 300),
    attributes: {
      dexterity: attributes.dexterity,
      insight: attributes.insight,
      might: attributes.might,
      willpower: attributes.will,
    },
    hpBonus: Math.max(0, extra.hp),
    mpBonus: Math.max(0, extra.mp),
    ...defensesOf(creature),
    affinities: affinitiesOf(creature),
    statusImmunities: STATUS_IDS.filter((s) => creature.immunities[s] === true),
    initiativeBonus: (extra.init ? 4 : 0) + extra.extrainit + (creature.armor?.init ?? 0),
    villain: creature.villain,
    phases: Math.max(0, creature.phases),
    multipart: creature.multipart.slice(0, 300),
    rules: [
      ...rulesIn('special', creature.special),
      ...rulesIn(
        'gear',
        gearOf(creature).map((name) => ({ name, effect: '' })),
      ),
      ...rulesIn('gear', creature.raregear),
      ...rulesIn('notes', creature.notes),
    ],
  }
  const { maxHp, maxMp } = derivedStats(profile)
  const unit = UnitSchema.safeParse(
    createUnit({
      id: newId(),
      kind: 'enemy',
      name: nameOf(creature.name),
      maxHp,
      maxMp,
      tag: (creature.tags[0]?.name ?? '').trim().slice(0, 30),
      notes: creature.description.slice(0, 2000),
      profile,
      abilities: [
        ...creature.attacks.map((a) => attack(a, null)),
        ...creature.weaponattacks.map(({ weapon, ...a }) =>
          attack(
            {
              ...a,
              name: a.name || weapon.name,
              type: a.type || weapon.type,
              range: weapon.range,
              attr1: weapon.att1,
              attr2: weapon.att2,
            },
            weapon,
          ),
        ),
        ...creature.spells.map(spell),
        ...creature.actions.map((a) =>
          ability({ name: nameOf(a.name), type: 'other', text: cleanText(a.effect) }),
        ),
      ],
    }),
  )
  if (!unit.success) throw new CreatureFileError('invalid', unit.error)
  return unit.data
}
