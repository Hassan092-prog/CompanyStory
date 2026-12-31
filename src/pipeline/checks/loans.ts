import { longDate, money } from '../format'
import type { Filing, Problem } from '../types'
import { byDate } from './shared'

/**
 * Matches each repayment to a loan with the same lender and amount, and returns the repayments
 * dated before their loan. Those can't be trusted, so the story never calls such a loan repaid.
 */
export function checkLoans(filings: Filing[], problems: Problem[]): Set<Filing> {
  const doubtful = new Set<Filing>()
  // Loans still waiting for a repayment. Each one can be matched only once.
  const open = filings.filter((f) => f.kind === 'loan-registered').toSorted(byDate)
  for (const repaid of filings.filter((f) => f.kind === 'loan-repaid').toSorted(byDate)) {
    const same = (f: Filing) => f.lender === repaid.lender && f.amount === repaid.amount
    // Prefer a loan whose date makes sense, and only then accept one dated after the repayment.
    const earlier = open.findIndex((f) => same(f) && !(f.filed && repaid.filed && repaid.filed < f.filed))
    const match = earlier >= 0 ? earlier : open.findIndex(same)
    const amount = repaid.amount === undefined ? 'a loan' : money(repaid.amount)
    if (match < 0) {
      problems.push({
        key: `repaid-${repaid.id}`,
        level: 'minor',
        title: 'A repayment has no matching loan',
        found: `${repaid.id} records ${amount} repaid to ${repaid.lender ?? 'an unnamed lender'}.`,
        did: 'Listed it as filed.',
        why: 'No loan with the same lender and amount is on file.',
        sources: [repaid.id],
      })
      continue
    }
    const loan = open.splice(match, 1)[0]!
    if (earlier >= 0) continue
    doubtful.add(repaid)
    problems.push({
      key: `loan-${repaid.id}`,
      level: 'major',
      title: 'A loan was repaid before it was registered',
      found: `The ${amount} loan from ${loan.lender ?? 'an unnamed lender'} is dated ${longDate(loan.filed!)}, but its repayment is dated ${longDate(repaid.filed!)}.`,
      did: 'Kept both dates as filed. We can’t confirm this loan is cleared.',
      why: 'Either date could be wrong, or there may have been two loans of the same size.',
      sources: [loan.id, repaid.id],
    })
  }
  return doubtful
}
