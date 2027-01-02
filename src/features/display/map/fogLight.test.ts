import { describe, expect, it } from 'vitest'

import { distances } from './fogLight'

describe('the half-light around the clear cells', () => {
  it('measures how far every point is from the nearest clear one', () => {
    const [w, h] = [9, 7]
    const clear = [
      [1, 1],
      [7, 2],
      [4, 6],
    ] as const
    const inside = new Set(clear.map(([x, y]) => y * w + x))
    const found = distances((i) => inside.has(i), w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nearest = Math.min(...clear.map(([cx, cy]) => Math.hypot(cx - x, cy - y)))
        expect(found[y * w + x]).toBeCloseTo(nearest, 4)
      }
    }
  })

  it('is far from everything where nothing is clear', () => {
    expect(Math.min(...distances(() => false, 3, 3))).toBeGreaterThan(1000)
  })
})
