import { describe, expect, it } from 'vitest'

import {
  clampFraming,
  coverFraming,
  DEFAULT_FRAMING,
  fitFraming,
  FramingSchema,
  SceneMediaSchema,
  zoomAt,
  type Framing,
  type PictureSize,
} from '.'

/** Whether every corner of the screen lies on the picture. */
function covers(f: Framing, { width, height }: PictureSize) {
  const k = Math.max(1920 / width, 1080 / height) * f.scale
  const a = (-f.rotation * Math.PI) / 180
  return [-960, 960].every((cx) =>
    [-540, 540].every((cy) => {
      const [dx, dy] = [cx - f.x, cy - f.y]
      return (
        Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= (width * k) / 2 + 1e-6 &&
        Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= (height * k) / 2 + 1e-6
      )
    }),
  )
}

describe('framing', () => {
  it('leaves pictures of older scenes as they were', () => {
    expect(SceneMediaSchema.parse({ assetId: 'a', videoAudio: false }).framing).toEqual(
      DEFAULT_FRAMING,
    )
  })

  it('keeps still the point under the pointer while sizing', () => {
    const next = zoomAt({ ...DEFAULT_FRAMING, x: 100 }, 2, { x: 300, y: -50 })
    // The point was 200 px right of the picture's centre: now 400.
    expect(next).toMatchObject({ scale: 2, x: -100, y: 50 })
  })

  it('stays within its limits', () => {
    expect(
      clampFraming({ ...DEFAULT_FRAMING, x: 9999, y: -9999, scale: 100, rotation: 270 }),
    ).toMatchObject({ x: 1920, y: -1080, scale: 8, rotation: -90 })
  })

  it('fits the whole picture in the screen, also when turned', () => {
    const moved = { ...DEFAULT_FRAMING, x: 300, y: 80, scale: 3, flipX: true }
    const square = { width: 500, height: 500 }
    // 1920 px wide at 100%: 1080 px on screen.
    expect(fitFraming(moved, square)).toEqual({ ...moved, x: 0, y: 0, scale: 0.563 })
    const wide = { width: 1920, height: 1080 }
    expect(fitFraming({ ...moved, rotation: 90 }, wide)).toMatchObject({ scale: 0.563 })
  })

  it('moves the picture back only as far as needed to cover the screen', () => {
    const size = { width: 1920, height: 1080 }
    const f = { ...DEFAULT_FRAMING, scale: 2 }
    expect(coverFraming({ ...f, x: 1200, y: 100 }, size)).toMatchObject({ x: 960, y: 100 })
    expect(coverFraming({ ...f, x: 500, y: -900 }, size)).toMatchObject({ x: 500, y: -540 })
  })

  it('enlarges a picture too small to cover the screen', () => {
    const size = { width: 1920, height: 1080 }
    expect(coverFraming({ ...DEFAULT_FRAMING, scale: 0.4 }, size).scale).toBe(1)
  })

  it('covers the screen from any position, zoom and rotation', () => {
    const uncovered: unknown[] = []
    for (const size of [
      { width: 1920, height: 1080 },
      { width: 700, height: 1300 },
      { width: 3000, height: 500 },
    ])
      for (const rotation of [-180, -90, -37, 0, 12, 45, 90, 133])
        for (const scale of [0.1, 1, 1.7, 8])
          for (const x of [-1920, -333, 1920])
            for (const y of [-1080, 0, 1080]) {
              const next = coverFraming({ ...DEFAULT_FRAMING, x, y, scale, rotation }, size)
              if (!covers(next, size) || !FramingSchema.safeParse(next).success)
                uncovered.push({ size, next })
            }
    expect(uncovered).toEqual([])
  })
})
