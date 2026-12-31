import { asFiled, fyLabel, money } from '../format'
import { UNITS } from '../read'
import type { Filing, Money, Problem } from '../types'

/** A figure must be this many times larger or smaller than both neighbours to look wrong. */
const OUTLIER = 20
/** The neighbours must be within this many times of each other, or they prove nothing. */
const NEIGHBOURS_AGREE = 5
/** The corrected figure may be at most this many times outside the range of its neighbours. */
const FITS_WITHIN = 3
/** Neighbours can be up to this many years away, which allows for one missing year. */
const MAX_YEARS_APART = 2
/** Year-on-year changes this large are flagged even when we can't correct them. */
const UNEXPLAINED_JUMP = 50

/** The units considered when correcting. The others are rarely used in Indian accounts. */
const CANDIDATES = ['rupees', 'lakhs', 'crores']

type Row = [fy: number, accounts: Filing]
const revenueOf = (row: Row | undefined) => row?.[1].revenue?.rupees

/**
 * Finds the unit that makes a figure fit between its neighbours, or null when the figure isn't
 * clearly wrong or no unit clearly fits.
 */
function findBetterUnit(accounts: Filing, before: number, after: number): string | null {
  const now = accounts.revenue!.rupees
  const low = Math.min(before, after)
  const high = Math.max(before, after)
  const isOutlier = now * OUTLIER < low || now > high * OUTLIER
  if (!isOutlier || high / low > NEIGHBOURS_AGREE) return null

  const inRupees = (unit: string) => accounts.rawRevenue! * UNITS[unit]!
  // Units differ by factors of 100, so closeness is measured in ratios (logs), not rupees.
  const middle = Math.sqrt(low * high)
  const distance = (unit: string) => Math.abs(Math.log(inRupees(unit) / middle))
  const best = CANDIDATES.filter((unit) => unit !== accounts.unit).sort((a, b) => distance(a) - distance(b))[0]!
  const fits = inRupees(best) >= low / FITS_WITHIN && inRupees(best) <= high * FITS_WITHIN
  return fits ? best : null
}

/** Re-reads a figure in another unit, keeping what was filed and why we changed it. */
function correct(raw: number | undefined, figure: Money | undefined, unit: string, reason: string): Money | undefined {
  if (raw === undefined || !figure) return figure
  return {
    ...figure,
    rupees: Math.round(raw * UNITS[unit]!),
    correction: { filed: figure.filed, used: asFiled(raw, unit), reason },
  }
}

/**
 * Corrects a unit only when the years on both sides disagree with it, agree with each other,
 * and another unit makes it fit. Anything less certain is left as filed.
 *
 * This edits `revenue` and `profit` on the filing, so it must run before anything compares years.
 */
export function correctUnits(accounts: Map<number, Filing>, problems: Problem[]) {
  const rows: Row[] = [...accounts].filter(([, f]) => (f.revenue?.rupees ?? 0) > 0)

  rows.forEach(([fy, f], i) => {
    const previous = rows[i - 1]
    const next = rows[i + 1]
    if (!previous || !next || !f.unit) return
    if (fy - previous[0] > MAX_YEARS_APART || next[0] - fy > MAX_YEARS_APART) return
    const before = revenueOf(previous)!
    const after = revenueOf(next)!
    const unit = findBetterUnit(f, before, after)
    if (!unit) return

    const reason = `The years on either side are ${money(before)} and ${money(after)}.`
    f.revenue = correct(f.rawRevenue, f.revenue, unit, reason)
    f.profit = correct(f.rawProfit, f.profit, unit, reason)

    const { filed, used } = f.revenue!.correction!
    const profitPart = f.profit?.correction
      ? ` Profit changes the same way, from ${f.profit.correction.filed} to ${f.profit.correction.used} (${money(f.profit.rupees)}).`
      : ''
    problems.push({
      key: `unit-${fy}`,
      level: 'major',
      title: `${fyLabel(fy)} figures look like they’re in the wrong unit`,
      found: `Revenue was filed as ${filed}. ${reason}`,
      did: `Corrected by us: filed as ${filed}, read as ${used}.${profitPart}`,
      why: `Read in ${unit}, the figure fits the years around it. This is our reading, so check it against the original filing.`,
      sources: [f.id],
    })
  })

  flagUnexplainedJumps(rows, problems)
}

/** Runs once corrections are in, so it only reports jumps that are still there. */
function flagUnexplainedJumps(rows: Row[], problems: Problem[]) {
  for (let i = 1; i < rows.length; i++) {
    const [previous, current] = [rows[i - 1]!, rows[i]!]
    const before = revenueOf(previous)!
    const now = revenueOf(current)!
    const ratio = now / before
    if (ratio < UNEXPLAINED_JUMP && ratio > 1 / UNEXPLAINED_JUMP) continue
    problems.push({
      key: `jump-${current[0]}`,
      level: 'major',
      title: `Revenue changes sharply in ${fyLabel(current[0])}`,
      found: `It goes from ${money(before)} to ${money(now)}.`,
      did: 'Left both figures as filed.',
      why: 'One may be in the wrong unit, but there isn’t enough around it to tell which.',
      sources: [previous[1].id, current[1].id],
    })
  }
}
