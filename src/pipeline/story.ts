import { change, cut, fyLabel, list, longDate, money, monthYear, plural, words } from './format'
import type { Resolved } from './resolve'
import type { Filing, Money, Skipped, Story, Year } from './types'

const MAX_NAMES = 4
const MAX_EVENTS = 4

/** Financial years run from April to March. */
export const fyOfDate = (iso: string) => {
  const [y, m] = iso.split('-').map(Number)
  return m! >= 4 ? y! : y! - 1
}

export function shortName(company: string): string {
  const short = company.replace(/[\s,]+(\(?(private|pvt|public|limited|ltd|llp)\)?\.?[\s,]*)+$/i, '').trim()
  return cut(short || company)
}

const names = (filings: Filing[]) => list(filings.map((f) => f.person ?? 'an unnamed person'), MAX_NAMES)

function eventSentences(filings: Filing[], doubtful: Set<Filing>, lastHolders: { count: number; fy: number } | null, fy: number): string[] {
  const of = (kind: Filing['kind']) => filings.filter((f) => f.kind === kind)
  const out: string[] = []
  const when = (f: Filing) => (f.filed ? ` in ${monthYear(f.filed)}` : '')

  for (const f of of('incorporation')) {
    const capital = f.amount !== undefined ? ` with ${money(f.amount)} of capital` : ''
    const led = f.directors.length ? `, led by ${list(f.directors, MAX_NAMES)}` : ''
    out.push(`Registered${when(f)}${capital}${led}.`)
  }
  for (const f of of('share-allotment')) {
    const shares = f.shares !== undefined ? `${plural(f.shares, 'new share')}` : 'new shares'
    out.push(f.amount !== undefined ? `Raised ${money(f.amount)} by issuing ${shares}.` : `Issued ${shares}.`)
  }
  for (const f of of('loan-registered')) {
    out.push(`Took a ${f.amount !== undefined ? `${money(f.amount)} ` : ''}loan from ${f.lender ?? 'an unnamed lender'}, registered${when(f)}.`)
  }
  for (const f of of('loan-repaid')) {
    const amount = f.amount !== undefined ? `${money(f.amount)} ` : ''
    out.push(
      doubtful.has(f)
        ? 'Its repayment is dated before the loan, so we can’t confirm the loan is cleared.'
        : `Repaid a ${amount}loan from ${f.lender ?? 'an unnamed lender'}${when(f)}.`,
    )
  }
  const left = of('director-left')
  const joined = of('director-joined')
  if (left.length && joined.length) out.push(`${names(left)} left the board and ${names(joined)} joined.`)
  else if (left.length) out.push(`${names(left)} left the board.`)
  else if (joined.length) out.push(`${names(joined)} joined the board.`)

  const holders = of('annual-return').filter((f) => f.fy === fy).at(-1)?.shareholders
  if (holders !== undefined && lastHolders && holders !== lastHolders.count) {
    out.push(`${words(holders).replace(/^./, (c) => c.toUpperCase())} shareholders, ${holders > lastHolders.count ? 'up' : 'down'} from ${words(lastHolders.count)} in ${fyLabel(lastHolders.fy)}.`)
  }
  const other = [...new Set(of('other').map((f) => f.form))]
  if (other.length) out.push(`Also filed: ${list(other, 3)}.`)
  return out.length > MAX_EVENTS ? [...out.slice(0, MAX_EVENTS), 'More is listed under “See filings”.'] : out
}

function accountsText(year: Year, previous: Year | undefined, everProfit: boolean, isBest: boolean): { title: string; sentence: string } {
  const { revenue, profit } = year
  const loss = !!profit && profit.rupees < 0
  const profitText = !profit
    ? 'Profit isn’t given'
    : loss ? `Loss ${money(-profit.rupees)}`
    : profit.rupees === 0 ? 'No profit or loss'
    : `Profit ${money(profit.rupees)}`
  if (!revenue) return { title: loss ? 'A loss' : 'Accounts without readable revenue', sentence: `${profitText}.` }

  const growth = year.growth
  let revenueText = `Revenue ${money(revenue.rupees)}`
  if (growth) {
    const gap = year.fy - growth.from
    const against = gap === 1 ? 'the year before' : `${fyLabel(growth.from)}, ${words(gap)} years earlier`
    revenueText += `, ${change(growth.ratio)} ${against}`
  }

  const ratio = growth?.ratio ?? 1
  const pct = Math.round((ratio - 1) * 100)
  let title: string
  if (!previous) title = loss ? 'A small start, at a loss' : 'The first accounts on file'
  else if (loss) title = ratio < 0.995 ? 'Revenue dips and it makes a loss' : 'A loss'
  else if (profit && profit.rupees > 0 && !everProfit) title = 'First profit'
  else if (previous.profit && previous.profit.rupees < 0 && profit) title = 'Back in profit'
  else if (isBest) title = 'Best year on file'
  else if (year.fy - (growth?.from ?? year.fy) > 1) title = 'Accounts resume'
  else if (ratio >= 2) title = 'Revenue more than doubles'
  else if (pct > 0) title = `Revenue grows ${pct}%`
  else if (pct < 0) title = `Revenue falls ${-pct}%`
  else title = 'A steady year'
  if (!previous && loss && revenue.rupees > 1e8) title = 'The first accounts show a loss'
  return { title, sentence: `${revenueText}. ${profitText}.` }
}

function buildYears(r: Resolved): { years: Year[]; undated: Filing[] } {
  const buckets = new Map<number, Filing[]>()
  const undated: Filing[] = []
  for (const f of r.filings) {
    const annual = f.kind === 'accounts' || f.kind === 'annual-return'
    const fy = f.fy ?? (!annual && f.filed ? fyOfDate(f.filed) : null)
    if (fy === null) undated.push(f)
    else buckets.set(fy, [...(buckets.get(fy) ?? []), f])
  }
  const accountYears = [...r.accounts.keys()]
  const first = accountYears[0]
  const last = accountYears.at(-1)
  if (first !== undefined && last !== undefined) {
    for (let y = first; y <= last; y++) if (!buckets.has(y)) buckets.set(y, [])
  }

  const best = Math.max(...[...r.accounts.values()].map((f) => f.revenue?.rupees ?? -Infinity))
  const bestProfit = Math.max(...[...r.accounts.values()].map((f) => f.profit?.rupees ?? -Infinity))
  let previous: Year | undefined
  let everProfit = false
  let holders: { count: number; fy: number } | null = null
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
      filings: filings.toSorted((a, b) => (a.filed ?? '9999').localeCompare(b.filed ?? '9999')),
    }
    if (year.revenue && previous?.revenue && previous.revenue.rupees > 0) {
      year.growth = { ratio: year.revenue.rupees / previous.revenue.rupees, from: previous.fy, basedOn: previous.revenue.correction }
    }
    if (accounts) {
      const isBest = r.accounts.size > 2 && fy === last && year.revenue?.rupees === best && year.profit?.rupees === bestProfit
      const { title, sentence } = accountsText(year, previous, everProfit, isBest)
      year.title = title
      if (accounts.unit) year.sentences.push(sentence)
      else {
        year.title = 'Accounts with no usable unit'
        year.sentences.push('The accounts don’t say what unit they use, so we left the figures out.')
      }
      if (filings.some((f) => f.unused)) {
        year.revisedNote = accounts.revised ? 'From the revised accounts.' : 'More than one version is on file. We used the latest.'
      }
      if (year.revenue || year.profit) previous = year
      if ((year.profit?.rupees ?? 0) > 0) everProfit = true
    } else if (year.missing) {
      year.title = 'No accounts on file'
      year.sentences.push('Revenue and profit unknown.')
    } else {
      year.title = first === undefined ? plural(filings.length, 'filing') : fy > last! ? 'After the last accounts' : 'Before the first accounts'
    }
    const events = eventSentences(filings, r.doubtfulRepayments, holders, fy)
    const starts = filings.some((f) => f.kind === 'incorporation')
    year.sentences = starts ? [...events, ...year.sentences] : [...year.sentences, ...events]
    const count: number | undefined = filings.filter((f) => f.kind === 'annual-return').at(-1)?.shareholders
    if (count !== undefined) holders = { count, fy }
    years.push(year)
  }
  return { years, undated }
}

export function buildStory(companyInput: unknown, r: Resolved, skipped: Skipped[], total: number): Story {
  const company = typeof companyInput === 'string' && companyInput.trim() ? companyInput.trim() : 'Unnamed company'
  const short = shortName(company)
  const { years, undated } = buildYears(r)
  const withRevenue = years.filter((y) => y.revenue)
  const withProfit = years.filter((y) => y.profit)
  const first = withRevenue[0]
  const last = withRevenue.at(-1)
  const lastProfit = withProfit.at(-1)

  let headline = `${short}: ${plural(r.filings.length, 'filing')}, but no revenue on file`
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

  const summary: string[] = []
  const losses = withProfit.filter((y) => y.profit!.rupees < 0)
  if (withProfit.length && losses.length) {
    summary.push(
      losses.length === withProfit.length && losses.length > 1
        ? 'It made a loss in every year on file.'
        : `It made a loss in ${losses.length === 1 ? losses[0]!.label : `${words(losses.length)} years, ${list(losses.map((y) => y.label), 3)}`}.`,
    )
  } else if (withProfit.length > 1) summary.push('It made no losses in the years on file.')
  const missing = years.filter((y) => y.missing)
  if (missing.length) summary.push(`No accounts are on file for ${list(missing.map((y) => y.label), 3)}.`)
  if (!first) summary.push('We can show what was filed and when, but not how the business performed.')

  const keyNumbers: Story['keyNumbers'] = []
  if (last?.revenue) keyNumbers.push({ label: 'Revenue', value: money(last.revenue.rupees), note: `in ${last.label}`, money: last.revenue })
  if (lastProfit?.profit) {
    const p = lastProfit.profit
    keyNumbers.push({ label: p.rupees < 0 ? 'Loss' : 'Profit', value: money(Math.abs(p.rupees)), note: `in ${lastProfit.label}`, money: p })
  }
  if (withProfit.length > 1) {
    keyNumbers.push({ label: 'Years in profit', value: `${withProfit.filter((y) => y.profit!.rupees > 0).length} of ${withProfit.length}`, note: 'with accounts on file' })
  }

  const limits: string[] = []
  const lastAccounts = years.filter((y) => y.hasAccounts).at(-1)
  if (lastAccounts) limits.push(`The accounts stop at 31 March ${lastAccounts.fy + 1}. Anything since then isn’t shown.`)
  const dates = r.filings.map((f) => f.filed).filter((d) => d !== null).sort()
  if (dates.length) limits.push(`The last filing is dated ${longDate(dates.at(-1)!)}.`)
  limits.push('Loans, share issues and board changes are placed by filing date. The event itself may be earlier.')
  if (withProfit.length) limits.push('The filings don’t say whether profit is before or after tax.')
  limits.push('The filings record what happened, not why, so we don’t give reasons.')

  return { company, shortName: short, headline, summary, keyNumbers, headlineMoney, years, undated, problems: r.problems, skipped, total, limits }
}
