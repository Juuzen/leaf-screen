import {
  DEFAULT_SHOW_DEFAULTS,
  DEFAULT_WORLD_PARTY,
  createDefaultSoundSettings,
  ShowDefaultsSchema,
  SoundSettingsSchema,
  WorldPartySchema,
  type ShowDefaults,
  type SoundSettings,
  type WorldParty,
} from '@/domain'
import type { LibraryDb } from '@/infra/library/libraryDb'

const SOUNDS_KEY = 'sounds'
const SHOW_DEFAULTS_KEY = 'show'
const WORLD_PARTY_KEY = 'party'

/** Library-wide settings. */
export function createSettingsLibrary(db: LibraryDb) {
  return {
    async getSoundSettings(): Promise<SoundSettings> {
      const row = await db.settings.get(SOUNDS_KEY)
      if (!row) return createDefaultSoundSettings()
      // Missing slots (e.g. an effect added later) fall back to none.
      const defaults = createDefaultSoundSettings()
      const value = row.value as Partial<SoundSettings> | undefined
      const parsed = SoundSettingsSchema.safeParse({
        system: { ...defaults.system, ...value?.system },
        effects: { ...defaults.effects, ...value?.effects },
        outcomes: {
          victory: { ...defaults.outcomes.victory, ...value?.outcomes?.victory },
          defeat: { ...defaults.outcomes.defeat, ...value?.outcomes?.defeat },
        },
        travel: value?.travel,
      })
      return parsed.success ? parsed.data : defaults
    },

    async saveSoundSettings(settings: SoundSettings): Promise<void> {
      await db.settings.put({ key: SOUNDS_KEY, value: SoundSettingsSchema.parse(settings) })
    },

    /** Transition and fade timings of scenes that set none; missing values use the defaults. */
    async getShowDefaults(): Promise<ShowDefaults> {
      const row = await db.settings.get(SHOW_DEFAULTS_KEY)
      const parsed = ShowDefaultsSchema.safeParse({
        ...DEFAULT_SHOW_DEFAULTS,
        ...(row?.value as Partial<ShowDefaults> | undefined),
      })
      return parsed.success ? parsed.data : { ...DEFAULT_SHOW_DEFAULTS }
    },

    async saveShowDefaults(defaults: ShowDefaults): Promise<void> {
      await db.settings.put({ key: SHOW_DEFAULTS_KEY, value: ShowDefaultsSchema.parse(defaults) })
    },

    /** Where the party is in the world, and its picture on the maps. */
    async getWorldParty(): Promise<WorldParty> {
      const row = await db.settings.get(WORLD_PARTY_KEY)
      const parsed = WorldPartySchema.safeParse(row?.value)
      return parsed.success ? parsed.data : DEFAULT_WORLD_PARTY
    },

    async updateWorldParty(changes: Partial<WorldParty>): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        const value = WorldPartySchema.parse({ ...(await this.getWorldParty()), ...changes })
        await db.settings.put({ key: WORLD_PARTY_KEY, value })
      })
    },
  }
}

export type SettingsLibrary = ReturnType<typeof createSettingsLibrary>
