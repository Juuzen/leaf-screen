import { useReducedMotion } from 'motion/react'
import {
  useContext,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

import type { MapFog, MapGrid, MapPoint, MapSize } from '@/domain'
import { EffectsFpsContext, startFog, type FogField } from '@/effects'
import { useTheme } from '@/shared/theme/themeStore'

/** How long it takes to open or close, when the party is moved by hand or the GM marks a cell. */
const CHANGE_MS = 700
/** Detail enough for something this soft. */
const MAX_ACROSS = 960

type Props = {
  fog: MapFog
  light: HTMLCanvasElement | null
  /** Where the party is, on its way too; null = not on this map. */
  at: MapPoint | null
  walking: boolean
  grid: MapGrid
  picture: MapSize
  /** The box of the picture. */
  land: RefObject<HTMLDivElement | null>
  /** What the players see is shown in: its shape matters, not its size. */
  frame: MapSize
  /** In its place where the graphics card cannot draw it: the map must never be seen bare. */
  children: ReactNode
}

/**
 * The fog over the whole frame. At every step it asks the page where the picture is: that glides
 * by itself, and no part of it may come into sight bare on the way.
 */
export function FogLayer({ fog, light, at, walking, grid, picture, land, frame, children }: Props) {
  const layer = useRef<HTMLDivElement>(null)
  const [broken, setBroken] = useState(false)
  const pixel = useTheme((s) => s.finish === 'pixel')
  const still = useReducedMotion() ?? false
  const fps = useContext(EffectsFpsContext)
  const read = useEffectEvent(() => ({ fog, light, at, walking, grid, picture, pixel, frame }))

  useLayoutEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.className = 'absolute'
    let request = 0
    const fail = () => {
      cancelAnimationFrame(request)
      setBroken(true)
    }
    const drawing = startFog(canvas)
    if (!drawing) return fail()
    layer.current!.append(canvas)

    const first = read()
    let to: FogField = { party: first.at, light: first.light }
    let from = to
    let changedAt = -Infinity
    /** Seconds, slower from near: it would run across the screen. */
    let clock = Math.random() * 1000
    let last = performance.now()
    let drawnAt = -Infinity
    let drawn = ''

    const paint = (now: number): boolean => {
      const wanted = read()
      const { style, clear, fade, opacity } = wanted.fog
      const size = wanted.grid.size
      const outer = layer.current!.getBoundingClientRect()
      const inner = land.current!.getBoundingClientRect()
      // Nothing to draw on yet.
      if (!outer.width || !inner.width) return true
      const box = {
        left: (inner.left - outer.left) / outer.width,
        top: (inner.top - outer.top) / outer.height,
        width: inner.width / outer.width,
        height: inner.height / outer.height,
      }
      if (!still) clock += (Math.min(100, now - last) / 1000) * Math.min(1, box.width ** -0.7)
      last = now

      // What the party opens on its way is there when it arrives: until then it opens it itself.
      const next: FogField = {
        party: wanted.at,
        light: wanted.walking ? to.light : wanted.light,
      }
      const moved =
        next.party && to.party
          ? Math.hypot(next.party.x - to.party.x, next.party.y - to.party.y) > size / 2
          : next.party !== to.party
      if ((moved && !wanted.walking) || next.light !== to.light) {
        from = to
        changedAt = now
      }
      to = next
      const t = still ? 1 : Math.min(1, (now - changedAt) / CHANGE_MS)

      const look = JSON.stringify([
        box,
        next.party,
        style,
        clear,
        fade,
        opacity,
        wanted.pixel,
        size,
      ])
      if (look === drawn && t === 1 && (still || now - drawnAt < 1000 / fps - 4)) return true
      drawn = look
      drawnAt = now
      return drawing.draw({
        style,
        pixel: wanted.pixel,
        clear: clear / 2,
        fade,
        opacity: opacity / 100,
        picture: wanted.picture,
        cell: size,
        box,
        frame: wanted.frame,
        across: Math.min(MAX_ACROSS, Math.ceil(outer.width * devicePixelRatio)),
        from,
        to,
        mix: t * t * (3 - 2 * t),
        seconds: clock,
      })
    }

    const tick = (now: number) => {
      request = requestAnimationFrame(tick)
      if (!paint(now)) fail()
    }
    canvas.addEventListener('webglcontextlost', fail)
    // At once: a map that opens is never seen without it.
    tick(last)
    return () => {
      cancelAnimationFrame(request)
      canvas.removeEventListener('webglcontextlost', fail)
      canvas.remove()
      drawing.end()
    }
  }, [land, still, fps])

  return (
    <>
      <div
        ref={layer}
        data-testid="map-fog"
        data-style={fog.style}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      />
      {broken && children}
    </>
  )
}
