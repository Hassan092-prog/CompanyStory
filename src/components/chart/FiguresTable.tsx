import { money } from '../../pipeline/format'
import type { Year } from '../../pipeline/types'
import { CorrectionNote } from '../Notes'

/** The same figures as the charts, for anyone who prefers a table or wants to copy them. */
export function FiguresTable({ years }: { years: Year[] }) {
  return (
    <details className="figures">
      <summary>See the figures as a table</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Revenue and profit by year">
        <table>
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Revenue</th>
              <th scope="col">Profit</th>
              <th scope="col">Filing</th>
            </tr>
          </thead>
          <tbody>
            {years.map((y) => (
              <tr key={y.fy}>
                <th scope="row">{y.label}</th>
                {y.hasAccounts ? (
                  <>
                    <td>{y.revenue ? money(y.revenue.rupees) : 'Not given'}</td>
                    <td>{y.profit ? money(y.profit.rupees) : 'Not given'}</td>
                    <td className="table-note">
                      {y.revenue?.source ?? y.profit?.source}
                      <CorrectionNote revenue={y.revenue} profit={y.profit} />
                    </td>
                  </>
                ) : (
                  <td colSpan={3} className="table-note">
                    No accounts on file
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
