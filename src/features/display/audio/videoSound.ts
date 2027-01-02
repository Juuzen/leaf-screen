import { useIsPresent } from 'motion/react'
import { createContext, useContext, useEffect, useEffectEvent, useRef, useState } from 'react'

import type { AttachedSound, AudioEngine } from '@/infra/audio/audioEngine'

/**
 * The engine that plays the sound of scene videos. Only the player screen provides one: in the
 * Master's previews the videos stay silent.
 */
export const VideoSoundContext = createContext<AudioEngine | null>(null)

/** A short fade when a layer goes away without leaving first (e.g. the window closes). */
const UNMOUNT_FADE_SECONDS = 0.2

/**
 * A scene video with its sound on: once the element exists it plays through the music
 * channel, rising over the scene's fade; when its layer starts leaving the screen it sinks
 * over the same fade, while the picture crossfades. `fade` null keeps the video muted; `hushed`
 * silences it for a while.
 */
export function useVideoSound(fade: number | null, hushed = false) {
  const engine = useContext(VideoSoundContext)
  const present = useIsPresent()
  const [element, setElement] = useState<HTMLVideoElement | null>(null)
  const sound = useRef<AttachedSound | null>(null)
  const on = engine !== null && fade !== null
  const seconds = fade ?? 0
  // The fade of the moment the video starts; a later edit does not restart it.
  const attach = useEffectEvent((to: AudioEngine, video: HTMLVideoElement) => {
    const attached = to.attachElement(video, seconds)
    if (hushed) attached.hush(true)
    return attached
  })

  useEffect(() => {
    if (!on || !engine || !element) return
    const attached = attach(engine, element)
    sound.current = attached
    return () => {
      attached.release(UNMOUNT_FADE_SECONDS)
      sound.current = null
    }
  }, [on, engine, element])

  useEffect(() => {
    if (!hushed) return
    sound.current?.hush(true)
    return () => sound.current?.hush(false)
  }, [hushed])

  useEffect(() => {
    if (!present) sound.current?.release(seconds)
  }, [present, seconds])

  return { on, ref: setElement }
}
