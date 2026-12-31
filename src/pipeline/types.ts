/** A figure that we changed always carries what was filed and why we changed it. */
export interface Correction {
  /** As filed, e.g. "₹8.91 lakh" */
  filed: string
  /** As we read it, e.g. "₹8.91 crore" */
  used: string
  reason: string
}

export interface Money {
  rupees: number
  /** ID of the filing this figure came from */
  source: string
  /** The figure in the unit it was filed in, before any correction */
  filed: string
  correction?: Correction
}

export type Kind =
  | 'incorporation'
  | 'accounts'
  | 'annual-return'
  | 'share-allotment'
  | 'loan-registered'
  | 'loan-repaid'
  | 'director-left'
  | 'director-joined'
  | 'other'

/** One filing after cleaning. `rows` keeps the values exactly as filed, for the evidence view. */
export interface Filing {
  id: string
  /** False when the filing had no ID and `id` is only its position in the file */
  hasId: boolean
  form: string
  kind: Kind
  /** ISO date, or null when missing or unreadable */
  filed: string | null
  filedRaw: string
  dateStyle: 'iso' | 'day-first' | 'month-first' | 'none'
  /** First calendar year of the financial year stated in the filing: 2018 for 2018-19 */
  fy: number | null
  unit?: string
  revenue?: Money
  profit?: Money
  rawRevenue?: number
  rawProfit?: number
  revised: boolean
  shareholders?: number
  directors: string[]
  person?: string
  lender?: string
  amount?: number
  shares?: number
  rows: { label: string; value: string }[]
  /** Set when the filing is kept on file but not used in the story, e.g. "Replaced by S1171" */
  unused?: string
}

export interface Problem {
  key: string
  /** Major problems change the story, minor ones are good to know */
  level: 'major' | 'minor'
  title: string
  found: string
  did: string
  why: string
  sources: string[]
}

export interface Skipped {
  position: number
  id: string
  reason: string
}

export interface Growth {
  ratio: number
  from: number
  /** Present when the comparison relies on a corrected figure from the earlier year */
  basedOn?: Correction
}

export interface Year {
  fy: number
  label: string
  title: string
  sentences: string[]
  revenue?: Money
  profit?: Money
  growth?: Growth
  revisedNote?: string
  hasAccounts: boolean
  /** True for a year between the first and last accounts that has none of its own */
  missing: boolean
  filings: Filing[]
}

export interface Story {
  company: string
  shortName: string
  headline: string
  summary: string[]
  keyNumbers: { label: string; value: string; note: string; money?: Money }[]
  headlineMoney: Money[]
  years: Year[]
  undated: Filing[]
  problems: Problem[]
  skipped: Skipped[]
  total: number
  limits: string[]
}

export interface LoadError {
  title: string
  message: string
  showFormat?: boolean
}

export type LoadResult = { ok: true; story: Story } | { ok: false; error: LoadError }
