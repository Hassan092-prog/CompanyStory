import { useEffect, useRef, useState } from 'react'
import { Chart } from './components/Chart'
import { CorrectionNote, LongText, Years } from './components/Notes'
import { Problems } from './components/Problems'
import { Timeline } from './components/Timeline'
import { TryYourOwn } from './components/TryYourOwn'
import { loadStory, type LoadError, type Story } from './pipeline'
import { TARANGINI } from './samples'

function firstStory(): Story {
  const result = loadStory(TARANGINI)
  if (!result.ok) throw new Error(result.error.title)
  return result.story
}

export function App() {
  const [current, setCurrent] = useState(() => ({ story: firstStory(), name: null as string | null, turn: 0 }))
  const [error, setError] = useState<{ name: string; error: LoadError } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const { story, name, turn } = current

  useEffect(() => {
    document.title = `${story.shortName}: the story in its filings`
    if (turn === 0) return
    window.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [story, turn])

  function load(text: string, from: string | null) {
    const result = loadStory(text)
    if (!result.ok) return setError({ name: from ?? 'Example', error: result.error })
    setError(null)
    setCurrent({ story: result.story, name: from, turn: turn + 1 })
  }

  const majors = story.problems.filter((p) => p.level === 'major').length

  return (
    <>
      <a className="skip" href="#story">Skip to the story</a>
      <header className="top">
        <div className="wrap top-row">
          <a className="brand" href="#story">Company Story</a>
          <nav aria-label="Sections">
            <a href="#money">Revenue and profit</a>
            <a href="#years">Year by year</a>
            <a href="#checks">Data checks</a>
          </nav>
          <a className="button button-small" href="#try">Try your own file</a>
        </div>
      </header>

      {name !== null && (
        <div className="viewing">
          <div className="wrap">
            <p>You’re viewing <strong>{name}</strong>.</p>
            <button type="button" className="link" onClick={() => load(TARANGINI, null)}>Back to Tarangini Packaging</button>
          </div>
        </div>
      )}

      <main id="story">
        <div key={turn}>
        <section className="hero">
          <div className="wrap">
            <h1 ref={heading} tabIndex={-1}><Years>{story.headline}</Years></h1>
            {story.summary.length > 0 && <p className="lead"><Years>{story.summary.join(' ')}</Years></p>}
            {story.keyNumbers.length > 0 && (
              <dl className="numbers">
                {story.keyNumbers.map((k) => (
                  <div key={k.label}>
                    <dt>{k.label}</dt>
                    <dd className="number">{k.value}</dd>
                    <dd className="quiet">{k.note}</dd>
                    <CorrectionNoteItem money={k.money} />
                  </div>
                ))}
              </dl>
            )}
            {story.headlineMoney.map((m) => <CorrectionNote key={m.source} revenue={m} />)}
            {(majors > 0 || story.skipped.length > 0) && (
              <p className="hero-checks">
                {majors > 0 && <>We found {majors === 1 ? 'a problem' : `${majors} problems`} in the filings that {majors === 1 ? 'affects' : 'affect'} this story. </>}
                {story.skipped.length > 0 && <>We skipped {story.skipped.length} of {story.total} filings. </>}
                <a href="#checks">See how we handled {majors + story.skipped.length === 1 ? 'it' : 'them'}</a>
              </p>
            )}
            <p className="made-up">
              {name === null ? 'Sample company. All figures are made up.' : <LongText>{story.company}</LongText>}
            </p>
          </div>
        </section>

        <section id="money" className="wrap section">
          <h2>How revenue and profit changed</h2>
          <Chart years={story.years} />
        </section>

        <section id="years" className="band">
          <div className="wrap section">
            <h2>What happened, year by year</h2>
            <p className="section-intro">Years run from April to March.</p>
            <Timeline years={story.years} undated={story.undated} />
          </div>
        </section>

        <section id="checks" className="wrap section">
          <h2>What we found in the data</h2>
          <Problems story={story} />
        </section>
        </div>

        <section id="try" className="band">
          <div className="wrap section">
            <h2>Try your own file</h2>
            <TryYourOwn error={error} onLoad={load} onError={(e, from) => setError({ name: from, error: e })} />
          </div>
        </section>
      </main>

      <footer className="wrap footer">
        <p>Based only on the filings provided. This isn’t legal, tax or financial advice.</p>
        <button type="button" className="button-quiet" onClick={() => window.print()}>Print or save as PDF</button>
      </footer>
    </>
  )
}

const CorrectionNoteItem = ({ money }: { money?: Story['headlineMoney'][number] }) =>
  money?.correction ? <dd><CorrectionNote revenue={money} /></dd> : null
