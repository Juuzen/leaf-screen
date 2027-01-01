import { splitPies } from '@/domain'

type Tier = { most: number; columns: number; size: number; triple: number; name: string }

/**
 * How large the clocks are in the window, so that all of them fit without scrolling, under the turn
 * tracker too: nobody scrolls the player screen. `triple` is the size of the longest ones, whose
 * three pies share the column.
 */
const TIERS: readonly Tier[] = [
  { most: 6, columns: 3, size: 132, triple: 96, name: 'text-[28px] leading-8 line-clamp-2' },
  { most: 9, columns: 3, size: 108, triple: 96, name: 'text-[26px] leading-8 line-clamp-1' },
  { most: 16, columns: 4, size: 78, triple: 69, name: 'text-[22px] leading-7 line-clamp-1' },
  { most: 25, columns: 5, size: 63, triple: 51, name: 'text-[20px] leading-6 line-clamp-1' },
]

/** Clocks in the window at most; it says how many more there are. */
export const MAX_SHOWN = 25

export const clockGrid = (count: number): Tier =>
  TIERS.find((tier) => count <= tier.most) ?? TIERS.at(-1)!

export const pieSize = (tier: Tier, total: number) =>
  splitPies(total).length > 2 ? tier.triple : tier.size
