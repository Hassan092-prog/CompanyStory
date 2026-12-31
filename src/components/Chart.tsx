import { useEffect, useRef, useState } from 'react'
import { change, correctionNote, fyLabel, fyShort, money } from '../pipeline/format'
import type { Money, Year } from '../pipeline/types'
import { CorrectionNote } from './Notes'

const RECENT = 10

/** One unit for both charts, so a bar's label can be compared with any other. */
function pickUnit(values: number[]): { size: number; name: string } {
  const max = Math.max(0, ...values.map(Math.abs))
  if (max >= 1e7) return { size: 1e7, name: 'crore' }
  if (max >= 1e5) return { size: 1e5, name: 'lakh' }
  return { size: 1, name: '' }
}

function axisNumber(rupees: number, size: number): string {
  const n = Math.abs(rupees / size)
  const digits = size === 1 || n >= 1000 ? 0 : n >= 100 ? 1 : 2
  return `${rupees < 0 ? '−' : ''}${n.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

const profitWords = (p?: Money) => (!p ? 'profit not given' : p.rupees < 0 ? `loss ${money(-p.rupees)}` : `profit ${money(p.rupees)}`)

function describe(y: Year): string {
  if (!y.hasAccounts) return `${y.label}: no accounts on file`
  const note = correctionNote(y.revenue, y.profit)
  return `${y.label}: revenue ${y.revenue ? money(y.revenue.rupees) : 'not given'}, ${profitWords(y.profit)}.${note ? ` ${note}` : ''}`
}

function Readout({ year }: { year: Year }) {
  const { revenue, profit, growth } = year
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
              <dt>{profit && profit.rupees < 0 ? 'Loss' : 'Profit'}</dt>
              <dd className={profit && profit.rupees < 0 ? 'is-loss' : ''}>{profit ? money(Math.abs(profit.rupees)) : 'Not given'}</dd>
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

export function Chart({ years }: { years: Year[] }) {
  const first = years.findIndex((y) => y.hasAccounts)
  const last = years.findLastIndex((y) => y.hasAccounts)
  const all = first < 0 ? [] : years.slice(first, last + 1)
  const [showAll, setShowAll] = useState(false)
  const [selected, setSelected] = useState(years[last]?.fy)
  const scroller = useRef<HTMLDivElement>(null)
  const shown = showAll ? all : all.slice(-RECENT)

  useEffect(() => {
    const box = scroller.current
    if (box) box.scrollLeft = box.scrollWidth
  }, [showAll])

  if (!all.some((y) => y.revenue || y.profit)) {
    return <p className="empty">No revenue or profit on file, so there’s nothing to chart.</p>
  }

  const revenues = shown.map((y) => y.revenue?.rupees ?? 0)
  const profits = shown.map((y) => y.profit?.rupees ?? 0)
  const unit = pickUnit([...revenues, ...profits])
  const top = Math.max(...revenues, 1)
  const up = Math.max(...profits, 0)
  const down = Math.max(...profits.map((p) => -p), 0)
  const range = up + down || 1
  const current = shown.find((y) => y.fy === selected) ?? shown.at(-1)!
  const corrected = shown.filter((y) => y.revenue?.correction || y.profit?.correction)
  const unitText = unit.name ? `₹ ${unit.name}` : '₹'

  return (
    <div className="chart-layout">
      <Readout year={current} />
      <div className="chart-side">
        <div className="chart-scroll" ref={scroller}>
          <div className="chart" style={{ '--zero': down / range, '--columns': shown.length } as React.CSSProperties}>
            <p className="chart-title chart-title-revenue">Revenue <span>in {unitText}</span></p>
            <p className="chart-title chart-title-profit">Profit or loss <span>in {unitText}</span></p>
            <div className="columns" role="group" aria-label="Choose a year to see its figures">
              {shown.map((y) => {
                const r = y.revenue
                const p = y.profit
                const rShare = r ? r.rupees / top : 0
                const pShare = p ? Math.abs(p.rupees) / range : 0
                return (
                  <button
                    key={y.fy}
                    type="button"
                    className="column"
                    aria-pressed={y.fy === current.fy}
                    onClick={() => setSelected(y.fy)}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setSelected(y.fy)}
                  >
                    <span className="sr-only">{describe(y)}</span>
                    <span className="plot plot-revenue" aria-hidden="true">
                      {r && (
                        <>
                          <span className={`bar${r.correction ? ' bar-corrected' : ''}`} style={{ '--share': rShare } as React.CSSProperties}>
                            {r.correction && rShare > 0.45 && <span className="bar-word">Corrected</span>}
                          </span>
                          <span className="value" style={{ '--share': rShare } as React.CSSProperties}>{axisNumber(r.rupees, unit.size)}</span>
                        </>
                      )}
                      {!y.hasAccounts && <span className="gap"><span className="bar-word">No accounts</span></span>}
                    </span>
                    <span className="plot plot-profit" aria-hidden="true">
                      {p && (
                        <>
                          <span className={`bar ${p.rupees < 0 ? 'bar-loss' : ''}${p.correction ? ' bar-corrected' : ''}`} style={{ '--share': pShare } as React.CSSProperties}>
                            {p.correction && pShare > 0.5 && <span className="bar-word">Corrected</span>}
                          </span>
                          <span className={`value${p.rupees < 0 ? ' value-loss' : ''}`} style={{ '--share': pShare } as React.CSSProperties}>{axisNumber(p.rupees, unit.size)}</span>
                        </>
                      )}
                    </span>
                    <span className="tick" aria-hidden="true">
                      <span className="tick-long">{y.label}</span>
                      <span className="tick-short">{fyShort(y.fy)}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
        {corrected.map((y) => (
          <CorrectionNote key={y.fy} revenue={y.revenue} profit={y.profit} prefix={y.label} />
        ))}
        <div className="chart-actions">
          {all.length > RECENT && (
            <button type="button" className="button-quiet" onClick={() => setShowAll(!showAll)}>
              {showAll ? `Show the last ${RECENT} years` : `Show all ${all.length} years`}
            </button>
          )}
        </div>
        <FiguresTable years={shown} />
      </div>
    </div>
  )
}

function FiguresTable({ years }: { years: Year[] }) {
  return (
    <details className="figures">
      <summary>See the figures as a table</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Revenue and profit by year">
        <table>
          <thead>
            <tr><th scope="col">Year</th><th scope="col">Revenue</th><th scope="col">Profit</th><th scope="col">Filing</th></tr>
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
                  <td colSpan={3} className="table-note">No accounts on file</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
