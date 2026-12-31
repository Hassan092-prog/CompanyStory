import { asFiled, fyLabel, list, longDate, money, monthYear, plural, words } from './format'
import { UNITS } from './normalise'
import type { Filing, Money, Problem } from './types'

export interface Resolved {
  filings: Filing[]
  /** The one set of accounts used for each financial year */
  accounts: Map<number, Filing>
  problems: Problem[]
  /** Repayments dated before the loan they match */
  doubtfulRepayments: Set<Filing>
}

const byDate = (a: Filing, b: Filing) => (a.filed ?? '9999').localeCompare(b.filed ?? '9999')
const DAY = 864e5
const ids = (filings: Filing[]) => filings.map((f) => f.id)

/** Same content counts as the same filing, even if the date is written differently. */
function removeDuplicates(filings: Filing[], problems: Problem[]): Filing[] {
  const groups = new Map<string, Filing[]>()
  for (const f of filings) {
    const content = f.rows.filter((r) => r.label !== 'Filed on').map((r) => `${r.label}=${r.value}`).sort()
    const key = JSON.stringify([f.hasId ? f.id : '', f.form.toLowerCase(), f.filed ?? f.filedRaw, content])
    groups.set(key, [...(groups.get(key) ?? []), f])
  }
  const kept: Filing[] = []
  for (const group of groups.values()) {
    const keep = group.find((f) => f.dateStyle === 'iso') ?? group[0]!
    kept.push(keep)
    if (group.length === 1) continue
    const styles = [...new Set(group.map((f) => f.filedRaw))]
    const styleNote = styles.length > 1 && keep.filed
      ? ` The copies write the date as ${list(styles)}. Both mean ${longDate(keep.filed)}.`
      : ''
    problems.push({
      key: `duplicate-${keep.id}`,
      level: 'minor',
      title: `${keep.hasId ? keep.id : `A filing with no ID (${keep.form.toLowerCase()})`} is listed ${group.length === 2 ? 'twice' : `${group.length} times`}`,
      found: `The same ${keep.form.toLowerCase()} filing appears ${group.length === 2 ? 'twice' : `${group.length} times`}.${styleNote}`,
      did: 'Counted it once.',
      why: 'Everything else in the copies is identical.',
      sources: [keep.id],
    })
  }
  return kept
}

function chooseAccounts(filings: Filing[], problems: Problem[]): Map<number, Filing> {
  const byYear = new Map<number, Filing[]>()
  for (const f of filings) {
    if (f.kind === 'accounts' && f.fy !== null) byYear.set(f.fy, [...(byYear.get(f.fy) ?? []), f])
  }
  const chosen = new Map<number, Filing>()
  for (const [fy, versions] of byYear) {
    const sorted = versions.toSorted(byDate)
    const revised = sorted.filter((f) => f.revised)
    const pick = (revised.length ? revised : sorted).at(-1)!
    chosen.set(fy, pick)
    if (versions.length === 1) continue
    for (const f of versions) if (f !== pick) f.unused = `Replaced by ${pick.id}`
    const describe = (f: Filing) =>
      `${f.id}: revenue ${f.revenue ? money(f.revenue.rupees) : 'not readable'}, profit ${f.profit ? money(f.profit.rupees) : 'not readable'}`
    problems.push({
      key: `versions-${fy}`,
      level: 'major',
      title: `${fyLabel(fy)} accounts were filed ${versions.length === 2 ? 'twice' : `${versions.length} times`}`,
      found: `${sorted.slice(-3).map(describe).join('. ')}.`,
      did: revised.length ? `Used the revised accounts, ${pick.id}.` : `Used the latest filing, ${pick.id}.`,
      why: revised.length
        ? 'A revised filing replaces the earlier one. The filings don’t say why it changed.'
        : 'None is marked as revised, so we took the most recent.',
      sources: ids(sorted),
    })
  }
  return new Map([...chosen].sort(([a], [b]) => a - b))
}

const FAR = 20

/**
 * Corrects a unit only when the years on both sides disagree with it, agree with each other,
 * and another unit makes it fit. Anything less certain is flagged and left as filed.
 */
function checkUnits(accounts: Map<number, Filing>, problems: Problem[]) {
  const rows = [...accounts].filter(([, f]) => (f.revenue?.rupees ?? 0) > 0)
  const value = (i: number) => rows[i]?.[1].revenue?.rupees

  rows.forEach(([fy, f], i) => {
    const before = value(i - 1)
    const after = value(i + 1)
    if (!before || !after || !f.unit || fy - rows[i - 1]![0] > 2 || rows[i + 1]![0] - fy > 2) return
    const now = value(i)!
    const low = Math.min(before, after)
    const high = Math.max(before, after)
    const outlier = now * FAR < low || now > high * FAR
    if (!outlier || high / low > 5) return
    const middle = Math.sqrt(low * high)
    const distance = (unit: string) => Math.abs(Math.log((f.rawRevenue! * UNITS[unit]!) / middle))
    const best = ['rupees', 'lakhs', 'crores'].filter((u) => u !== f.unit).sort((a, b) => distance(a) - distance(b))[0]!
    const fitted = f.rawRevenue! * UNITS[best]!
    if (fitted < low / 3 || fitted > high * 3) return

    const reason = `The years on either side are ${money(before)} and ${money(after)}.`
    const fix = (raw: number | undefined, m: Money | undefined): Money | undefined =>
      raw === undefined || !m
        ? m
        : { ...m, rupees: Math.round(raw * UNITS[best]!), correction: { filed: m.filed, used: asFiled(raw, best), reason } }
    f.revenue = fix(f.rawRevenue, f.revenue)
    f.profit = fix(f.rawProfit, f.profit)
    const profitPart = f.profit?.correction
      ? ` Profit changes the same way, from ${f.profit.correction.filed} to ${f.profit.correction.used} (${money(f.profit.rupees)}).`
      : ''
    problems.push({
      key: `unit-${fy}`,
      level: 'major',
      title: `${fyLabel(fy)} figures look like they’re in the wrong unit`,
      found: `Revenue was filed as ${f.revenue!.correction!.filed}. ${reason}`,
      did: `Corrected by us: filed as ${f.revenue!.correction!.filed}, read as ${f.revenue!.correction!.used}.${profitPart}`,
      why: `Read in ${best}, the figure fits the years around it. This is our reading, so check it against the original filing.`,
      sources: [f.id],
    })
  })

  // A second pass, once corrections are in, for jumps we can't explain.
  for (let i = 1; i < rows.length; i++) {
    const ratio = value(i)! / value(i - 1)!
    if (ratio < 50 && ratio > 1 / 50) continue
    problems.push({
      key: `jump-${rows[i]![0]}`,
      level: 'major',
      title: `Revenue changes sharply in ${fyLabel(rows[i]![0])}`,
      found: `It goes from ${money(value(i - 1)!)} to ${money(value(i)!)}.`,
      did: 'Left both figures as filed.',
      why: 'One may be in the wrong unit, but there isn’t enough around it to tell which.',
      sources: [rows[i - 1]![1].id, rows[i]![1].id],
    })
  }
}

function checkLoans(filings: Filing[], problems: Problem[]): Set<Filing> {
  const doubtful = new Set<Filing>()
  const open = filings.filter((f) => f.kind === 'loan-registered').toSorted(byDate)
  for (const repaid of filings.filter((f) => f.kind === 'loan-repaid').toSorted(byDate)) {
    const same = (f: Filing) => f.lender === repaid.lender && f.amount === repaid.amount
    const earlier = open.findIndex((f) => same(f) && !(f.filed && repaid.filed && repaid.filed < f.filed))
    const match = earlier >= 0 ? earlier : open.findIndex(same)
    const amount = repaid.amount === undefined ? 'a loan' : money(repaid.amount)
    if (match < 0) {
      problems.push({
        key: `repaid-${repaid.id}`,
        level: 'minor',
        title: 'A repayment has no matching loan',
        found: `${repaid.id} records ${amount} repaid to ${repaid.lender ?? 'an unnamed lender'}.`,
        did: 'Listed it as filed.',
        why: 'No loan with the same lender and amount is on file.',
        sources: [repaid.id],
      })
      continue
    }
    const loan = open.splice(match, 1)[0]!
    if (earlier >= 0) continue
    doubtful.add(repaid)
    problems.push({
      key: `loan-${repaid.id}`,
      level: 'major',
      title: 'A loan was repaid before it was registered',
      found: `The ${amount} loan from ${loan.lender ?? 'an unnamed lender'} is dated ${longDate(loan.filed!)}, but its repayment is dated ${longDate(repaid.filed!)}.`,
      did: 'Kept both dates as filed. We can’t confirm this loan is cleared.',
      why: 'Either date could be wrong, or there may have been two loans of the same size.',
      sources: [loan.id, repaid.id],
    })
  }
  return doubtful
}

function checkGaps(filings: Filing[], accounts: Map<number, Filing>, problems: Problem[]) {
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

function checkTiming(accounts: Map<number, Filing>, problems: Problem[]) {
  const delay = (fy: number, f: Filing) => (Date.parse(f.filed!) - Date.UTC(fy + 1, 2, 31)) / DAY
  const dated = [...accounts].filter(([, f]) => f.filed)
  for (const [fy, f] of dated) {
    if (delay(fy, f) >= 0) continue
    problems.push({
      key: `early-${fy}`, level: 'minor',
      title: `${fyLabel(fy)} accounts are dated before the year ended`,
      found: `${f.id} is dated ${longDate(f.filed!)}, but the year ended on 31 March ${fy + 1}.`,
      did: 'Kept the figures and the date as filed.',
      why: 'The date or the financial year is probably wrong, and we can’t tell which.',
      sources: [f.id],
    })
  }
  const usual = dated.filter(([, f]) => !f.revised)
  if (usual.length < 3) return
  const delays = usual.map(([fy, f]) => delay(fy, f)).sort((a, b) => a - b)
  const median = delays[Math.floor(delays.length / 2)]!
  const late = usual.filter(([fy, f]) => delay(fy, f) > median + 60)
  if (!late.length) return
  const usualMonth = monthYear(new Date(Date.UTC(2001, 2, 31) + median * DAY).toISOString().slice(0, 10)).split(' ')[0]
  problems.push({
    key: 'late-accounts', level: 'minor',
    title: `${list(late.map(([fy]) => fyLabel(fy)), 4)} accounts came later than usual`,
    found: `${late.slice(0, 4).map(([, f]) => `${f.id} was filed in ${monthYear(f.filed!)}`).join('. ')}. This company usually files in ${usualMonth}.`,
    did: 'Used the figures as normal.',
    why: 'Deadlines are sometimes extended, so we don’t call this a breach.',
    sources: ids(late.map(([, f]) => f)),
  })
}

function checkFields(filings: Filing[], problems: Problem[]) {
  const minor = (key: string, affected: Filing[], title: (n: number) => string, found: string, did: string, why: string) => {
    if (affected.length) {
      problems.push({ key, level: 'minor', title: title(affected.length), found, did, why, sources: [...new Set(ids(affected))] })
    }
  }
  const accounts = filings.filter((f) => f.kind === 'accounts')
  const units = [...new Set(accounts.map((f) => f.unit).filter((u) => u !== undefined))]
  if (units.length > 1) {
    problems.push({
      key: 'mixed-units', level: 'minor',
      title: `Accounts are filed in ${words(units.length)} different units`,
      found: `Figures are given in ${list(units)}.`,
      did: 'Converted everything to rupees before comparing.',
      why: 'Otherwise the years can’t be compared. “See filings” shows each figure as filed.',
      sources: [],
    })
  }
  const noUnit = accounts.filter((f) => !f.unit)
  minor('no-unit', noUnit, (n) => `${plural(n, 'set')} of accounts ${n === 1 ? 'has' : 'have'} no usable unit`,
    'The filing doesn’t say whether figures are in rupees, lakhs or crores.', 'Listed the filing but left its figures out of the charts.',
    'A guess could be wrong by 100 times or more.')
  const figures = accounts.filter((f) => f.unit && (f.rawRevenue === undefined || f.rawProfit === undefined))
  minor('partial', figures, (n) => `${plural(n, 'set')} of accounts ${n === 1 ? 'gives' : 'give'} only one figure`,
    'Either revenue or profit is missing or isn’t a readable number.', 'Used the one we could read and marked the other “Not given”.', 'We don’t estimate missing figures.')
  minor('negative-revenue', accounts.filter((f) => (f.rawRevenue ?? 0) < 0), (n) => `${plural(n, 'filing')} ${n === 1 ? 'gives' : 'give'} negative revenue`,
    'Revenue is below zero.', 'Left that revenue figure out.', 'Sales can’t normally be negative, so this is likely a mistake.')
  minor('no-year', filings.filter((f) => (f.kind === 'accounts' || f.kind === 'annual-return') && f.fy === null),
    (n) => `${plural(n, 'annual filing')} ${n === 1 ? 'has' : 'have'} no clear financial year`,
    'The financial year is missing or doesn’t make sense.', 'Kept the filing in the list but out of the charts.', 'We can’t tell which year it belongs to.')
  minor('bad-date', filings.filter((f) => !f.filed), (n) => `${plural(n, 'filing')} ${n === 1 ? 'has' : 'have'} no readable date`,
    'The filing date is missing or isn’t a real date.', 'Kept the filing, without placing it by date.', 'We don’t guess dates.')
  minor('date-style', filings.filter((f) => f.dateStyle === 'day-first' || f.dateStyle === 'month-first'),
    (n) => `${plural(n, 'date')} ${n === 1 ? 'is' : 'are'} written in a different style`,
    'Some dates use slashes or dots, such as 29/10/2019.', 'Read them with the day first, unless only month first was possible.', 'That is how dates are written in India.')

  const byId = new Map<string, Filing[]>()
  for (const f of filings) byId.set(f.id, [...(byId.get(f.id) ?? []), f])
  minor('shared-id', [...byId.values()].filter((g) => g.length > 1).map((g) => g[0]!),
    (n) => `${plural(n, 'ID')} ${n === 1 ? 'is' : 'are'} used for different filings`,
    'The same ID appears on filings with different contents.', 'Kept each as a separate filing.', 'The contents differ, so they aren’t copies.')
}

export function resolve(input: Filing[]): Resolved {
  const problems: Problem[] = []
  const filings = removeDuplicates(input, problems)
  const accounts = chooseAccounts(filings, problems)
  checkUnits(accounts, problems)
  checkGaps(filings, accounts, problems)
  const doubtfulRepayments = checkLoans(filings, problems)
  checkTiming(accounts, problems)
  checkFields(filings, problems)

  const order = ['unit', 'missing-accounts', 'loan', 'versions', 'jump', 'mixed-units', 'missing-returns', 'duplicate', 'late']
  const rank = (p: Problem) => {
    const i = order.findIndex((prefix) => p.key.startsWith(prefix))
    return (p.level === 'major' ? 0 : 100) + (i < 0 ? 50 : i)
  }
  problems.sort((a, b) => rank(a) - rank(b))
  return { filings, accounts, problems, doubtfulRepayments }
}
