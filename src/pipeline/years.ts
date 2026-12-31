/** Groups filings into financial years and writes each year's entry in the timeline. */
import { byDate } from './checks/shared'
import { fyLabel, plural } from './format'
import type { Resolved } from './resolve'
import { accountsText, eventSentences, type Shareholders } from './sentences'
import type { Filing, Year } from './types'

/** The financial year a date falls in. Years run from April to March. */
const fyOfDate = (iso: string) => {
  const [y, m] = iso.split('-').map(Number)
  return m! >= 4 ? y! : y! - 1
}

/**
 * Accounts and annual returns belong to the year they state, because they are filed after it ends.
 * Other filings state no year, so they go by filing date. Filings with neither are `undated`.
 */
function placeInYears(filings: Filing[]): { buckets: Map<number, Filing[]>; undated: Filing[] } {
  const buckets = new Map<number, Filing[]>()
  const undated: Filing[] = []
  for (const f of filings) {
    const annual = f.kind === 'accounts' || f.kind === 'annual-return'
    const fy = f.fy ?? (!annual && f.filed ? fyOfDate(f.filed) : null)
    if (fy === null) undated.push(f)
    else buckets.set(fy, [...(buckets.get(fy) ?? []), f])
  }
  return { buckets, undated }
}

/** Builds one entry per financial year, oldest first, including years with nothing on file. */
export function buildYears(r: Resolved): { years: Year[]; undated: Filing[] } {
  const { buckets, undated } = placeInYears(r.filings)
  const accountYears = [...r.accounts.keys()]
  const first = accountYears[0]
  const last = accountYears.at(-1)
  // Give gaps an entry of their own, so a missing year is shown and not skipped over.
  if (first !== undefined && last !== undefined) {
    for (let y = first; y <= last; y++) if (!buckets.has(y)) buckets.set(y, [])
  }

  const best = Math.max(...[...r.accounts.values()].map((f) => f.revenue?.rupees ?? -Infinity))
  const bestProfit = Math.max(...[...r.accounts.values()].map((f) => f.profit?.rupees ?? -Infinity))
  // Carried from year to year, so each one can be compared with what came before.
  let previous: Year | undefined
  let everProfit = false
  let holders: Shareholders | null = null
  const years: Year[] = []

  for (const [fy, filings] of [...buckets].sort(([a], [b]) => a - b)) {
    const accounts = r.accounts.get(fy)
    const year: Year = {
      fy,
      label: fyLabel(fy),
      title: '',
      sentences: [],
      revenue: accounts?.revenue,
      profit: accounts?.profit,
      hasAccounts: !!accounts,
      missing: !accounts && first !== undefined && fy > first && fy < last!,
      filings: filings.toSorted(byDate),
    }
    if (year.revenue && previous?.revenue && previous.revenue.rupees > 0) {
      year.growth = {
        ratio: year.revenue.rupees / previous.revenue.rupees,
        from: previous.fy,
        basedOn: previous.revenue.correction,
      }
    }
    if (accounts) {
      // Only the latest year can be called the best, and only with a few years to compare.
      const isBest =
        r.accounts.size > 2 && fy === last && year.revenue?.rupees === best && year.profit?.rupees === bestProfit
      const { title, sentence } = accountsText(year, previous, everProfit, isBest)
      year.title = title
      if (accounts.unit) year.sentences.push(sentence)
      else {
        year.title = 'Accounts with no usable unit'
        year.sentences.push('The accounts don’t say what unit they use, so we left the figures out.')
      }
      if (filings.some((f) => f.unused)) {
        year.revisedNote = accounts.revised
          ? 'From the revised accounts.'
          : 'More than one version is on file. We used the latest.'
      }
      if (year.revenue || year.profit) previous = year
      if ((year.profit?.rupees ?? 0) > 0) everProfit = true
    } else if (year.missing) {
      year.title = 'No accounts on file'
      year.sentences.push('Revenue and profit unknown.')
    } else {
      year.title =
        first === undefined
          ? plural(filings.length, 'filing')
          : fy > last!
            ? 'After the last accounts'
            : 'Before the first accounts'
    }
    const events = eventSentences(filings, r.doubtfulRepayments, holders, fy)
    // A company is registered before it trades, so that comes first.
    const starts = filings.some((f) => f.kind === 'incorporation')
    year.sentences = starts ? [...events, ...year.sentences] : [...year.sentences, ...events]
    const count: number | undefined = filings.filter((f) => f.kind === 'annual-return').at(-1)?.shareholders
    if (count !== undefined) holders = { count, fy }
    years.push(year)
  }
  return { years, undated }
}
