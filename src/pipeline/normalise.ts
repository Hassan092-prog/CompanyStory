import { asFiled, cut, trim } from './format'
import { isRecord } from './parse'
import type { Filing, Kind, Money, Skipped } from './types'

/** Rupees in one of each unit. */
export const UNITS: Record<string, number> = { rupees: 1, thousands: 1e3, lakhs: 1e5, millions: 1e6, crores: 1e7 }
const UNIT_NAMES: Record<string, string> = {
  rupee: 'rupees', rupees: 'rupees', rs: 'rupees', inr: 'rupees', '₹': 'rupees',
  thousand: 'thousands', thousands: 'thousands',
  lakh: 'lakhs', lakhs: 'lakhs', lac: 'lakhs', lacs: 'lakhs',
  million: 'millions', millions: 'millions',
  crore: 'crores', crores: 'crores', cr: 'crores',
}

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

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

/** Larger than India's whole economy in rupees, so never a real company figure. */
const ABSURD = 1e15

export function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Math.abs(v) < ABSURD ? v : undefined
  if (typeof v !== 'string') return undefined
  const cleaned = v.replace(/[₹,\s]/g, '').replace(/^−/, '-')
  return /^-?\d+(\.\d+)?$/.test(cleaned) ? toNumber(Number(cleaned)) : undefined
}

function iso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  return real && y >= 1850 && y <= 2100 ? date.toISOString().slice(0, 10) : null
}

export function readDate(raw: string): { filed: string | null; dateStyle: Filing['dateStyle'] } {
  const standard = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(raw)
  if (standard) {
    const filed = iso(Number(standard[1]), Number(standard[2]), Number(standard[3]))
    return { filed, dateStyle: filed ? 'iso' : 'none' }
  }
  const slashed = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw)
  if (slashed) {
    const [a, b, y] = [Number(slashed[1]), Number(slashed[2]), Number(slashed[3])]
    // Indian dates put the day first. Only read month first when nothing else is possible.
    const dayFirst = iso(y, b, a)
    if (dayFirst) return { filed: dayFirst, dateStyle: 'day-first' }
    const monthFirst = iso(y, a, b)
    if (monthFirst) return { filed: monthFirst, dateStyle: 'month-first' }
  }
  return { filed: null, dateStyle: 'none' }
}

export function readFy(raw: string): number | null {
  const m = /^(?:FY\s*)?(\d{4})\s*[-–/]\s*(\d{4}|\d{2})$/i.exec(raw)
  if (!m) return null
  const start = Number(m[1])
  const end = Number(m[2])
  const follows = m[2]!.length === 4 ? end === start + 1 : end === (start + 1) % 100
  return follows && start >= 1850 && start <= 2100 ? start : null
}

const LABELS: Record<string, string> = {
  filed: 'Filed on', financial_year: 'Financial year', capital_inr: 'Capital (₹)', raised_inr: 'Raised (₹)', amount_inr: 'Amount (₹)',
}
const labelFor = (key: string) => LABELS[key] ?? (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, ' ')

function show(value: unknown): string {
  if (typeof value === 'number') return trim(value, 4)
  if (Array.isArray(value)) return value.map(show).join(', ')
  if (isRecord(value)) return JSON.stringify(value)
  return String(value)
}

/** Turns one raw record into a clean filing, or explains why it can't be used. */
export function normalise(raw: unknown, position: number): Filing | Skipped {
  if (!isRecord(raw)) return { position, id: '', reason: 'It isn’t a filing record.' }
  const id = text(raw.id)
  const form = text(raw.form)
  const skip = (reason: string): Skipped => ({ position, id: cut(id, 40), reason })
  if (!form) return skip('It doesn’t say what type of filing it is.')

  const kind = KINDS[form.toLowerCase()] ?? 'other'
  const unitText = text(raw.unit)
  const unit = UNIT_NAMES[unitText.toLowerCase()]
  const source = cut(id, 40) || `Filing ${position}`
  const rawRevenue = toNumber(raw.revenue)
  const rawProfit = toNumber(raw.profit)
  if (kind === 'accounts' && rawRevenue === undefined && rawProfit === undefined) {
    return skip('These accounts have no readable revenue or profit.')
  }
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
    revenue: rawRevenue !== undefined && rawRevenue < 0 ? undefined : toMoney(rawRevenue),
    profit: toMoney(rawProfit),
    revised: /revis|amend/i.test(text(raw.note)),
    shareholders: toNumber(raw.shareholders),
    directors: Array.isArray(raw.directors) ? raw.directors.map((d) => cut(text(d))).filter(Boolean) : [],
    person: cut(text(raw.name)) || undefined,
    lender: cut(text(raw.lender)) || undefined,
    amount: toNumber(raw.capital_inr) ?? toNumber(raw.raised_inr) ?? toNumber(raw.amount_inr),
    shares: toNumber(raw.shares),
    rows: Object.entries(raw)
      .filter(([key, value]) => (key !== 'id' || id.length > 40) && (key !== 'form' || form.length > 60) && value !== null && value !== '')
      .map(([key, value]) => ({ label: labelFor(key), value: show(value) })),
  }
}
