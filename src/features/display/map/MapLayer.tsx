import { AnimatePresence, motion, useReducedMotion, type Variants } from 'motion/react'
import { useCallback, useEffect, useState } from 'react'

import type { LiveMap, LiveTravel } from '@/domain'

import { READY_TIMEOUT_MS, REDUCED_MOTION_MAX_SECONDS } from '../program/program'
import { MapScreen } from './MapScreen'

/** `next`: another map is coming in over this one, which stays until it is covered. */
const variants: Variants = {
  hidden: { opacity: 0 },
  shown: ({ seconds }: { seconds: number }) => ({
    opacity: 1,
    transition: { duration: seconds, ease: 'linear' },
  }),
  gone: ({ seconds, next }: { seconds: number; next: boolean }) => ({
    opacity: 0,
    transition: next
      ? { delay: seconds + READY_TIMEOUT_MS / 1000, duration: 0 }
      : { duration: seconds, ease: 'linear' },
  }),
}

function OpenMap({
  map,
  travel,
  seconds,
}: {
  map: LiveMap
  travel: LiveTravel | null
  seconds: number
}) {
  const [ready, setReady] = useState(false)
  const markReady = useCallback(() => setReady(true), [])
  useEffect(() => {
    // A file slow to load, or gone, does not keep the map from opening.
    const timer = setTimeout(markReady, READY_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [markReady])

  return (
    <motion.div
      className="absolute inset-0"
      style={{ zIndex: map.run }}
      data-testid="map-layer"
      data-map-id={map.mapId}
      custom={{ seconds, next: false }}
      variants={variants}
      initial="hidden"
      animate={ready ? 'shown' : 'hidden'}
      exit="gone"
    >
      <MapScreen map={map} view={map.view} travel={travel} onReady={markReady} />
    </motion.div>
  )
}

/** The map the GM opened: it hides the scene under it, with its texts and effects. */
export function MapLayer({ map, travel }: { map: LiveMap | null; travel: LiveTravel | null }) {
  const reducedMotion = useReducedMotion() ?? false
  const [lastFade, setLastFade] = useState(0)
  const fade = map?.fadeSeconds ?? lastFade
  if (fade !== lastFade) setLastFade(fade)
  const seconds = reducedMotion ? Math.min(fade, REDUCED_MOTION_MAX_SECONDS) : fade
  return (
    <div className="absolute inset-0 isolate">
      <AnimatePresence custom={{ seconds, next: map !== null }}>
        {map && (
          <OpenMap key={`${map.run}:${map.mapId}`} map={map} travel={travel} seconds={seconds} />
        )}
      </AnimatePresence>
    </div>
  )
}
