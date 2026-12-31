import { list, plural, words } from '../format'
import type { Filing, Problem } from '../types'
import { groupBy, idsOf } from './shared'

/** Picks the verb for a count: verb(1, 'has', 'have') is "has". */
const verb = (n: number, one: string, many: string) => (n === 1 ? one : many)

/** Missing, unusual or repeated values inside individual filings. All are minor. */
export function checkFields(filings: Filing[], problems: Problem[]) {
  const accounts = filings.filter((f) => f.kind === 'accounts')

  /** Records one problem covering every affected filing, or nothing if there are none. */
  const report = (
    affected: Filing[],
    problem: Omit<Problem, 'level' | 'sources' | 'title'> & { title: (n: number) => string },
  ) => {
    if (!affected.length) return
    problems.push({
      ...problem,
      level: 'minor',
      title: problem.title(affected.length),
      sources: [...new Set(idsOf(affected))],
    })
  }

  const units = [...new Set(accounts.map((f) => f.unit).filter((u) => u !== undefined))]
  if (units.length > 1) {
    problems.push({
      key: 'mixed-units',
      level: 'minor',
      title: `Accounts are filed in ${words(units.length)} different units`,
      found: `Figures are given in ${list(units)}.`,
      did: 'Converted everything to rupees before comparing.',
      why: 'Otherwise the years can’t be compared. “See filings” shows each figure as filed.',
      sources: [],
    })
  }

  report(
    accounts.filter((f) => !f.unit),
    {
      key: 'no-unit',
      title: (n) => `${plural(n, 'set')} of accounts ${verb(n, 'has', 'have')} no usable unit`,
      found: 'The filing doesn’t say whether figures are in rupees, lakhs or crores.',
      did: 'Listed the filing but left its figures out of the charts.',
      why: 'A guess could be wrong by 100 times or more.',
    },
  )

  report(
    accounts.filter((f) => f.unit && (f.rawRevenue === undefined || f.rawProfit === undefined)),
    {
      key: 'partial',
      title: (n) => `${plural(n, 'set')} of accounts ${verb(n, 'gives', 'give')} only one figure`,
      found: 'Either revenue or profit is missing or isn’t a readable number.',
      did: 'Used the one we could read and marked the other “Not given”.',
      why: 'We don’t estimate missing figures.',
    },
  )

  report(
    accounts.filter((f) => (f.rawRevenue ?? 0) < 0),
    {
      key: 'negative-revenue',
      title: (n) => `${plural(n, 'filing')} ${verb(n, 'gives', 'give')} negative revenue`,
      found: 'Revenue is below zero.',
      did: 'Left that revenue figure out.',
      why: 'Sales can’t normally be negative, so this is likely a mistake.',
    },
  )

  report(
    filings.filter((f) => (f.kind === 'accounts' || f.kind === 'annual-return') && f.fy === null),
    {
      key: 'no-year',
      title: (n) => `${plural(n, 'annual filing')} ${verb(n, 'has', 'have')} no clear financial year`,
      found: 'The financial year is missing or doesn’t make sense.',
      did: 'Kept the filing in the list but out of the charts.',
      why: 'We can’t tell which year it belongs to.',
    },
  )

  report(
    filings.filter((f) => !f.filed),
    {
      key: 'bad-date',
      title: (n) => `${plural(n, 'filing')} ${verb(n, 'has', 'have')} no readable date`,
      found: 'The filing date is missing or isn’t a real date.',
      did: 'Kept the filing, without placing it by date.',
      why: 'We don’t guess dates.',
    },
  )

  report(
    filings.filter((f) => f.dateStyle === 'day-first' || f.dateStyle === 'month-first'),
    {
      key: 'date-style',
      title: (n) => `${plural(n, 'date')} ${verb(n, 'is', 'are')} written in a different style`,
      found: 'Some dates use slashes or dots, such as 29/10/2019.',
      did: 'Read them with the day first, unless only month first was possible.',
      why: 'That is how dates are written in India.',
    },
  )

  // True copies were removed earlier, so any ID still shared belongs to different filings.
  const shared = [...groupBy(filings, (f) => f.id).values()].filter((group) => group.length > 1)
  report(
    shared.map((group) => group[0]!),
    {
      key: 'shared-id',
      title: (n) => `${plural(n, 'ID')} ${verb(n, 'is', 'are')} used for different filings`,
      found: 'The same ID appears on filings with different contents.',
      did: 'Kept each as a separate filing.',
      why: 'The contents differ, so they aren’t copies.',
    },
  )
}
