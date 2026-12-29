import { z } from 'zod'

import { AssetIdSchema } from './asset'
import { MAX_VOLUME, type TrackSource } from './audio'
import { FadeSecondsSchema } from './fades'
import { OutcomeSecondsSchema } from './outcome'

/** How the party rests, chosen by the GM once for the whole app. */
export const RestSettingsSchema = z.object({
  /** The screen goes black for as long as the music lasts. Off: only a message on the scene. */
  fade: z.boolean(),
  /** Needed by the fade. */
  musicAssetId: AssetIdSchema.nullable(),
  /** To black, from when the music starts. */
  fadeInSeconds: FadeSecondsSchema,
  /** Back to the scene, from when the music ends. */
  fadeOutSeconds: FadeSecondsSchema,
  /** The message on the black screen too. */
  showMessage: z.boolean(),
  /** How long the message stays without the fade. */
  messageSeconds: OutcomeSecondsSchema,
})
export type RestSettings = z.infer<typeof RestSettingsSchema>

export const DEFAULT_REST: RestSettings = {
  fade: false,
  musicAssetId: null,
  fadeInSeconds: 3,
  fadeOutSeconds: 3,
  showMessage: false,
  messageSeconds: 5,
}

/** The rest on the player screen: like a live scene, nothing left to look up. */
export const LiveRestSchema = z.object({
  startedAt: z.number(),
  endsAt: z.number(),
  message: z.boolean(),
  /** null = only the message, over the scene. */
  fade: z
    .object({
      assetId: AssetIdSchema,
      volume: z.int().min(0).max(MAX_VOLUME),
      durationSeconds: z.number().positive(),
      inSeconds: FadeSecondsSchema,
      outSeconds: FadeSecondsSchema,
    })
    .nullable(),
})
export type LiveRest = z.infer<typeof LiveRestSchema>

/** null when it fades and there is no music, or no telling when it ends. */
export function resolveRest(
  settings: RestSettings,
  music: TrackSource | undefined,
  now: number,
): LiveRest | null {
  if (!settings.fade) {
    const endsAt = now + settings.messageSeconds * 1000
    return { startedAt: now, endsAt, message: true, fade: null }
  }
  if (!settings.musicAssetId || !music?.durationMs) return null
  return {
    startedAt: now,
    endsAt: now + music.durationMs,
    message: settings.showMessage,
    fade: {
      assetId: settings.musicAssetId,
      volume: music.track.volume,
      durationSeconds: music.durationMs / 1000,
      inSeconds: settings.fadeInSeconds,
      outSeconds: settings.fadeOutSeconds,
    },
  }
}

/** The screen is black for a rest: nothing else goes on air until the music ends. */
export const isResting = (show: { rest: LiveRest | null }): boolean => show.rest?.fade != null
