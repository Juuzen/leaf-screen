/** Stands for "no area" where the Regia needs an id: a row, a select. */
export const NO_AREA = 'none'

type Box = { left: number; top: number; width: number; height: number }

/** How far an item may be dragged from where it started, staying within the box of its list. */
export function keepInside(move: { x: number; y: number }, item: Box, list: Box) {
  const clamp = (value: number, start: number, size: number, from: number, length: number) =>
    Math.max(from - start, Math.min(value, from + length - (start + size)))
  return {
    x: clamp(move.x, item.left, item.width, list.left, list.width),
    y: clamp(move.y, item.top, item.height, list.top, list.height),
  }
}

/**
 * The scene selected when the GM has picked none in this area: the one after the scene on air
 * (the next beat of the story), else the first one not on air. So "Manda in onda" is always
 * one press away.
 */
export function defaultSelection<S extends { id: string }>(
  scenes: readonly S[],
  liveId: string | null,
): S | null {
  const live = scenes.findIndex((s) => s.id === liveId)
  if (live >= 0 && live + 1 < scenes.length) return scenes[live + 1]!
  return scenes.find((s) => s.id !== liveId) ?? null
}

export type GridStep = 'left' | 'right' | 'up' | 'down'

/**
 * The scene the arrow keys select next in a grid of `count` scenes laid out in `columns`
 * columns. With nothing selected, any arrow starts from the first scene. The edges stop.
 */
export function stepInGrid(
  current: number,
  step: GridStep,
  count: number,
  columns: number,
): number | null {
  if (count === 0) return null
  if (current < 0) return 0
  const delta = { left: -1, right: 1, up: -columns, down: columns }[step]
  const next = current + delta
  return next >= 0 && next < count ? next : current
}
