import { useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import {
  travelIndex,
  travelPlace,
  WALK_SECONDS,
  type LiveTravel,
  type MapPoint,
  type MapView,
  type PartyMarker,
} from '@/domain'

import { routePoint } from './route'

/** On foot: how many hops to a cell, and how high, in parts of the marker. */
const HOPS = 5
const HOP_HEIGHT = 0.09

/** Slow at both ends. The ship and the airship are drawn to the same pace (`run` in markers/_lib). */
const pace = (t: number) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)

type Walk = { t: number; from: MapView }

/**
 * The party on its way from a cell of the journey to the next, along the line, and the map that
 * moves with it. Without a journey, or standing, it only says where things are.
 */
export function useWalk(travel: LiveTravel | null, view: MapView, marker: PartyMarker | null) {
  const still = useReducedMotion() ?? false
  const index = travel && travel.phase !== 'planning' ? travelIndex(travel) : null
  const last = useRef({ index, view })
  const [walk, setWalk] = useState<Walk | null>(null)
  const seconds = WALK_SECONDS[marker ?? 'travellers']
  const length = useRef(seconds)

  useLayoutEffect(() => {
    const before = last.current
    last.current = { index, view: before.view }
    if (index === null || before.index !== index - 1 || still) {
      setWalk(null)
      return
    }
    const from = before.view
    const start = performance.now()
    let request = 0
    const tick = (now: number) => {
      const t = Math.max(0, now - start) / 1000 / length.current
      setWalk(t < 1 ? { t, from } : null)
      if (t < 1) request = requestAnimationFrame(tick)
    }
    setWalk({ t: 0, from })
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [index, still])

  // After the one above, which needs them as they were.
  useEffect(() => {
    last.current.view = view
    length.current = seconds
  })

  const done = walk ? pace(walk.t) : 1
  const progress = index === null ? 0 : index - 1 + done
  const mix = (a: number, b: number) => a + (b - a) * done
  const at: MapPoint | null =
    travel && (walk ? routePoint(travel.cells, progress) : travelPlace(travel))
  return {
    walking: walk !== null,
    /** On the line of the journey, as in routePoint. */
    progress,
    at,
    hop:
      walk && marker === 'travellers' ? Math.abs(Math.sin(Math.PI * HOPS * done)) * HOP_HEIGHT : 0,
    view: walk
      ? {
          zoom: mix(walk.from.zoom, view.zoom),
          x: mix(walk.from.x, view.x),
          y: mix(walk.from.y, view.y),
        }
      : view,
  }
}
