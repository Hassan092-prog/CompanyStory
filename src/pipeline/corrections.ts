/**
 * The wording used wherever a corrected figure appears.
 *
 * Rule: a corrected figure is never shown without saying so and giving the filed value. Components
 * follow it by rendering <CorrectionNote>, and tests/page.test.tsx checks that they do.
 */
import { fyLabel, money } from './format'
import type { Correction, Money } from './types'

/** "₹8.91 crore", or "₹0.77 crore (₹77 lakh)" when the page shows the figure in another unit. */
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

/** For growth that compares with a corrected figure from an earlier year. */
export const basedOnNote = (from: number, c: Correction) =>
  `Growth uses our corrected ${fyLabel(from)} revenue: filed as ${c.filed}, read as ${c.used}.`
