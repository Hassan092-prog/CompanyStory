import type { Filing } from '../types'

/** Oldest first. Filings with no readable date go last. */
export const byDate = (a: Filing, b: Filing) => (a.filed ?? '9999').localeCompare(b.filed ?? '9999')

export const idsOf = (filings: Filing[]) => filings.map((f) => f.id)

/** Groups items by a key, keeping the order in which keys first appear. */
export function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  return groups
}

/** "twice", "3 times" */
export const timesOver = (n: number) => (n === 2 ? 'twice' : `${n} times`)
