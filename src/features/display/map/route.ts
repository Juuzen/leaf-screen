import type { MapPoint } from '@/domain'

/**
 * A point of the journey: 2.5 is halfway between its third cell and the fourth. The line goes
 * through the middle of every cell and bends between them. The angle is its direction, in degrees.
 */
export function routePoint(cells: readonly MapPoint[], at: number): MapPoint & { angle: number } {
  const i = Math.min(Math.max(0, Math.floor(at)), Math.max(0, cells.length - 2))
  const t = at - i
  const u = 1 - t
  const a = cells[i]!
  const b = cells[i + 1] ?? a
  const before = cells[i - 1] ?? a
  const after = cells[i + 2] ?? b
  // A cubic whose handles follow the cells before and after.
  const axis = (k: 'x' | 'y') => {
    const p = a[k] + (b[k] - before[k]) / 6
    const q = b[k] - (after[k] - a[k]) / 6
    return {
      value: u ** 3 * a[k] + 3 * u * u * t * p + 3 * u * t * t * q + t ** 3 * b[k],
      slope: u * u * (p - a[k]) + 2 * u * t * (q - p) + t * t * (b[k] - q),
    }
  }
  const x = axis('x')
  const y = axis('y')
  return { x: x.value, y: y.value, angle: (Math.atan2(y.slope, x.slope) * 180) / Math.PI }
}
