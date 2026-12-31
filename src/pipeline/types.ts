/** The shapes passed between the steps. Read `Filing` and `Story` first: they are the input and output of most of the code. */

/** A figure that we changed always carries what was filed and why we changed it. */
export interface Correction {
  /** As filed, e.g. "₹8.91 lakh" */
  filed: string
  /** As we read it, e.g. "₹8.91 crore" */
  used: string
  reason: string
}

/** An amount in rupees that remembers where it came from. */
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
  /** Numbers exactly as filed, before applying the unit */
  rawRevenue?: number
  rawProfit?: number
  revised: boolean
  shareholders?: number
  directors: string[]
  person?: string
  lender?: string
  /** Rupees of capital, money raised or loan, depending on the form */
  amount?: number
  shares?: number
  rows: { label: string; value: string }[]
  /** Set when the filing is kept on file but not used in the story, e.g. "Replaced by S1171" */
  unused?: string
}

/** Something wrong or missing in the data, written up for the reader */
export interface Problem {
  /** Unique. Its start decides the display order in resolve.ts. */
  key: string
  /** Major problems change the story, minor ones are good to know */
  level: 'major' | 'minor'
  title: string
  found: string
  did: string
  why: string
  sources: string[]
}

/** A record we couldn't use */
export interface Skipped {
  /** Place in the file, counting from 1 */
  position: number
  id: string
  reason: string
}

/** Change in revenue since the last year that had any */
export interface Growth {
  /** This year divided by that year */
  ratio: number
  /** The year compared with, which may be more than one year earlier */
  from: number
  /** Present when the comparison relies on a corrected figure from the earlier year */
  basedOn?: Correction
}

/** One financial year in the timeline and charts */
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

/** Everything the page shows */
export interface Story {
  company: string
  shortName: string
  headline: string
  summary: string[]
  keyNumbers: { label: string; value: string; note: string; money?: Money }[]
  /** The figures used in the headline */
  headlineMoney: Money[]
  years: Year[]
  /** Filings with no usable date or financial year */
  undated: Filing[]
  problems: Problem[]
  skipped: Skipped[]
  /** Records in the file, including skipped ones */
  total: number
  limits: string[]
}

export interface LoadError {
  title: string
  message: string
  showFormat?: boolean
}

export type LoadResult = { ok: true; story: Story } | { ok: false; error: LoadError }
