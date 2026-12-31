/**
 * Step 4: write the finished story from the settled filings.
 * Everything on the page comes from the object returned by `buildStory`.
 */
import { cut, list, longDate, money, plural, words } from './format'
import { clean } from './read'
import type { Resolved } from './resolve'
import type { Filing, Money, Skipped, Story, Year } from './types'
import { buildYears } from './years'

/** Only this much of a name is examined. The pattern below gets very slow on huge ones. */
const NAME_EXAMINED = 300

/** "Tarangini Packaging Private Limited" becomes "Tarangini Packaging". */
function shortName(company: string): string {
  const short = company
    .slice(0, NAME_EXAMINED)
    .replace(/[\s,]+(\(?(private|pvt|public|limited|ltd|llp)\)?\.?[\s,]*)+$/i, '')
    .trim()
  return cut(short || company)
}

/** The one-line story, plus the figures in it so the page can note any that were corrected. */
function writeHeadline(
  short: string,
  withRevenue: Year[],
  filingCount: number,
): { headline: string; headlineMoney: Money[] } {
  const first = withRevenue[0]
  const last = withRevenue.at(-1)
  let headline = `${short}: ${plural(filingCount, 'filing')}, but no revenue on file`
  const headlineMoney: Money[] = []
  if (first?.revenue && last?.revenue) {
    if (first === last) {
      headline = `${short} reported revenue of ${money(last.revenue.rupees)} in ${last.label}`
      headlineMoney.push(last.revenue)
    } else {
      const span = last.fy - first.fy
      const from = first.revenue.rupees
      const to = last.revenue.rupees
      const verb = to > from ? 'grew its revenue' : to < from ? 'saw its revenue fall' : 'kept its revenue level,'
      headline = `${short} ${verb} from ${money(from)} to ${money(to)} in ${words(span)} year${span === 1 ? '' : 's'}`
      headlineMoney.push(first.revenue, last.revenue)
    }
  }
  return { headline, headlineMoney }
}

/** Years named in the summary before it says "and 5 more". */
const YEARS_NAMED = 3
const labelsOf = (years: Year[]) => years.map((y) => y.label)

function describeLosses(withProfit: Year[]): string | null {
  const losses = withProfit.filter((y) => y.profit!.rupees < 0)
  if (losses.length === 0) return withProfit.length > 1 ? 'It made no losses in the years on file.' : null
  if (losses.length === 1) return `It made a loss in ${losses[0]!.label}.`
  if (losses.length === withProfit.length) return 'It made a loss in every year on file.'
  return `It made a loss in ${words(losses.length)} years, ${list(labelsOf(losses), YEARS_NAMED)}.`
}

/** What the headline leaves out: losses, missing years and missing revenue. */
function writeSummary(years: Year[], withProfit: Year[]): string[] {
  const summary: string[] = []
  const losses = describeLosses(withProfit)
  if (losses) summary.push(losses)

  const missing = years.filter((y) => y.missing)
  if (missing.length) summary.push(`No accounts are on file for ${list(labelsOf(missing), YEARS_NAMED)}.`)

  if (!years.some((y) => y.revenue)) {
    summary.push('We can show what was filed and when, but not how the business performed.')
  }
  return summary
}

/** The figures under the headline. Fewer appear when the filings don't give them. */
function pickKeyNumbers(withRevenue: Year[], withProfit: Year[]): Story['keyNumbers'] {
  const last = withRevenue.at(-1)
  const lastProfit = withProfit.at(-1)
  const keyNumbers: Story['keyNumbers'] = []
  if (last?.revenue)
    keyNumbers.push({
      label: 'Revenue',
      value: money(last.revenue.rupees),
      note: `in ${last.label}`,
      money: last.revenue,
    })
  if (lastProfit?.profit) {
    const p = lastProfit.profit
    keyNumbers.push({
      label: p.rupees < 0 ? 'Loss' : 'Profit',
      value: money(Math.abs(p.rupees)),
      note: `in ${lastProfit.label}`,
      money: p,
    })
  }
  if (withProfit.length > 1) {
    keyNumbers.push({
      label: 'Years in profit',
      value: `${withProfit.filter((y) => y.profit!.rupees > 0).length} of ${withProfit.length}`,
      note: 'with accounts on file',
    })
  }
  return keyNumbers
}

/** What the filings can't tell the reader. */
function writeLimits(filings: Filing[], years: Year[], withProfit: Year[]): string[] {
  const limits: string[] = []
  const lastAccounts = years.filter((y) => y.hasAccounts).at(-1)
  if (lastAccounts)
    limits.push(`The accounts stop at 31 March ${lastAccounts.fy + 1}. Results after that aren’t in this file.`)
  const dates = filings
    .map((f) => f.filed)
    .filter((d) => d !== null)
    .sort()
  if (dates.length) limits.push(`The last filing is dated ${longDate(dates.at(-1)!)}.`)
  limits.push('Loans, share issues and board changes are placed by filing date. The event itself may be earlier.')
  if (withProfit.length) limits.push('The filings don’t say whether profit is before or after tax.')
  limits.push('The filings record what happened, not why, so we don’t give reasons.')
  return limits
}

export function buildStory(companyInput: unknown, resolved: Resolved, skipped: Skipped[], total: number): Story {
  const company = (typeof companyInput === 'string' && clean(companyInput)) || 'Unnamed company'
  const short = shortName(company)
  const { years, undated } = buildYears(resolved)
  const withRevenue = years.filter((y) => y.revenue)
  const withProfit = years.filter((y) => y.profit)

  return {
    company,
    shortName: short,
    ...writeHeadline(short, withRevenue, resolved.filings.length),
    summary: writeSummary(years, withProfit),
    keyNumbers: pickKeyNumbers(withRevenue, withProfit),
    years,
    undated,
    problems: resolved.problems,
    skipped,
    total,
    limits: writeLimits(resolved.filings, years, withProfit),
  }
}
