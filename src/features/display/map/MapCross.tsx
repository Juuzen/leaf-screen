import { memo } from 'react'

import { useTheme } from '@/shared/theme/themeStore'
import type { Style } from '@/shared/theme/theme'

/** One arm along x, from -1 to 1: drawn twice, turned by 45 degrees each way. */
const ARMS: Record<Style, string> = {
  // A chisel's stroke: thin in the middle, flared at the ends.
  classic: 'M-1-.2Q0 .02 1-.2L.93 0 1 .2Q0-.02-1 .2L-.93 0Z',
  // A quill's, with a lozenge near each end.
  high: 'M-1.1 0Q-.3-.14 0-.12 .3-.14 1.1 0 .3 .14 0 .12-.3 .14-1.1 0ZM-.9 0-.66-.24-.42 0-.66 .24ZM.9 0 .66-.24 .42 0 .66 .24Z',
  // Two traces that never meet.
  techno: 'M-1-.11H-.32L-.21 0-.32 .11H-1L-.89 0ZM1-.11H.32L.21 0 .32 .11H1L.89 0Z',
  // A long leaf and a small one.
  natural: 'M-1 .05Q-.2-.34 1 0 0 .26-1 .05ZM-.62-.06Q-.74-.34-.42-.5-.3-.22-.62-.06Z',
  // A plate with a hole for the rivet at each end.
  steampunk:
    'M-.86-.2H.86L1-.08V.08L.86 .2H-.86L-1 .08V-.08ZM-.84 0A.08 .08 0 1 0-.68 0 .08 .08 0 1 0-.84 0ZM.68 0A.08 .08 0 1 0 .84 0 .08 .08 0 1 0 .68 0Z',
}

/** What holds the arms together, where the style has it. */
const CENTRES: Partial<Record<Style, string>> = {
  high: 'M0-.3 .3 0 0 .3-.3 0Z',
  techno: 'M0-.12 .12 0 0 .12-.12 0Z',
  steampunk: 'M0-.3 .26-.15V.15L0 .3-.26 .15V-.15Z',
}

/** The pixel finish, on a grid of nine squares: the top half, mirrored below the last row. */
const PIXELS: Record<Style, readonly string[]> = {
  classic: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...'],
  high: ['#.......#', '.#.....#.', '..#...#..', '...###...', '..#####..'],
  techno: ['##.....##', '###...###', '.##...##.', '.........', '....#....'],
  natural: ['##......#', '###....##', '.##...##.', '..#####..', '...###...'],
  steampunk: ['###...###', '#.##.##.#', '.#######.', '..#####..', '..##.##..'],
}

/** Squares a little larger than their place, or the gaps between rows would show. */
const SQUARE = 'h1.04v1.04h-1.04z'

function pixelPath(top: readonly string[]): string {
  return [...top, ...top.slice(0, -1).toReversed()]
    .flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}${SQUARE}` : '')))
    .join('')
}

/** The cross of a place nobody can go through, from -1 to 1, in the style and finish in use. */
export const CrossShape = memo(function CrossShape() {
  const style = useTheme((theme) => theme.style)
  const pixel = useTheme((theme) => theme.finish === 'pixel')
  if (pixel) {
    return (
      <path
        d={pixelPath(PIXELS[style])}
        transform="scale(0.2222) translate(-4.5 -4.5)"
        shapeRendering="crispEdges"
      />
    )
  }
  return (
    <>
      <path d={ARMS[style]} fillRule="evenodd" transform="rotate(45)" />
      <path d={ARMS[style]} fillRule="evenodd" transform="rotate(-45)" />
      {CENTRES[style] && <path d={CENTRES[style]} />}
    </>
  )
})
