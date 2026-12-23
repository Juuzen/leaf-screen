import {
  derivedStats,
  MAX_LEVEL,
  MAX_TURNS,
  MIN_LEVEL,
  UnitSchema,
  type Ability,
  type Defense,
  type Profile,
  type Unit,
} from '@/domain'
import { parseWholeNumber } from '@/shared/lib/numbers'

/** An ability as edited: hints are typed text, empty = no reminder. */
export type AbilityDraft = Omit<Ability, 'mpCostHint' | 'amountHint' | 'check'> & {
  mpCostHint: string
  amountHint: string
  check: { attributes: NonNullable<Ability['check']>['attributes']; bonus: string } | null
}

export type DefenseDraft = { base: Defense['base']; value: string }

/** The numbers of a profile that are typed. */
export type ProfileNumber =
  'level' | 'hpBonus' | 'mpBonus' | 'defense' | 'magicDefense' | 'initiativeBonus' | 'phases'

export type ProfileDraft = Omit<Profile, ProfileNumber> & {
  level: string
  hpBonus: string
  mpBonus: string
  defense: DefenseDraft
  magicDefense: DefenseDraft
  initiativeBonus: string
  phases: string
}

/** A sheet as edited: numbers stay typed text until they parse. */
export type UnitDraft = {
  name: string
  tag: string
  notes: string
  maxHp: string
  maxMp: string
  hp: string
  mp: string
  /** Enemies without a profile only: with it, the rank says how many. */
  turns: string
  spriteAssetId: string | null
  portraitAssetId: string | null
  abilities: AbilityDraft[]
  /** Enemies only; with it, PV max and PM max are worked out and the two texts are ignored. */
  profile: ProfileDraft | null
}

export type DraftField = 'name' | 'maxHp' | 'maxMp' | 'hp' | 'mp' | 'turns'
export type DraftErrors = {
  fields: Partial<Record<DraftField, 'name' | 'maxHp' | 'number' | 'hpOverMax' | 'turns'>>
  /** Ids of abilities with a problem (missing name or invalid hint). */
  abilities: string[]
  /** Numbers of the profile that do not parse, and ids of the rules without a name. */
  profile: string[]
}

const hintText = (n: number | null) => (n === null ? '' : String(n))

export function toProfileDraft(profile: Profile): ProfileDraft {
  const defense = ({ base, value }: Defense): DefenseDraft => ({ base, value: String(value) })
  return {
    ...profile,
    level: String(profile.level),
    hpBonus: String(profile.hpBonus),
    mpBonus: String(profile.mpBonus),
    defense: defense(profile.defense),
    magicDefense: defense(profile.magicDefense),
    initiativeBonus: String(profile.initiativeBonus),
    phases: String(profile.phases),
  }
}

export function toDraft(unit: Unit): UnitDraft {
  return {
    name: unit.name,
    tag: unit.tag,
    notes: unit.notes,
    maxHp: String(unit.maxHp),
    maxMp: String(unit.maxMp),
    hp: String(unit.hp),
    mp: String(unit.mp),
    turns: String(unit.turns),
    spriteAssetId: unit.spriteAssetId,
    portraitAssetId: unit.portraitAssetId,
    abilities: unit.abilities.map((a) => ({
      ...a,
      mpCostHint: hintText(a.mpCostHint),
      amountHint: hintText(a.amountHint),
      check: a.check && { ...a.check, bonus: String(a.check.bonus) },
    })),
    profile: unit.profile && toProfileDraft(unit.profile),
  }
}

/** Empty = no reminder; anything else must be a whole number. */
function parseHint(text: string): number | null | undefined {
  if (text.trim() === '') return null
  return parseWholeNumber(text) ?? undefined
}

/** The bonus of a check or of the initiative: the numbers of a sheet that can go below zero. */
function parseBonus(text: string): number | null {
  return /^-?\d+$/.test(text.trim()) ? Number(text) : null
}

/** The profile as typed; null, with what is wrong, while a number or a name is missing. */
export function parseProfile(draft: ProfileDraft): { profile: Profile | null; errors: string[] } {
  const level = parseWholeNumber(draft.level)
  const hpBonus = parseWholeNumber(draft.hpBonus)
  const mpBonus = parseWholeNumber(draft.mpBonus)
  const defense = parseWholeNumber(draft.defense.value)
  const magicDefense = parseWholeNumber(draft.magicDefense.value)
  const initiativeBonus = parseBonus(draft.initiativeBonus)
  const phases = parseWholeNumber(draft.phases)
  const errors = draft.rules.filter((r) => r.name.trim() === '').map((r) => r.id)
  if (level === null || level < MIN_LEVEL || level > MAX_LEVEL) errors.push('level')
  if (hpBonus === null) errors.push('hpBonus')
  if (mpBonus === null) errors.push('mpBonus')
  if (defense === null) errors.push('defense')
  if (magicDefense === null) errors.push('magicDefense')
  if (initiativeBonus === null) errors.push('initiativeBonus')
  if (phases === null) errors.push('phases')
  if (
    errors.length > 0 ||
    level === null ||
    hpBonus === null ||
    mpBonus === null ||
    defense === null ||
    magicDefense === null ||
    initiativeBonus === null ||
    phases === null
  ) {
    return { profile: null, errors }
  }
  return {
    profile: {
      ...draft,
      level,
      hpBonus,
      mpBonus,
      defense: { base: draft.defense.base, value: defense },
      magicDefense: { base: draft.magicDefense.base, value: magicDefense },
      initiativeBonus,
      phases,
    },
    errors,
  }
}

/**
 * Builds the sheet to save, or explains what blocks it. Enemies always keep current = max;
 * party members keep the current values typed (they come back from the field).
 */
export function fromDraft(
  draft: UnitDraft,
  base: Unit,
): { unit: Unit | null; errors: DraftErrors } {
  const errors: DraftErrors = { fields: {}, abilities: [], profile: [] }
  const typed = draft.profile && parseProfile(draft.profile)
  if (typed) errors.profile = typed.errors
  const profile = typed?.profile ?? null
  const stats = profile && derivedStats(profile)
  const maxHp = stats?.maxHp ?? parseWholeNumber(draft.maxHp)
  const maxMp = stats?.maxMp ?? parseWholeNumber(draft.maxMp)
  const party = base.kind === 'party'
  const hp = party ? parseWholeNumber(draft.hp) : maxHp
  const mp = party ? parseWholeNumber(draft.mp) : maxMp
  // Hidden by the profile, so what was left in it must not block the save.
  const typedTurns = draft.turns.trim() === '' ? 1 : parseWholeNumber(draft.turns)
  const turns = party || draft.profile ? base.turns : typedTurns

  if (draft.name.trim() === '') errors.fields.name = 'name'
  if (maxHp === null || maxHp < 1) errors.fields.maxHp = 'maxHp'
  if (maxMp === null) errors.fields.maxMp = 'number'
  if (turns === null || turns < 1 || turns > MAX_TURNS) errors.fields.turns = 'turns'
  if (party) {
    if (hp === null) errors.fields.hp = 'number'
    else if (maxHp !== null && hp > maxHp) errors.fields.hp = 'hpOverMax'
    if (mp === null) errors.fields.mp = 'number'
    else if (maxMp !== null && mp > maxMp) errors.fields.mp = 'hpOverMax'
  }

  const abilities: Ability[] = []
  for (const a of draft.abilities) {
    const mpCostHint = parseHint(a.mpCostHint)
    const amountHint = parseHint(a.amountHint)
    const bonus = a.check && parseBonus(a.check.bonus)
    if (
      a.name.trim() === '' ||
      mpCostHint === undefined ||
      amountHint === undefined ||
      (a.check && bonus === null)
    ) {
      errors.abilities.push(a.id)
      continue
    }
    const check = a.check && bonus !== null ? { ...a.check, bonus } : null
    abilities.push({ ...a, name: a.name.trim(), mpCostHint, amountHint, check })
  }

  if (
    Object.keys(errors.fields).length > 0 ||
    errors.abilities.length > 0 ||
    errors.profile.length > 0
  ) {
    return { unit: null, errors }
  }
  const parsed = UnitSchema.safeParse({
    ...base,
    // Set by the library on save. Kept out of the result, so a save never looks like an edit.
    updatedAt: 0,
    name: draft.name.trim(),
    tag: draft.tag.trim(),
    notes: draft.notes,
    maxHp,
    maxMp,
    hp,
    mp,
    turns,
    spriteAssetId: draft.spriteAssetId,
    portraitAssetId: draft.portraitAssetId,
    abilities,
    profile,
  })
  return { unit: parsed.success ? parsed.data : null, errors }
}

export function newAbilityDraft(id: string, name: string): AbilityDraft {
  return {
    id,
    name,
    effect: 'slash',
    soundAssetId: null,
    type: null,
    kind: 'damage',
    statuses: [],
    element: null,
    iterations: null,
    text: '',
    check: null,
    target: '',
    duration: '',
    rules: null,
    mpCostHint: '',
    amountHint: '',
  }
}
