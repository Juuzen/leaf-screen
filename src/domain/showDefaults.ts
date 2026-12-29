import { z } from 'zod'

import { TransitionSchema } from './ambience'
import { FadeSecondsSchema, PictureFadeSchema } from './fades'
import { DEFAULT_HEADING_LOOK, HeadingLookSchema } from './heading'
import { DEFAULT_OUTCOME_SECONDS, OutcomeSecondsSchema } from './outcome'
import { DEFAULT_REST, RestSettingsSchema } from './rest'

/**
 * The fades used by whatever sets none of its own. Everything has one fade: when it takes the
 * place of something else the change lasts as long as its fade; when it leaves and nothing
 * follows, it leaves with its own. 0 means a cut.
 */
export const ShowDefaultsSchema = z.object({
  /** Scenes and encounters taking the screen. */
  fadeSeconds: PictureFadeSchema,
  /** Music and ambient sounds. */
  musicFadeSeconds: FadeSecondsSchema,
  /** How encounters take the screen; null = with their crossfade. */
  transition: TransitionSchema.nullable().default(null),
  /** How long the banner of an ended battle stays. Older settings do not say. */
  outcomeSeconds: OutcomeSecondsSchema.default(DEFAULT_OUTCOME_SECONDS),
  /** Titles and subtitles of the scenes. Older settings have none. */
  heading: HeadingLookSchema.default(DEFAULT_HEADING_LOOK),
  /** The rest of the party. Older settings have none. */
  rest: RestSettingsSchema.default(DEFAULT_REST),
})
export type ShowDefaults = z.infer<typeof ShowDefaultsSchema>

export const DEFAULT_SHOW_DEFAULTS: ShowDefaults = {
  fadeSeconds: 1,
  musicFadeSeconds: 2,
  transition: null,
  outcomeSeconds: DEFAULT_OUTCOME_SECONDS,
  heading: DEFAULT_HEADING_LOOK,
  rest: DEFAULT_REST,
}
