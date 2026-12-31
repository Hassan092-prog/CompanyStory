/**
 * Step 3: settle what the filings say as a whole.
 *
 * Runs every check in `checks/`. Each one adds to a single list of problems, which is exactly what
 * the "What we found in the data" section shows. So the page can't claim something the code didn't do.
 */
import { removeDuplicates } from './checks/duplicates'
import { checkFields } from './checks/fields'
import { checkGaps } from './checks/gaps'
import { checkLoans } from './checks/loans'
import { checkTiming } from './checks/timing'
import { correctUnits } from './checks/units'
import { chooseAccounts } from './checks/versions'
import type { Filing, Problem } from './types'

export interface Resolved {
  /** Every filing kept, with copies removed */
  filings: Filing[]
  /** The one set of accounts used for each financial year, oldest first */
  accounts: Map<number, Filing>
  problems: Problem[]
  /** Repayments dated before the loan they match */
  doubtfulRepayments: Set<Filing>
}

/** Most important first, matched on the start of a problem's key. Unlisted ones follow, in order found. */
const DISPLAY_ORDER = [
  'unit',
  'missing-accounts',
  'loan',
  'versions',
  'jump',
  'mixed-units',
  'missing-returns',
  'duplicate',
  'late',
]

function rank(problem: Problem): number {
  const position = DISPLAY_ORDER.findIndex((prefix) => problem.key.startsWith(prefix))
  const levelOffset = problem.level === 'major' ? 0 : 100
  return levelOffset + (position < 0 ? 50 : position)
}

export function resolve(input: Filing[]): Resolved {
  const problems: Problem[] = []

  // The first three must stay in this order: remove copies, pick one version per year, then
  // compare years to find wrong units. The remaining checks don't affect each other.
  const filings = removeDuplicates(input, problems)
  const accounts = chooseAccounts(filings, problems)
  correctUnits(accounts, problems)

  checkGaps(filings, accounts, problems)
  const doubtfulRepayments = checkLoans(filings, problems)
  checkTiming(accounts, problems)
  checkFields(filings, problems)

  problems.sort((a, b) => rank(a) - rank(b))
  return { filings, accounts, problems, doubtfulRepayments }
}
