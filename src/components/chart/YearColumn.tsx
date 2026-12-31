import type { CSSProperties } from 'react'
import { correctionNote } from '../../pipeline/corrections'
import { fyShort, money } from '../../pipeline/format'
import type { Money, Year } from '../../pipeline/types'
import { axisNumber, type AxisUnit, type Scale } from './scale'

/** Bars shorter than this can't fit the word "Corrected". The note under the chart still says it. */
const ROOM_FOR_WORD = { revenue: 0.45, profit: 0.5 }

/** What a screen reader hears for a year, in place of the bars. */
function describe(year: Year): string {
  const { label, revenue, profit } = year
  if (!year.hasAccounts) return `${label}: no accounts on file`
  const revenueText = revenue ? money(revenue.rupees) : 'not given'
  const profitText = !profit
    ? 'profit not given'
    : profit.rupees < 0
      ? `loss ${money(-profit.rupees)}`
      : `profit ${money(profit.rupees)}`
  const note = correctionNote(revenue, profit)
  return `${label}: revenue ${revenueText}, ${profitText}.${note ? ` ${note}` : ''}`
}

interface BarProps {
  figure: Money
  share: number
  roomForWord: number
  unit: AxisUnit
}

/** One bar and its number. CSS turns `--share` into a height (see "Chart" in site.css). */
function Bar({ figure, share, roomForWord, unit }: BarProps) {
  const isLoss = figure.rupees < 0
  const style = { '--share': share } as CSSProperties
  const barClass = ['bar', isLoss && 'bar-loss', figure.correction && 'bar-corrected'].filter(Boolean).join(' ')
  return (
    <>
      <span className={barClass} style={style}>
        {figure.correction && share > roomForWord && <span className="bar-word">Corrected</span>}
      </span>
      <span className={isLoss ? 'value value-loss' : 'value'} style={style}>
        {axisNumber(figure.rupees, unit)}
      </span>
    </>
  )
}

interface Props {
  year: Year
  scale: Scale
  selected: boolean
  onSelect: () => void
}

/** One year across both charts. The whole column is a button, which gives a large area to tap. */
export function YearColumn({ year, scale, selected, onSelect }: Props) {
  const { revenue, profit } = year
  return (
    <button
      type="button"
      className="column"
      aria-pressed={selected}
      onClick={onSelect}
      // Hovering selects too, but only with a mouse: on touch screens it would fire while scrolling.
      onPointerEnter={(e) => e.pointerType === 'mouse' && onSelect()}
    >
      <span className="sr-only">{describe(year)}</span>
      <span className="plot plot-revenue" aria-hidden="true">
        {revenue && (
          <Bar
            figure={revenue}
            share={scale.revenueShare(revenue.rupees)}
            roomForWord={ROOM_FOR_WORD.revenue}
            unit={scale.unit}
          />
        )}
        {!year.hasAccounts && (
          <span className="gap">
            <span className="bar-word">No accounts</span>
          </span>
        )}
      </span>
      <span className="plot plot-profit" aria-hidden="true">
        {profit && (
          <Bar
            figure={profit}
            share={scale.profitShare(profit.rupees)}
            roomForWord={ROOM_FOR_WORD.profit}
            unit={scale.unit}
          />
        )}
      </span>
      <span className="tick" aria-hidden="true">
        <span className="tick-long">{year.label}</span>
        <span className="tick-short">{fyShort(year.fy)}</span>
      </span>
    </button>
  )
}
