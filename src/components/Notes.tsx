/** Small pieces of text used across the page. */
import { useState } from 'react'
import { basedOnNote, correctionNote } from '../pipeline/corrections'
import { cut } from '../pipeline/format'
import type { Growth, Money } from '../pipeline/types'

/**
 * Every place that shows a corrected figure, or growth measured from one, renders this beside it.
 * It prints nothing when no figure was corrected.
 */
export function CorrectionNote({
  revenue,
  profit,
  growth,
  prefix,
}: {
  revenue?: Money
  profit?: Money
  growth?: Growth
  prefix?: string
}) {
  const own = correctionNote(revenue, profit)
  const based = growth?.basedOn ? basedOnNote(growth.from, growth.basedOn) : null
  if (!own && !based) return null
  return (
    <p className="correction">
      {prefix && <strong>{prefix} </strong>}
      {[own, based].filter(Boolean).join(' ')}
    </p>
  )
}

/** Keeps a year such as 2019-20 on one line. */
export function Years({ children }: { children: string }) {
  return children.split(/(\d{4}-\d{2}(?!\d))/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

/** Characters shown before "Show more" */
const TEXT_LIMIT = 240

/** Long text is shortened, with the rest one tap away. */
export function LongText({ children }: { children: string }) {
  const [open, setOpen] = useState(false)
  if (children.length <= TEXT_LIMIT) return <>{children}</>
  return (
    <>
      {open ? children : `${cut(children, TEXT_LIMIT)} `}{' '}
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Show less' : 'Show more'}
      </button>
    </>
  )
}
