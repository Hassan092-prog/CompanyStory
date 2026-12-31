import { fyLabel, list, longDate, monthYear } from '../format'
import type { Filing, Problem } from '../types'
import { idsOf } from './shared'

const DAY = 24 * 60 * 60 * 1000
/** Days beyond the company's usual delay before we mention it. */
const LATE_DAYS = 60
/** With fewer years than this, there is no "usual" to compare with. */
const MIN_YEARS_FOR_USUAL = 3

/** Late years named before the write-up says "and 5 more". */
const NAMED = 4

/** Days between the end of the financial year (31 March) and the filing date. */
const delay = (fy: number, f: Filing) => (Date.parse(f.filed!) - Date.UTC(fy + 1, 2, 31)) / DAY

/**
 * Flags accounts dated before their year ended, and accounts filed much later than this company
 * usually files. "Late" is measured against the company's own habit, not the legal deadline,
 * which is sometimes extended.
 */
export function checkTiming(accounts: Map<number, Filing>, problems: Problem[]) {
  const dated = [...accounts].filter(([, f]) => f.filed)
  for (const [fy, f] of dated) {
    if (delay(fy, f) >= 0) continue
    problems.push({
      key: `early-${fy}`,
      level: 'minor',
      title: `${fyLabel(fy)} accounts are dated before the year ended`,
      found: `${f.id} is dated ${longDate(f.filed!)}, but the year ended on 31 March ${fy + 1}.`,
      did: 'Kept the figures and the date as filed.',
      why: 'The date or the financial year is probably wrong, and we can’t tell which.',
      sources: [f.id],
    })
  }
  // Revised accounts are always later, so they would distort what is usual.
  const usual = dated.filter(([, f]) => !f.revised)
  if (usual.length < MIN_YEARS_FOR_USUAL) return
  const delays = usual.map(([fy, f]) => delay(fy, f)).sort((a, b) => a - b)
  const median = delays[Math.floor(delays.length / 2)]!
  const late = usual.filter(([fy, f]) => delay(fy, f) > median + LATE_DAYS)
  if (!late.length) return
  const lateYears = late.map(([fy]) => fyLabel(fy))
  // Any year works here: we only want the month that falls `median` days after 31 March.
  const usualMonth = monthYear(new Date(Date.UTC(2001, 2, 31) + median * DAY).toISOString().slice(0, 10)).split(' ')[0]
  problems.push({
    key: 'late-accounts',
    level: 'minor',
    title: `${list(lateYears, NAMED)} accounts came later than usual`,
    found: `${late
      .slice(0, NAMED)
      .map(([, f]) => `${f.id} was filed in ${monthYear(f.filed!)}`)
      .join('. ')}. This company usually files in ${usualMonth}.`,
    did: 'Used the figures as normal.',
    why: 'Deadlines are sometimes extended, so we don’t call this a breach.',
    sources: idsOf(late.map(([, f]) => f)),
  })
}
