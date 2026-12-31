/**
 * Step 2: turn each raw record into a `Filing` with one format for dates, years, units and numbers.
 * Records that can't be used are returned as `Skipped`, with a reason the reader will see.
 */
import { asFiled, cut, NAME_LENGTH, trim } from './format'
import { isRecord } from './parse'
import { clean, lookup, readDate, readFy, readUnit, saysRevised, text, toNumber, UNITS } from './read'
import type { Filing, Kind, Money, Skipped } from './types'

/** IDs longer than this are shortened on the page. */
const ID_LENGTH = 40

/** Forms the story knows about. Any other form is kept and listed under its own name. */
const KINDS: Record<string, Kind> = {
  incorporation: 'incorporation',
  accounts: 'accounts',
  'annual return': 'annual-return',
  'share allotment': 'share-allotment',
  'loan registered': 'loan-registered',
  'loan repaid': 'loan-repaid',
  'director left': 'director-left',
  'director joined': 'director-joined',
}

/** Labels for fields whose names need rewording. */
const LABELS: Record<string, string> = {
  filed: 'Filed on',
  financial_year: 'Financial year',
  capital_inr: 'Capital (₹)',
  raised_inr: 'Raised (₹)',
  amount_inr: 'Amount (₹)',
}
/** "raised_inr" becomes "Raised (₹)", and an unknown "some_field" becomes "Some field". */
const labelFor = (key: string) =>
  lookup(LABELS, key) ?? clean((key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, ' '))

/** A raw value as text for the evidence view. */
function show(value: unknown): string {
  if (typeof value === 'number') return trim(value, 4)
  try {
    if (Array.isArray(value)) return value.map(show).join(', ')
    return clean(isRecord(value) ? JSON.stringify(value) : String(value))
  } catch {
    // Thousands of lists inside lists exceed what JavaScript can follow. The rest of the filing is still usable.
    return 'Too deeply nested to show'
  }
}

/** Turns one raw record into a clean filing, or explains why it can't be used. */
export function normalise(raw: unknown, position: number): Filing | Skipped {
  if (!isRecord(raw)) return { position, id: '', reason: 'It isn’t a filing record.' }
  const id = text(raw.id)
  const form = text(raw.form)
  const skip = (reason: string): Skipped => ({ position, id: cut(id, ID_LENGTH), reason })
  if (!form) return skip('It doesn’t say what type of filing it is.')

  const kind = lookup(KINDS, form.toLowerCase()) ?? 'other'
  const unit = readUnit(text(raw.unit))
  const source = cut(id, ID_LENGTH) || `Filing ${position}`
  const rawRevenue = toNumber(raw.revenue)
  const rawProfit = toNumber(raw.profit)
  if (kind === 'accounts' && rawRevenue === undefined && rawProfit === undefined) {
    return skip('These accounts have no readable revenue or profit.')
  }
  // Without a unit the size is unknown, so there is no figure to show.
  const toMoney = (value: number | undefined): Money | undefined =>
    value === undefined || !unit
      ? undefined
      : { rupees: Math.round(value * UNITS[unit]!), source, filed: asFiled(value, unit) }

  const filedRaw = text(raw.filed)
  return {
    id: source,
    hasId: id !== '',
    form: cut(form),
    kind,
    filedRaw,
    ...readDate(filedRaw),
    fy: readFy(text(raw.financial_year)),
    unit,
    rawRevenue,
    rawProfit,
    // Negative revenue is reported as a problem and left out, not charted.
    revenue: rawRevenue !== undefined && rawRevenue < 0 ? undefined : toMoney(rawRevenue),
    profit: toMoney(rawProfit),
    revised: saysRevised(text(raw.note)),
    shareholders: toNumber(raw.shareholders),
    directors: Array.isArray(raw.directors) ? raw.directors.map((d) => cut(text(d))).filter(Boolean) : [],
    person: cut(text(raw.name)) || undefined,
    lender: cut(text(raw.lender)) || undefined,
    amount: toNumber(raw.capital_inr) ?? toNumber(raw.raised_inr) ?? toNumber(raw.amount_inr),
    shares: toNumber(raw.shares),
    // An ID or form shown elsewhere is only repeated here when it had to be shortened.
    rows: Object.entries(raw)
      .filter(
        ([key, value]) =>
          (key !== 'id' || id.length > ID_LENGTH) &&
          (key !== 'form' || form.length > NAME_LENGTH) &&
          value !== null &&
          value !== '',
      )
      .map(([key, value]) => ({ label: labelFor(key), value: show(value) })),
  }
}
