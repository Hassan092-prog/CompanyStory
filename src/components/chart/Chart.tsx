import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Year } from '../../pipeline/types'
import { CorrectionNote } from '../Notes'
import { FiguresTable } from './FiguresTable'
import { Readout } from './Readout'
import { makeScale } from './scale'
import { YearColumn } from './YearColumn'

/** Years shown before "Show all" is pressed. */
const RECENT = 10

/**
 * Revenue and profit as two charts that share the same years. They are separate because profit
 * would be too small to read on revenue's scale.
 */
export function Chart({ years }: { years: Year[] }) {
  // Only the span with accounts is charted. The timeline covers any years outside it.
  const first = years.findIndex((y) => y.hasAccounts)
  const last = years.findLastIndex((y) => y.hasAccounts)
  const charted = first < 0 ? [] : years.slice(first, last + 1)

  const [showAll, setShowAll] = useState(false)
  const [selected, setSelected] = useState(years[last]?.fy)
  const scroller = useRef<HTMLDivElement>(null)

  // When there are too many years to fit, start at the most recent end.
  useEffect(() => {
    const box = scroller.current
    if (box) box.scrollLeft = box.scrollWidth
  }, [showAll])

  if (!charted.some((y) => y.revenue || y.profit)) {
    return <p className="empty">No revenue or profit on file, so there’s nothing to chart.</p>
  }

  const shown = showAll ? charted : charted.slice(-RECENT)
  // The selected year can drop out of view when "Show the last 10 years" is pressed.
  const current = shown.find((y) => y.fy === selected) ?? shown.at(-1)!
  const corrected = shown.filter((y) => y.revenue?.correction || y.profit?.correction)
  const scale = makeScale(shown)
  const unitText = scale.unit.name ? `₹ ${scale.unit.name}` : '₹'

  return (
    <div className="chart-layout">
      <Readout year={current} />
      <div className="chart-side">
        <div className="chart-scroll" ref={scroller}>
          <div className="chart" style={{ '--zero': scale.zeroLine, '--columns': shown.length } as CSSProperties}>
            <p className="chart-title chart-title-revenue">
              Revenue <span>in {unitText}</span>
            </p>
            <p className="chart-title chart-title-profit">
              Profit or loss <span>in {unitText}</span>
            </p>
            <div className="columns" role="group" aria-label="Choose a year to see its figures">
              {shown.map((year) => (
                <YearColumn
                  key={year.fy}
                  year={year}
                  scale={scale}
                  selected={year.fy === current.fy}
                  onSelect={() => setSelected(year.fy)}
                />
              ))}
            </div>
          </div>
        </div>
        {corrected.map((y) => (
          <CorrectionNote key={y.fy} revenue={y.revenue} profit={y.profit} prefix={y.label} />
        ))}
        <div className="chart-actions">
          {charted.length > RECENT && (
            <button type="button" className="button-quiet" onClick={() => setShowAll(!showAll)}>
              {showAll ? `Show the last ${RECENT} years` : `Show all ${charted.length} years`}
            </button>
          )}
        </div>
        <FiguresTable years={shown} />
      </div>
    </div>
  )
}
