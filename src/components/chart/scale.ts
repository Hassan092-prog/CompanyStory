/** The arithmetic behind the charts, kept apart from the drawing. */
import type { Year } from '../../pipeline/types'

export interface AxisUnit {
  /** Rupees in one unit */
  size: number
  name: string
}

export interface Scale {
  unit: AxisUnit
  /** Height of a revenue bar as a share of the tallest, from 0 to 1 */
  revenueShare: (rupees: number) => number
  /** Length of a profit or loss bar as a share of the whole profit range, from 0 to 1 */
  profitShare: (rupees: number) => number
  /** How far up the profit chart the zero line sits, from 0 to 1. It rises to make room for losses. */
  zeroLine: number
}

/** One unit for both charts, so a bar's label can be compared with any other. */
function pickUnit(values: number[]): AxisUnit {
  const max = Math.max(0, ...values.map(Math.abs))
  if (max >= 1e7) return { size: 1e7, name: 'crore' }
  if (max >= 1e5) return { size: 1e5, name: 'lakh' }
  return { size: 1, name: '' }
}

export function makeScale(years: Year[]): Scale {
  const revenues = years.map((y) => y.revenue?.rupees ?? 0)
  const profits = years.map((y) => y.profit?.rupees ?? 0)
  const topRevenue = Math.max(...revenues, 1)
  const biggestProfit = Math.max(...profits, 0)
  const biggestLoss = Math.max(...profits.map((p) => -p), 0)
  const profitRange = biggestProfit + biggestLoss || 1
  return {
    unit: pickUnit([...revenues, ...profits]),
    revenueShare: (rupees) => rupees / topRevenue,
    profitShare: (rupees) => Math.abs(rupees) / profitRange,
    zeroLine: biggestLoss / profitRange,
  }
}

/** A bar's label, with fewer decimals for bigger numbers so it fits a narrow column. */
export function axisNumber(rupees: number, unit: AxisUnit): string {
  const n = Math.abs(rupees / unit.size)
  const digits = unit.size === 1 || n >= 1000 ? 0 : n >= 100 ? 1 : 2
  const text = n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return rupees < 0 ? `−${text}` : text
}
