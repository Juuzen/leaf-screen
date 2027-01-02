import { useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent, useRef } from 'react'

import {
  clearFrame,
  composite,
  createFrame,
  createFx,
  type EffectModule,
} from '../pixelfx/core/index.js'

/** Longest step of a loop after a stall (a hidden tab): it goes on, not ahead. */
const MAX_STEP = 0.1
/** With reduced motion a loop stands still at a moment when its picture is full. */
const STILL_AT = 2

type Props = {
  load: () => Promise<EffectModule>
  fps: number
  options?: Record<string, unknown>
  /** The pixels it is drawn on: those of the stage, unless the effect is smaller. */
  width?: number
  height?: number
  /** Where its own middle is on them; its own choice when left out. */
  origin?: readonly [number, number]
  className?: string
  /** A one-shot effect has come to its end (or cannot be shown). */
  onDone?: () => void
}

/** A pixel-art effect, over the whole stage (drawn at 320×180, shown six times as big) or not. */
export function PixelCanvas({
  load,
  fps,
  options,
  width = 320,
  height = 180,
  origin,
  className = 'absolute inset-0 h-full w-full',
  onDone,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const still = useReducedMotion() ?? false
  const done = useEffectEvent(() => onDone?.())
  const create = useEffectEvent((module: EffectModule) => {
    const [x, y] = origin ?? module.meta.origin
    return createFx(module, { ...options, x, y })
  })

  useEffect(() => {
    let request = 0
    let stopped = false

    const run = (module: EffectModule) => {
      const context = canvas.current?.getContext('2d')
      if (stopped) return
      if (!context) return done()
      const frame = createFrame(canvas.current!.width, canvas.current!.height)
      const image = context.createImageData(frame.w, frame.h)
      const fx = create(module)
      const paint = (seconds: number) => {
        fx.update(seconds)
        clearFrame(frame)
        fx.draw(frame)
        composite(frame, image.data, null)
        context.putImageData(image, 0, 0)
      }
      if (still) {
        if (module.meta.loop) paint(STILL_AT)
        else done()
        return
      }
      let last = performance.now()
      paint(0)
      const tick = (now: number) => {
        request = requestAnimationFrame(tick)
        const elapsed = (now - last) / 1000
        // A little early is fine: waiting for the next frame would halve the rate.
        if (elapsed < 1 / fps - 0.004) return
        last = now
        // A transition keeps to the clock, as what changes behind it does.
        paint(module.meta.loop ? Math.min(elapsed, Math.max(MAX_STEP, 1 / fps)) : elapsed)
        if (fx.done()) {
          cancelAnimationFrame(request)
          done()
        }
      }
      request = requestAnimationFrame(tick)
    }

    load().then(run, (error: unknown) => {
      console.error('Could not load an effect', error)
      if (!stopped) done()
    })
    return () => {
      stopped = true
      cancelAnimationFrame(request)
    }
  }, [load, fps, still])

  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      aria-hidden="true"
      className={className}
      style={{ imageRendering: 'pixelated' }}
    />
  )
}
