import { z } from 'zod'

export const MAX_LABELS = 12
export const MAX_LABEL = 30

/** Words the GM gives to encounters, to find them again. One exists as long as it is in use. */
export const LabelsSchema = z.array(z.string().trim().min(1).max(MAX_LABEL)).max(MAX_LABELS)

export const sameLabel = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase()

/** With one more label, spelled as in `known` when it is there under other capitals. */
export function addLabel(
  labels: readonly string[],
  typed: string,
  known: readonly string[] = [],
): string[] {
  const label = typed.trim().slice(0, MAX_LABEL).trim()
  if (!label || labels.length >= MAX_LABELS || labels.some((l) => sameLabel(l, label))) {
    return [...labels]
  }
  return [...labels, known.find((l) => sameLabel(l, label)) ?? label]
}

/** Every label in use, once, in alphabetical order. */
export function labelsInUse(owners: readonly { labels: readonly string[] }[]): string[] {
  const all = owners.flatMap((o) => o.labels)
  return all
    .filter((label, i) => all.findIndex((l) => sameLabel(l, label)) === i)
    .sort((a, b) => a.localeCompare(b))
}
