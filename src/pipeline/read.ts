/**
 * Readers for single values: numbers, dates, financial years and units.
 * Each returns null or undefined when a value can't be read, and never guesses.
 */
import type { Filing } from './types'

/**
 * Looks up a word that came from a file. A plain `table[word]` would also find names built into
 * every JavaScript object, such as "constructor", and return something that isn't in the table.
 */
export const lookup = <T>(table: Record<string, T>, word: string): T | undefined =>
  Object.hasOwn(table, word) ? table[word] : undefined

/**
 * Characters that can't be seen but change what is: control codes, zero-width spaces, and marks that
 * reverse the text after them, which can disguise a name. The two joiners that Indian scripts need
 * (U+200C and U+200D) are kept.
 */
const INVISIBLE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g

/** Text that is safe to show: no invisible characters, and single spaces. */
export const clean = (s: string) => s.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim()

/** Rupees in one of each unit. */
export const UNITS: Record<string, number> = { rupees: 1, thousands: 1e3, lakhs: 1e5, millions: 1e6, crores: 1e7 }

/** Spellings we accept, in lower case. */
const UNIT_NAMES: Record<string, string> = {
  rupee: 'rupees',
  rupees: 'rupees',
  rs: 'rupees',
  inr: 'rupees',
  '₹': 'rupees',
  thousand: 'thousands',
  thousands: 'thousands',
  lakh: 'lakhs',
  lakhs: 'lakhs',
  lac: 'lakhs',
  lacs: 'lakhs',
  million: 'millions',
  millions: 'millions',
  crore: 'crores',
  crores: 'crores',
  cr: 'crores',
}

/** The unit's standard name, such as "lakhs", or undefined if we don't recognise it. */
export const readUnit = (raw: string): string | undefined => lookup(UNIT_NAMES, raw.toLowerCase())

/** Dates outside these years are treated as mistakes. This also limits how many years can be drawn. */
const FIRST_YEAR = 1850
const LAST_YEAR = 2100

/** Clean text from a string or number. Anything else becomes ''. */
export const text = (v: unknown) => (typeof v === 'string' ? clean(v) : typeof v === 'number' ? String(v) : '')

/** Larger than India's whole economy in rupees, so never a real company figure. */
const ABSURD = 1e15

/** Reads 1840000, "18,40,000" or "₹ 12.5". Returns undefined for anything that isn't clearly a number. */
export function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Math.abs(v) < ABSURD ? v : undefined
  if (typeof v !== 'string') return undefined
  const cleaned = v.replace(/[₹,\s]/g, '').replace(/^−/, '-')
  return /^-?\d+(\.\d+)?$/.test(cleaned) ? toNumber(Number(cleaned)) : undefined
}

/** Rejects impossible dates such as 31 February, which JavaScript would silently move to March. */
function iso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  return real && y >= FIRST_YEAR && y <= LAST_YEAR ? date.toISOString().slice(0, 10) : null
}

/** Reads 2019-10-29, 29/10/2019, 29-10-2019 or 29.10.2019. */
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

/** "Revised" or "amended", but not "Not revised", "unrevised" or "no amendments". */
export const saysRevised = (note: string) =>
  /revis|amend/i.test(note) && !/\b(no|not|never|without|un|non)[\s-]*(\w+\s+){0,2}(revis|amend)/i.test(note)

/** Reads "2018-19", "2018-2019" or "FY 2018-19" as 2018. The second year must follow the first. */
export function readFy(raw: string): number | null {
  const m = /^(?:FY\s*)?(\d{4})\s*[-–/]\s*(\d{4}|\d{2})$/i.exec(raw)
  if (!m) return null
  const start = Number(m[1])
  const end = Number(m[2])
  const follows = m[2]!.length === 4 ? end === start + 1 : end === (start + 1) % 100
  return follows && start >= FIRST_YEAR && start <= LAST_YEAR ? start : null
}
