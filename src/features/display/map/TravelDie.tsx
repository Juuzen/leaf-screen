import type { MAP_LEVELS } from '@/domain'

/** Each die as it lies on the table: its outline, then the edges one sees. */
const SHAPES: Record<(typeof MAP_LEVELS)[number]['die'], [string, string]> = {
  d6: ['M50 6 90 27 90 73 50 94 10 73 10 27Z', 'M10 27 50 48 90 27M50 48 50 94'],
  d8: ['M50 4 92 50 50 96 8 50Z', 'M8 50 50 66 92 50M50 4 50 66'],
  d10: [
    'M50 4 93 44 93 56 50 96 7 56 7 44Z',
    'M50 4 27 55 50 70 73 55ZM7 52 27 55M93 52 73 55M50 70 50 96',
  ],
  d12: [
    'M50 4 79 13 96 37 96 63 79 87 50 96 21 87 4 63 4 37 21 13Z',
    'M50 24 76 43 66 73 34 73 24 43ZM50 4 50 24M96 37 76 43M79 87 66 73M21 87 34 73M4 37 24 43',
  ],
  d20: [
    'M50 4 91 27 91 73 50 96 9 73 9 27Z',
    'M50 24 78 70 22 70ZM50 4 50 24M9 27 50 24 91 27M9 27 22 70 9 73M91 27 78 70 91 73M22 70 50 96 78 70',
  ],
}

/** The shape to look for in the bag of dice. */
export function TravelDie({ die, className }: { die: keyof typeof SHAPES; className: string }) {
  const [outline, edges] = SHAPES[die]
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={4}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={outline} fill="currentColor" fillOpacity={0.14} />
      <path d={edges} strokeWidth={2.2} strokeOpacity={0.65} />
    </svg>
  )
}
