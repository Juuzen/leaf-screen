import { create } from 'zustand'

import { sameLabel } from '@/domain'

export const PAGE_SIZE = 10

/** Those with the typed words in their name and every chosen label. */
export function filterEncounters<T extends { name: string; labels: readonly string[] }>(
  encounters: readonly T[],
  query: string,
  labels: readonly string[],
): T[] {
  const needle = query.trim().toLocaleLowerCase()
  return encounters.filter(
    (e) =>
      e.name.toLocaleLowerCase().includes(needle) &&
      labels.every((label) => e.labels.some((own) => sameLabel(own, label))),
  )
}

/** One page of the rows, from 0: the last one when there are no longer that many. */
export function pageOf<T>(rows: readonly T[], wanted: number) {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const page = Math.min(wanted, pages - 1)
  return { rows: rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), page, pages }
}

/** What the GM is looking for. Kept outside the page, so an editor comes back to the same place. */
export const useEncounterList = create<{ query: string; labels: string[]; page: number }>()(() => ({
  query: '',
  labels: [],
  page: 0,
}))
