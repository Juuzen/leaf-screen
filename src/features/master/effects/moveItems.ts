export type Move = 'top' | 'up' | 'down' | 'bottom'

/** Moves the chosen items through a list, together and keeping their order. */
export function moveItems<T>(items: readonly T[], chosen: ReadonlySet<T>, to: Move): T[] {
  if (to === 'top' || to === 'bottom') {
    const moved = items.filter((i) => chosen.has(i))
    const rest = items.filter((i) => !chosen.has(i))
    return to === 'top' ? [...moved, ...rest] : [...rest, ...moved]
  }
  if (to === 'down') return moveItems(items.toReversed(), chosen, 'up').toReversed()
  const next = [...items]
  for (let i = 1; i < next.length; i++) {
    const [before, item] = [next[i - 1]!, next[i]!]
    if (chosen.has(item) && !chosen.has(before)) [next[i - 1], next[i]] = [item, before]
  }
  return next
}
