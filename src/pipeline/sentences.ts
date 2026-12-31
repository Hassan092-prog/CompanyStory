/** Writes the sentences for one year. All wording comes from these templates, so no AI is involved. */
import { change, fyLabel, list, money, monthYear, plural, words } from './format'
import type { Filing, Year } from './types'

/** Limits that keep a busy year readable. The rest is one tap away under "See filings". */
const MAX_NAMES = 4
const MAX_EVENTS = 4
/** Revenue must fall by at least half a percent to be called a dip. */
const CLEAR_FALL = 0.995

const names = (filings: Filing[]) =>
  list(
    filings.map((f) => f.person ?? 'an unnamed person'),
    MAX_NAMES,
  )

/** The last known number of shareholders, and the year it came from. */
export interface Shareholders {
  count: number
  fy: number
}

/**
 * One short sentence for each kind of event in a year, in a fixed order.
 * Only says what the filings say: no reasons, and no claim that a doubtful loan was repaid.
 */
export function eventSentences(
  filings: Filing[],
  doubtful: Set<Filing>,
  lastHolders: Shareholders | null,
  fy: number,
): string[] {
  const of = (kind: Filing['kind']) => filings.filter((f) => f.kind === kind)
  const out: string[] = []
  const when = (f: Filing) => (f.filed ? ` in ${monthYear(f.filed)}` : '')

  for (const f of of('incorporation')) {
    const capital = f.amount !== undefined ? ` with ${money(f.amount)} of capital` : ''
    const led = f.directors.length ? `. First directors: ${list(f.directors, MAX_NAMES)}` : ''
    out.push(`Registered${when(f)}${capital}${led}.`)
  }
  for (const f of of('share-allotment')) {
    const shares = f.shares !== undefined ? `${plural(f.shares, 'new share')}` : 'new shares'
    out.push(f.amount !== undefined ? `Raised ${money(f.amount)} by issuing ${shares}.` : `Issued ${shares}.`)
  }
  for (const f of of('loan-registered')) {
    out.push(
      `Took a ${f.amount !== undefined ? `${money(f.amount)} ` : ''}loan from ${f.lender ?? 'an unnamed lender'}, registered${when(f)}.`,
    )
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

  // Shareholders are only worth a sentence when the number changes.
  const holders = of('annual-return')
    .filter((f) => f.fy === fy)
    .at(-1)?.shareholders
  if (holders !== undefined && lastHolders && holders !== lastHolders.count) {
    out.push(
      `${words(holders).replace(/^./, (c) => c.toUpperCase())} shareholders, ${holders > lastHolders.count ? 'up' : 'down'} from ${words(lastHolders.count)} in ${fyLabel(lastHolders.fy)}.`,
    )
  }
  const other = [...new Set(of('other').map((f) => f.form))]
  if (other.length) out.push(`Also filed: ${list(other, 3)}.`)
  return out.length > MAX_EVENTS ? [...out.slice(0, MAX_EVENTS), 'More is listed under “See filings”.'] : out
}

/**
 * The title and figures for a year with accounts. The first matching title wins, so the order runs
 * from the most to the least important thing about the year.
 */
export function accountsText(
  year: Year,
  /** The last year before this one that had figures */
  previous: Year | undefined,
  /** Whether any earlier year made a profit */
  everProfit: boolean,
  isBest: boolean,
): { title: string; sentence: string } {
  const { revenue, profit } = year
  const loss = !!profit && profit.rupees < 0
  const profitText = !profit
    ? 'Profit isn’t given'
    : loss
      ? `Loss ${money(-profit.rupees)}`
      : profit.rupees === 0
        ? 'No profit or loss'
        : `Profit ${money(profit.rupees)}`
  if (!revenue) return { title: loss ? 'A loss' : 'Accounts without readable revenue', sentence: `${profitText}.` }

  const growth = year.growth
  let revenueText = `Revenue ${money(revenue.rupees)}`
  if (growth) {
    // Name the year when it isn't the one just before, so growth across a gap isn't misread.
    const gap = year.fy - growth.from
    const against = gap === 1 ? 'the year before' : `${fyLabel(growth.from)}, ${words(gap)} years earlier`
    revenueText += `, ${change(growth.ratio)} ${against}`
  }

  const ratio = growth?.ratio ?? 1
  const pct = Math.round((ratio - 1) * 100)
  let title: string
  if (!previous) title = loss ? 'The first accounts show a loss' : 'The first accounts on file'
  else if (loss) title = ratio < CLEAR_FALL ? 'Revenue dips and it makes a loss' : 'A loss'
  else if (profit && profit.rupees > 0 && !everProfit) title = 'First profit'
  else if (previous.profit && previous.profit.rupees < 0 && profit) title = 'Back in profit'
  else if (isBest) title = 'Best year on file'
  else if (year.fy - (growth?.from ?? year.fy) > 1) title = 'Accounts resume'
  else if (ratio >= 2) title = 'Revenue more than doubles'
  else if (pct > 0) title = `Revenue grows ${pct}%`
  else if (pct < 0) title = `Revenue falls ${-pct}%`
  else title = 'A steady year'
  return { title, sentence: `${revenueText}. ${profitText}.` }
}
