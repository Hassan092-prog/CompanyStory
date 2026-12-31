import { fyLabel, list } from '../format'
import type { Filing, Problem } from '../types'

/** Finds years between the first and last accounts that have no accounts or no annual return. */
export function checkGaps(filings: Filing[], accounts: Map<number, Filing>, problems: Problem[]) {
  const years = [...accounts.keys()]
  if (!years.length) return
  const all: number[] = []
  for (let y = years[0]!; y <= years.at(-1)!; y++) all.push(y)
  const missing = all.filter((y) => !accounts.has(y))
  if (missing.length) {
    const named = list(missing.map(fyLabel), 4)
    problems.push({
      key: 'missing-accounts',
      level: 'major',
      title: `No accounts on file for ${named}`,
      found: `There are accounts before and after, but none for ${named}.`,
      did: 'Left a gap in the charts, with no estimate.',
      why: 'We can’t tell whether they were never filed or are only absent from this file.',
      sources: [],
    })
  }
  const returns = new Set(filings.filter((f) => f.kind === 'annual-return').map((f) => f.fy))
  const without = all.filter((y) => !returns.has(y))
  if (without.length) {
    problems.push({
      key: 'missing-returns',
      level: 'minor',
      title: `Annual returns are missing for ${without.length} of ${all.length} years`,
      found: `None on file for ${list(without.map(fyLabel), 8)}.`,
      did: 'Gave no shareholder numbers for those years.',
      why: 'The annual return is the only filing here that counts shareholders.',
      sources: [],
    })
  }
}
