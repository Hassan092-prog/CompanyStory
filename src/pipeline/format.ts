import type { Correction, Money } from './types'

// Creating a formatter is slow, so keep one for each number of decimals.
const formatters = new Map<number, Intl.NumberFormat>()
export function trim(n: number, digits = 2): string {
  let formatter = formatters.get(digits)
  if (!formatter) formatters.set(digits, (formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits })))
  return formatter.format(n)
}

const LAKH = 1e5
const CRORE = 1e7

/** ₹18.4 lakh, ₹11.25 crore: the unit an Indian reader would say out loud. */
export function money(rupees: number): string {
  const abs = Math.abs(rupees)
  const sign = rupees < 0 ? '−' : ''
  const at = (unit: number) => Math.round((abs / unit) * 100) / 100
  if (at(CRORE * LAKH) >= 1) return `${sign}₹${trim(at(CRORE * LAKH))} lakh crore`
  if (at(LAKH) >= 100) return `${sign}₹${trim(abs / CRORE)} crore`
  if (Math.round(abs) >= LAKH) return `${sign}₹${trim(abs / LAKH)} lakh`
  return `${sign}₹${trim(abs, 0)}`
}

const UNIT_WORD: Record<string, string> = { rupees: '', thousands: ' thousand', lakhs: ' lakh', millions: ' million', crores: ' crore' }

/** The number in the unit it was filed in. */
export function asFiled(value: number, unit: string): string {
  const sign = value < 0 ? '−' : ''
  return `${sign}₹${trim(Math.abs(value), 4)}${UNIT_WORD[unit] ?? ''}`
}

export const fyLabel = (start: number) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`
export const fyShort = (start: number) => fyLabel(start).slice(2)

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m! - 1]} ${y}`
}
export function monthYear(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS[m! - 1]} ${y}`
}

export function list(items: string[], max = Infinity): string {
  const shown = items.length > max ? [...items.slice(0, max), `${items.length - max} more`] : items
  if (shown.length < 2) return shown[0] ?? ''
  return `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
export const words = (n: number) => WORDS[n] ?? trim(n, 0)
export const plural = (n: number, one: string, many = `${one}s`) => `${trim(n, 0)} ${n === 1 ? one : many}`

/** "up 55%", "2.2 times", "down 8%" */
export function change(ratio: number): string {
  if (ratio >= 1.95 && ratio < 2.05) return 'about double'
  if (ratio >= 2) return `${trim(ratio, ratio < 10 ? 1 : 0)} times`
  const pct = Math.round((ratio - 1) * 100)
  if (pct === 0) return 'about the same as'
  return pct > 0 ? `up ${pct}% on` : `down ${-pct}% on`
}

const usedValue = (m: Money) => {
  const natural = money(m.rupees)
  return natural === m.correction!.used ? natural : `${m.correction!.used} (${natural})`
}

/** The sentence that must appear next to any corrected figure. */
export function correctionNote(revenue?: Money, profit?: Money): string | null {
  const r = revenue?.correction
  const p = profit?.correction
  if (!r && !p) return null
  if (r && !p) return `Corrected by us: filed as ${r.filed}, read as ${usedValue(revenue!)}.`
  if (p && !r) return `Corrected by us: profit filed as ${p.filed}, read as ${usedValue(profit!)}.`
  return `Corrected by us: revenue filed as ${r!.filed}, read as ${usedValue(revenue!)}; profit filed as ${p!.filed}, read as ${usedValue(profit!)}.`
}

export const basedOnNote = (from: number, c: Correction) =>
  `Growth uses our corrected ${fyLabel(from)} revenue: filed as ${c.filed}, read as ${c.used}.`

/** Shortens long names for sentences. The evidence view keeps the full text. */
export const cut = (s: string, max = 60) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)
