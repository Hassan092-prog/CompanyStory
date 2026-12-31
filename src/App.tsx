import { useEffect, useRef, useState } from 'react'
import { Chart } from './components/chart/Chart'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Problems } from './components/Problems'
import { Summary } from './components/Summary'
import { Timeline } from './components/Timeline'
import { TryYourOwn } from './components/TryYourOwn'
import { loadStory, type LoadError, type Story } from './pipeline'
import { clean } from './pipeline/read'
import { TARANGINI } from './samples'

/** The bundled example goes through the same steps as an uploaded file. Tests make sure it loads. */
function firstStory(): Story {
  const result = loadStory(TARANGINI)
  if (!result.ok) throw new Error(result.error.title)
  return result.story
}

/** Lays out the page, and holds the story being shown and any error from the last file tried. */
export function App() {
  // `name` is the loaded file's name, or null for the example. `turn` goes up with every new story.
  const [current, setCurrent] = useState(() => ({ story: firstStory(), name: null as string | null, turn: 0 }))
  const [error, setError] = useState<{ name: string; error: LoadError } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const storyTop = useRef<HTMLDivElement>(null)
  const { story, name, turn } = current

  useEffect(() => {
    document.title = `${story.shortName}: the story in its filings`
    if (turn === 0) return // Leave the visitor's scroll position alone on first load.
    heading.current?.focus({ preventScroll: true })
    storyTop.current?.scrollIntoView?.({ block: 'start' }) // The story starts below the file picker.
  }, [story, turn])

  /** Reports a file that couldn't be used. File names come from outside too, so they are cleaned. */
  const fail = (reason: LoadError, from: string) => setError({ name: clean(from), error: reason })

  /** Shows a new story, or keeps the current one and reports what was wrong. */
  function load(text: string, from: string | null) {
    const result = loadStory(text)
    if (!result.ok) return fail(result.error, from ?? 'Example')
    setError(null)
    setCurrent({ story: result.story, name: from && clean(from), turn: turn + 1 })
  }

  return (
    <>
      <a className="skip" href="#story">
        Skip to the story
      </a>
      <header className="top">
        <div className="wrap top-row">
          <a className="brand" href="#top">
            Company Story
          </a>
          <nav aria-label="Sections">
            <a href="#money">Revenue and profit</a>
            <a href="#years">Year by year</a>
            <a href="#checks">Data checks</a>
          </nav>
          <a className="button-quiet" href="#try">
            Try your own file
          </a>
        </div>
      </header>

      <main>
        <section id="try" className="opening">
          <div className="wrap">
            <h1>
              Company filings, <span className="accent">told as a story.</span>
            </h1>
            <p className="lead">
              See what happened each year, how revenue and profit changed, and which problems are hiding in the data.
            </p>
            <TryYourOwn error={error} onLoad={load} onError={fail} />
          </div>
        </section>

        <div id="story" ref={storyTop}>
          {/* Outside the ErrorBoundary, so the way back still works if a story can't be drawn. */}
          <div className="viewing">
            <div className="wrap">
              {name === null ? (
                <p>See it on a sample company</p>
              ) : (
                <>
                  <p>
                    You’re viewing <strong>{name}</strong>.
                  </p>
                  <button type="button" className="link" onClick={() => load(TARANGINI, null)}>
                    Back to Tarangini Packaging
                  </button>
                </>
              )}
            </div>
          </div>

          {/* A new key resets every open panel and selected year when the story changes. */}
          <ErrorBoundary key={turn}>
            <Summary story={story} isExample={name === null} headingRef={heading} />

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
          </ErrorBoundary>
        </div>
      </main>

      <footer className="wrap footer">
        <p>Based only on the filings provided. This isn’t legal, tax or financial advice.</p>
        <button type="button" className="button-quiet" onClick={() => window.print()}>
          Print or save as PDF
        </button>
      </footer>
    </>
  )
}
