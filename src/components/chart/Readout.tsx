import { change, fyLabel, money } from '../../pipeline/format'
import type { Year } from '../../pipeline/types'
import { CorrectionNote } from '../Notes'

/** The selected year's figures in full, beside the charts on a laptop and above them on a phone. */
export function Readout({ year }: { year: Year }) {
  const { revenue, profit, growth } = year
  const isLoss = !!profit && profit.rupees < 0
  return (
    <div className="readout" aria-live="polite">
      <h3>{year.label}</h3>
      {!year.hasAccounts ? (
        <p className="readout-empty">No accounts on file, so we don’t know this year’s revenue or profit.</p>
      ) : (
        <>
          <dl>
            <div>
              <dt>Revenue</dt>
              <dd>{revenue ? money(revenue.rupees) : 'Not given'}</dd>
              {growth && (
                <dd className="readout-sub">
                  {change(growth.ratio)} {fyLabel(growth.from)}
                </dd>
              )}
            </div>
            <div>
              <dt>{isLoss ? 'Loss' : 'Profit'}</dt>
              <dd className={isLoss ? 'is-loss' : ''}>{profit ? money(Math.abs(profit.rupees)) : 'Not given'}</dd>
              {profit && revenue && revenue.rupees > 0 && (
                <dd className="readout-sub">
                  {(Math.abs(profit.rupees / revenue.rupees) * 100).toFixed(1)}% of revenue
                </dd>
              )}
            </div>
          </dl>
          <CorrectionNote revenue={revenue} profit={profit} growth={growth} />
          {year.revisedNote && <p className="quiet">{year.revisedNote}</p>}
        </>
      )}
    </div>
  )
}
