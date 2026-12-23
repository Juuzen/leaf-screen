import { z } from 'zod'

import {
  createUnit,
  FEELINGS,
  type Ability,
  type Attribute,
  type Character,
  type Element,
  type Unit,
} from '@/domain'

/**
 * SPIKE. Reads a character exported by Fultimator. Written on what its code saves, not on its
 * public types, which describe another shape. What has no place becomes a section of text.
 */
const str = z.string().catch('')
const num = z.coerce.number().catch(0)
const flag = z.boolean().catch(false)
const loose = z.record(z.string(), z.unknown())
const list = <T extends z.ZodType>(item: T) => z.array(item).catch([])
const stat = z.object({ max: num, current: num }).catch({ max: 0, current: 0 })

const WeaponSchema = z.object({
  name: str,
  att1: str,
  att2: str,
  prec: num,
  damage: num,
  type: str,
  quality: str,
  isEquipped: flag,
})
const GearSchema = z.object({
  name: str,
  quality: str,
  def: num,
  mdef: num,
  init: num,
  martial: flag,
  isEquipped: flag,
})
const FultimatorSchema = z.object({
  name: z.string().min(1),
  lvl: num,
  info: z.object({
    identity: str,
    theme: str,
    origin: str,
    description: str,
    fabulapoints: num,
    exp: num,
    zenit: num,
    bonds: list(loose),
  }),
  attributes: z.object({ dexterity: num, insight: num, might: num, willpower: num }),
  stats: z.object({ hp: stat, mp: stat, ip: stat }),
  classes: list(
    z.object({
      name: str,
      lvl: num,
      skills: list(z.object({ skillName: str, name: str, currentLvl: num, description: str })),
      heroic: z.object({ name: str, description: str }).catch({ name: '', description: '' }),
      spells: list(loose),
    }),
  ),
  weapons: list(WeaponSchema),
  armor: list(GearSchema),
  shields: list(GearSchema),
  accessories: list(z.object({ name: str, quality: str, isEquipped: flag })),
  notes: list(z.object({ name: str, description: str })),
  quirk: z.object({ name: str, description: str }).catch({ name: '', description: '' }),
  modifiers: z
    .object({ def: num, mdef: num, init: num, meleePrec: num, magicPrec: num })
    .catch({ def: 0, mdef: 0, init: 0, meleePrec: 0, magicPrec: 0 }),
})
const SpellSchema = z.object({
  name: str,
  mp: num,
  maxTargets: num,
  description: str,
  isOffensive: flag,
  attr1: str,
  attr2: str,
})

/** Read here, or not needed: an id, or what the app keeps by itself. */
const KNOWN = new Set([
  ...Object.keys(FultimatorSchema.shape),
  ...['id', 'uid', 'dataType', 'published', 'statuses'],
])

const ATTRIBUTE: Record<string, Attribute> = {
  dexterity: 'dexterity',
  insight: 'insight',
  might: 'might',
  willpower: 'willpower',
  will: 'willpower',
}
const ELEMENT: Record<string, Element> = {
  physical: 'physical',
  wind: 'air',
  air: 'air',
  bolt: 'bolt',
  dark: 'dark',
  earth: 'earth',
  fire: 'fire',
  ice: 'ice',
  light: 'light',
  poison: 'poison',
}
const attribute = (name: string): Attribute => ATTRIBUTE[name] ?? 'dexterity'
const die = (n: number) => (n === 6 || n === 8 || n === 10 || n === 12 ? n : 6)
const whole = (n: number) => Math.max(0, Math.trunc(n))

/** Every text of an object whose shape we do not know, one per line. */
function textOf(value: unknown, label = ''): string[] {
  if (typeof value === 'string') return value.trim() ? [label ? `${label}: ${value}` : value] : []
  if (typeof value === 'number') return [`${label}: ${value}`]
  if (Array.isArray(value)) return value.flatMap((v) => textOf(v, label))
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => textOf(v, k))
  return []
}

const blank = (id: string, name: string) => ({
  id,
  name: name.slice(0, 60),
  effect: 'slash' as const,
  soundAssetId: null,
  statuses: [],
  mpCostHint: null,
  amountHint: null,
  iterations: null,
  // The spike reads its own `rules`.
  text: '',
  check: null,
  target: '',
  duration: '',
})

export type ImportedCharacter = {
  unit: Unit
  /** Fields of the file nobody read: they went, as text, into a section. */
  unread: string[]
}

export function importFultimator(
  json: unknown,
  newId = () => crypto.randomUUID(),
): ImportedCharacter {
  const pc = FultimatorSchema.parse(json)
  const { attributes: a, info, stats, modifiers } = pc
  const sections: Character['sections'] = []
  const section = (title: string, text: string) => {
    if (text.trim())
      sections.push({ title: title.slice(0, 80), text: text.slice(0, 8000), counter: null })
  }
  const abilities: Ability[] = []

  for (const w of pc.weapons.filter((x) => x.isEquipped)) {
    abilities.push({
      ...blank(newId(), w.name || 'Attacco'),
      // The file does not say it in a way this spike reads.
      type: null,
      kind: 'damage',
      element: ELEMENT[w.type] ?? null,
      rules: {
        check: {
          attributes: [attribute(w.att1), attribute(w.att2)],
          modifier: Math.trunc(w.prec + modifiers.meleePrec),
        },
        amount: { highRoll: true, flat: Math.trunc(w.damage) },
        cost: null,
        maxTargets: 1,
        text: w.quality,
      },
    })
  }
  for (const cls of pc.classes) {
    for (const raw of cls.spells) {
      const type = String(raw.spellType ?? '')
      if (type !== 'default' && type !== 'gamble') {
        section(`${cls.name}: ${String(raw.name ?? type)}`, textOf(raw).join('\n'))
        continue
      }
      const spell = SpellSchema.parse(raw)
      const damage = /\b(?:HR|TM)\s*\+\s*(\d+)/i.exec(spell.description)
      const targets = Math.min(10, Math.max(1, Math.trunc(spell.maxTargets)))
      abilities.push({
        ...blank(newId(), spell.name || type),
        type: spell.isOffensive ? 'offensiveSpell' : 'spell',
        effect: 'light',
        kind: damage ? 'damage' : null,
        element: null,
        rules: {
          check: spell.isOffensive
            ? {
                attributes: [attribute(spell.attr1), attribute(spell.attr2)],
                modifier: Math.trunc(modifiers.magicPrec),
              }
            : null,
          amount: damage ? { highRoll: true, flat: Number(damage[1]) } : null,
          cost: { resource: 'mp', amount: whole(spell.mp), perTarget: targets > 1 },
          maxTargets: targets,
          text: spell.description,
        },
      })
    }
  }

  section(pc.quirk.name || 'Peculiarità', pc.quirk.description)
  for (const n of pc.notes) section(n.name || 'Nota', n.description)
  const source = json as Record<string, unknown>
  const unread = Object.keys(source).filter((k) => !KNOWN.has(k) && textOf(source[k]).length > 0)
  for (const key of unread) section(key, textOf(source[key]).join('\n'))

  const worn = [...pc.armor, ...pc.shields].filter((g) => g.isEquipped)
  const martial = pc.armor.find((g) => g.isEquipped && g.martial)
  const sum = (pick: (g: (typeof worn)[number]) => number) => worn.reduce((n, g) => n + pick(g), 0)

  const character: Character = {
    level: Math.min(60, Math.max(1, Math.trunc(pc.lvl))),
    attributes: {
      dexterity: die(a.dexterity),
      insight: die(a.insight),
      might: die(a.might),
      willpower: die(a.willpower),
    },
    identity: info.identity.slice(0, 200),
    theme: info.theme.slice(0, 200),
    origin: info.origin.slice(0, 200),
    bonds: info.bonds.slice(0, 6).flatMap((b) => {
      const name = String(b.name ?? '').trim()
      // Their spelling: "loyality".
      const has = (f: (typeof FEELINGS)[number]) =>
        b[f] === true || (f === 'loyalty' && b.loyality === true)
      return name ? [{ name: name.slice(0, 60), feelings: FEELINGS.filter(has).slice(0, 3) }] : []
    }),
    fabulaPoints: whole(info.fabulapoints),
    ip: whole(stats.ip.current),
    maxIp: whole(stats.ip.max),
    // A martial armour has a fixed Defense; anything else adds to the die.
    defense: whole((martial ? 0 : die(a.dexterity)) + sum((g) => g.def) + modifiers.def),
    magicDefense: whole(die(a.insight) + sum((g) => g.mdef) + modifiers.mdef),
    initiative: Math.trunc(sum((g) => g.init) + modifiers.init),
    exp: whole(info.exp),
    zenit: whole(info.zenit),
    classes: pc.classes.map((c) => ({
      name: c.name.slice(0, 60),
      level: whole(c.lvl),
      skills: [
        ...c.skills.map((s) => ({
          name: (s.skillName || s.name).slice(0, 80),
          level: whole(s.currentLvl),
          text: s.description.slice(0, 4000),
        })),
        ...(c.heroic.name
          ? [{ name: c.heroic.name.slice(0, 80), level: 1, text: c.heroic.description }]
          : []),
      ],
    })),
    equipment: [...pc.weapons, ...pc.armor, ...pc.shields, ...pc.accessories].map((e) => ({
      name: e.name.slice(0, 80),
      equipped: e.isEquipped,
      text: e.quality.slice(0, 2000),
    })),
    sections,
    playerNotes: info.description.slice(0, 8000),
  }

  const maxHp = Math.max(1, whole(stats.hp.max))
  const maxMp = whole(stats.mp.max)
  return {
    unread,
    unit: createUnit({
      id: newId(),
      kind: 'party',
      name: pc.name.slice(0, 60),
      maxHp,
      hp: Math.min(whole(stats.hp.current), maxHp),
      maxMp,
      mp: Math.min(whole(stats.mp.current), maxMp),
      abilities,
      character,
    }),
  }
}
