import { fyLabel, money } from '../format'
import type { Filing, Problem } from '../types'
import { byDate, groupBy, idsOf, timesOver } from './shared'

/** The write-up compares only the most recent versions, however many there are. */
const VERSIONS_LISTED = 3

const describe = (f: Filing) =>
  `${f.id}: revenue ${f.revenue ? money(f.revenue.rupees) : 'not readable'}, profit ${f.profit ? money(f.profit.rupees) : 'not readable'}`

/**
 * Picks one set of accounts for each financial year: the latest one marked as revised or, if none
 * is, the latest filed. The others stay on file, labelled with the filing that replaced them.
 */
export function chooseAccounts(filings: Filing[], problems: Problem[]): Map<number, Filing> {
  const accounts = filings.filter((f) => f.kind === 'accounts' && f.fy !== null)
  const chosen = new Map<number, Filing>()
  for (const [fy, versions] of groupBy(accounts, (f) => f.fy!)) {
    const sorted = versions.toSorted(byDate)
    const revised = sorted.filter((f) => f.revised)
    const pick = (revised.length ? revised : sorted).at(-1)!
    chosen.set(fy, pick)
    if (versions.length === 1) continue
    for (const f of versions) if (f !== pick) f.unused = `Replaced by ${pick.id}`
    problems.push({
      key: `versions-${fy}`,
      level: 'major',
      title: `${fyLabel(fy)} accounts were filed ${timesOver(versions.length)}`,
      found: `${sorted.slice(-VERSIONS_LISTED).map(describe).join('. ')}.`,
      did: revised.length ? `Used the revised accounts, ${pick.id}.` : `Used the latest filing, ${pick.id}.`,
      why: revised.length
        ? 'A revised filing replaces the earlier one. The filings don’t say why it changed.'
        : 'None is marked as revised, so we took the most recent.',
      sources: idsOf(sorted),
    })
  }
  return new Map([...chosen].sort(([a], [b]) => a - b))
}
