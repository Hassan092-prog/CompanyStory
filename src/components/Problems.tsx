import { useState } from 'react'
import { plural } from '../pipeline/format'
import type { Problem, Story } from '../pipeline/types'
import { LongText, Years } from './Notes'

/** Problems listed before "Show more" is pressed. */
const MAJOR_SHOWN = 6
const MINOR_SHOWN = 8

const SOURCES_SHOWN = 6
const SKIPPED_SHOWN = 10

/** The IDs of the filings involved. */
const Sources = ({ ids }: { ids: string[] }) => {
  const unique = [...new Set(ids)]
  if (!unique.length) return null
  const extra = unique.length > SOURCES_SHOWN ? ` and ${unique.length - SOURCES_SHOWN} more` : ''
  return (
    <p className="quiet">
      {unique.length === 1 ? 'Filing' : 'Filings'} {unique.slice(0, SOURCES_SHOWN).join(', ')}
      {extra}
    </p>
  )
}

/** A problem that changes the story: what we found, what we did and why. */
function Major({ problem }: { problem: Problem }) {
  return (
    <li className="problem">
      <h3>
        <Years>{problem.title}</Years>
      </h3>
      <dl>
        <div>
          <dt>What we found</dt>
          <dd>
            <Years>{problem.found}</Years>
          </dd>
        </div>
        <div className="problem-did">
          <dt>What we did</dt>
          <dd>{problem.did}</dd>
        </div>
        <div>
          <dt>Why</dt>
          <dd>{problem.why}</dd>
        </div>
      </dl>
      <Sources ids={problem.sources} />
    </li>
  )
}

/** The "What we found in the data" section: skipped filings, problems by importance, then limits. */
export function Problems({ story }: { story: Story }) {
  const [all, setAll] = useState(false)
  const major = story.problems.filter((p) => p.level === 'major')
  const minor = story.problems.filter((p) => p.level === 'minor')
  const majorShown = all ? major : major.slice(0, MAJOR_SHOWN)
  const minorShown = all ? minor : minor.slice(0, MINOR_SHOWN)
  const hidden = story.problems.length - majorShown.length - minorShown.length

  return (
    <>
      {story.skipped.length > 0 && (
        <div className="skipped">
          <h3>
            We skipped {story.skipped.length} of {plural(story.total, 'filing')}
          </h3>
          <ul>
            {story.skipped.slice(0, SKIPPED_SHOWN).map((s) => (
              <li key={s.position}>
                <strong>{s.id || `Entry ${s.position}`}</strong>: {s.reason}
              </li>
            ))}
          </ul>
          {story.skipped.length > SKIPPED_SHOWN && (
            <p className="quiet">And {story.skipped.length - SKIPPED_SHOWN} more.</p>
          )}
        </div>
      )}
      {story.problems.length === 0 && story.skipped.length === 0 && (
        <p className="empty">We checked every filing and found no problems.</p>
      )}
      {major.length > 0 && (
        <ul className="problems">
          {majorShown.map((p) => (
            <Major key={p.key} problem={p} />
          ))}
        </ul>
      )}
      {minor.length > 0 && (
        <>
          <h3 className="minor-heading">{major.length ? 'Smaller things we noticed' : 'Things we noticed'}</h3>
          <ul className="minor">
            {minorShown.map((p) => (
              <li key={p.key}>
                <h4>{p.title}</h4>
                <p>
                  <LongText>{`${p.found} ${p.did} ${p.why}`}</LongText>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      {hidden > 0 && (
        <button type="button" className="button-quiet" onClick={() => setAll(true)}>
          Show {hidden} more
        </button>
      )}
      <div className="limits">
        <h3>What these filings can’t tell you</h3>
        <ul>
          {story.limits.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </>
  )
}
