import { useEffect, useState } from 'react'

import { FOG_STYLES, type FogStyle } from '@/domain'
import { startFog, type FogField } from '@/effects'

type Samples = Partial<Record<FogStyle, string>>
const SIZE = { width: 240, height: 150 }
/** A piece of a map with the party in a corner, as wide as the players would see it. */
const SAMPLE = {
  picture: { width: 1216, height: 760 },
  cell: 130,
  box: { left: 0, top: 0, width: 1, height: 1 },
  clear: 1.2,
  fade: 2.6,
  opacity: 1,
  mix: 1,
  seconds: 12,
}
const FIELD: FogField = { party: { x: 0, y: 760 }, light: null }

/** Drawn once for each finish. */
const done: Record<string, Samples> = {}

/** Every style of fog as it looks: pictures, drawn one at a time not to hold up the page. */
export function useFogSamples(pixel: boolean, wanted: boolean): Samples {
  const finish = pixel ? 'pixel' : 'soft'
  const [, setCount] = useState(0)
  useEffect(() => {
    if (!wanted || done[finish]) return
    const canvas = document.createElement('canvas')
    const drawing = startFog(canvas)
    if (!drawing) return
    const samples: Samples = {}
    const wide = pixel ? 3 : 1
    const frame = { width: SIZE.width * wide, height: SIZE.height * wide }
    const draw = (i: number) => {
      const style = FOG_STYLES[i]
      if (!style) {
        done[finish] = samples
        setCount((n) => n + 1)
        drawing.end()
        return
      }
      const look = { ...SAMPLE, style, pixel, frame, across: SIZE.width, from: FIELD, to: FIELD }
      if (drawing.draw(look)) samples[style] = canvas.toDataURL()
      timer = setTimeout(draw, 0, i + 1)
    }
    let timer = setTimeout(draw, 0, 0)
    return () => {
      clearTimeout(timer)
      drawing.end()
    }
  }, [finish, pixel, wanted])
  return done[finish] ?? {}
}
