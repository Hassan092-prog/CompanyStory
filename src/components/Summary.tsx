import type { RefObject } from 'react'
import type { Story } from '../pipeline/types'
import { CorrectionNote, LongText, Years } from './Notes'

interface Props {
  story: Story
  /** True for Tarangini, which needs labelling as made up */
  isExample: boolean
  /** Lets App move focus to the headline after a new file loads */
  headingRef: RefObject<HTMLHeadingElement | null>
}

/** The story in one line, with its key numbers and a pointer to any problems that affect it. */
export function Summary({ story, isExample, headingRef }: Props) {
  const majors = story.problems.filter((p) => p.level === 'major').length

  return (
    <section className="summary">
      <div className="wrap">
        <h2 ref={headingRef} tabIndex={-1}>
          <Years>{story.headline}</Years>
        </h2>
        {story.summary.length > 0 && (
          <p className="summary-text">
            <Years>{story.summary.join(' ')}</Years>
          </p>
        )}
        {story.keyNumbers.length > 0 && (
          <dl className="numbers">
            {story.keyNumbers.map((k) => (
              <div key={k.label}>
                <dt>{k.label}</dt>
                <dd className="number">{k.value}</dd>
                <dd className="quiet">{k.note}</dd>
                {k.money?.correction && (
                  <dd>
                    <CorrectionNote revenue={k.money} />
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
        {story.headlineMoney.map((m) => (
          <CorrectionNote key={m.source} revenue={m} />
        ))}
        {(majors > 0 || story.skipped.length > 0) && (
          <p className="summary-checks">
            {majors > 0 && (
              <>
                We found {majors === 1 ? 'a problem' : `${majors} problems`} in the filings that{' '}
                {majors === 1 ? 'affects' : 'affect'} this story.{' '}
              </>
            )}
            {story.skipped.length > 0 && (
              <>
                We skipped {story.skipped.length} of {story.total} filings.{' '}
              </>
            )}
            <a href="#checks">See how we handled {majors + story.skipped.length === 1 ? 'it' : 'them'}</a>
          </p>
        )}
        <p className="made-up">
          {isExample ? 'Sample company. All figures are made up.' : <LongText>{story.company}</LongText>}
        </p>
      </div>
    </section>
  )
}
