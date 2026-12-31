/** Turns values into the words and numbers shown on the page. Nothing here makes decisions. */

/** Creating a formatter is slow, so keep one for each number of decimals. */
const formatters = new Map<number, Intl.NumberFormat>()

/** Indian digit grouping (1,00,000), without trailing zeros. */
export function trim(n: number, digits = 2): string {
  let formatter = formatters.get(digits)
  if (!formatter)
    formatters.set(digits, (formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits })))
  return formatter.format(n)
}

const LAKH = 1e5
const CRORE = 1e7

/** ₹18.4 lakh, ₹11.25 crore: the unit an Indian reader would say out loud. */
export function money(rupees: number): string {
  const abs = Math.abs(rupees)
  const sign = rupees < 0 ? '−' : ''
  // Compare after rounding, so ₹99.999 lakh becomes ₹1 crore and not ₹100 lakh.
  const at = (unit: number) => Math.round((abs / unit) * 100) / 100
  if (at(CRORE * LAKH) >= 1) return `${sign}₹${trim(at(CRORE * LAKH))} lakh crore`
  if (at(LAKH) >= 100) return `${sign}₹${trim(abs / CRORE)} crore`
  if (Math.round(abs) >= LAKH) return `${sign}₹${trim(abs / LAKH)} lakh`
  return `${sign}₹${trim(abs, 0)}`
}

const UNIT_WORD: Record<string, string> = {
  rupees: '',
  thousands: ' thousand',
  lakhs: ' lakh',
  millions: ' million',
  crores: ' crore',
}

/** The number in the unit it was filed in. */
export function asFiled(value: number, unit: string): string {
  const sign = value < 0 ? '−' : ''
  return `${sign}₹${trim(Math.abs(value), 4)}${UNIT_WORD[unit] ?? ''}`
}

/** 2018 becomes "2018-19". Financial years are stored as the year they start. */
export const fyLabel = (start: number) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`
/** 2018 becomes "18-19", for narrow screens. */
export const fyShort = (start: number) => fyLabel(start).slice(2)

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

/** "2019-10-29" becomes "29 October 2019". */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m! - 1]} ${y}`
}

/** "2019-10-29" becomes "October 2019". */
export function monthYear(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS[m! - 1]} ${y}`
}

/** "A, B and C", or "A, B and 4 more" when there are more than `max`. */
export function list(items: string[], max = Infinity): string {
  const shown = items.length > max ? [...items.slice(0, max), `${items.length - max} more`] : items
  if (shown.length < 2) return shown[0] ?? ''
  return `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

/** Small numbers as words, larger ones as digits. */
export const words = (n: number) => WORDS[n] ?? trim(n, 0)
/** "1 filing", "3 filings" */
export const plural = (n: number, one: string, many = `${one}s`) => `${trim(n, 0)} ${n === 1 ? one : many}`

/**
 * Describes a ratio so that the sentence can continue with a year:
 * "up 55% on", "2.2 times", "about double", "down 8% on".
 */
export function change(ratio: number): string {
  if (ratio >= 1.95 && ratio < 2.05) return 'about double'
  if (ratio >= 2) return `${trim(ratio, ratio < 10 ? 1 : 0)} times`
  const pct = Math.round((ratio - 1) * 100)
  if (pct === 0) return 'about the same as'
  return pct > 0 ? `up ${pct}% on` : `down ${-pct}% on`
}

/** Names longer than this are shortened in sentences. */
export const NAME_LENGTH = 60

/** Shortens long names for sentences. The evidence view keeps the full text. */
export function cut(s: string, max = NAME_LENGTH): string {
  if (s.length <= max) return s
  // An emoji takes two places, so drop a half left at the end. It would show as a broken character.
  const start = s.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '')
  return `${start.trimEnd()}…`
}
