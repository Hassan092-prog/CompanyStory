import { useId, useState } from 'react'
import { longDate, plural } from '../pipeline/format'
import type { Filing, Year } from '../pipeline/types'
import { CorrectionNote, LongText, Years } from './Notes'

/** Years shown before "Show earlier years" is pressed. */
const RECENT = 10
/** Filings listed for a year before "Show all" is pressed. */
const FILINGS_SHOWN = 20
/** Fields shown for one filing. Real ones have about ten, and thousands would freeze the page. */
const FIELDS_SHOWN = 40

/** The evidence: each filing with its values as filed. */
function FilingList({ filings }: { filings: Filing[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? filings : filings.slice(0, FILINGS_SHOWN)
  return (
    <>
      <ul className="filings">
        {shown.map((f, i) => (
          <li key={`${f.id}-${i}`}>
            <p className="filing-name">
              <strong>{f.form}</strong> <span>{f.id}</span>
            </p>
            <dl>
              {f.rows.slice(0, FIELDS_SHOWN).map((row, j) => (
                <div key={j}>
                  <dt>{row.label}</dt>
                  <dd>
                    <LongText>
                      {row.label === 'Filed on' && f.dateStyle === 'iso' ? longDate(f.filed!) : row.value}
                    </LongText>
                  </dd>
                </div>
              ))}
            </dl>
            {f.rows.length > FIELDS_SHOWN && (
              <p className="quiet">And {plural(f.rows.length - FIELDS_SHOWN, 'more field')}.</p>
            )}
            {f.unused && <p className="quiet">{f.unused}, so not used in the story.</p>}
            <CorrectionNote revenue={f.revenue} profit={f.profit} />
          </li>
        ))}
      </ul>
      {filings.length > shown.length && (
        <button type="button" className="button-quiet" onClick={() => setAll(true)}>
          Show all {filings.length} filings
        </button>
      )}
    </>
  )
}

/** One year: its story, and a button that opens the filings behind it. */
function YearRow({ year }: { year: Year }) {
  const [open, setOpen] = useState(false)
  const panel = useId()
  return (
    <li className={`year${year.missing ? ' year-missing' : ''}`}>
      <p className="year-label">{year.label}</p>
      <div className="year-story">
        <h3>{year.title}</h3>
        <p>
          <Years>{year.sentences.join(' ')}</Years>
        </p>
        <CorrectionNote revenue={year.revenue} profit={year.profit} growth={year.growth} />
        {year.revisedNote && <p className="quiet">{year.revisedNote}</p>}
      </div>
      {year.filings.length > 0 && (
        <div className="year-evidence">
          <button
            type="button"
            className="button-quiet"
            aria-expanded={open}
            aria-controls={panel}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Hide filings' : `See ${plural(year.filings.length, 'filing')}`}{' '}
            <span className="sr-only">for {year.label}</span>
          </button>
          {/* Always rendered, only hidden, so that printing can include it. */}
          <div id={panel} className="evidence-panel" hidden={!open}>
            <p className="quiet">Figures are shown as filed.</p>
            <FilingList filings={year.filings} />
          </div>
        </div>
      )}
    </li>
  )
}

/** The "What happened, year by year" section. */
export function Timeline({ years, undated }: { years: Year[]; undated: Filing[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? years : years.slice(-RECENT)
  return (
    <>
      {years.length > shown.length && (
        <button type="button" className="button-quiet earlier" onClick={() => setAll(true)}>
          Show {plural(years.length - shown.length, 'earlier year')}
        </button>
      )}
      <ol className="timeline">
        {shown.map((y) => (
          <YearRow key={y.fy} year={y} />
        ))}
      </ol>
      {undated.length > 0 && (
        <div className="undated">
          <h3>Filings we couldn’t place in a year</h3>
          <FilingList filings={undated} />
        </div>
      )}
    </>
  )
}
