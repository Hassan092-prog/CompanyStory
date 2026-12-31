import { list, longDate } from '../format'
import type { Filing, Problem } from '../types'
import { groupBy, timesOver } from './shared'

/**
 * Two filings are copies when everything in them matches. The date is compared after it has been
 * read, so 29/10/2019 and 2019-10-29 match. A missing ID is ignored, because `id` then only holds
 * the filing's position in the file.
 */
function contentKey(f: Filing): string {
  const content = f.rows
    .filter((row) => row.label !== 'Filed on')
    .map((row) => `${row.label}=${row.value}`)
    .sort()
  return JSON.stringify([f.hasId ? f.id : '', f.form.toLowerCase(), f.filed ?? f.filedRaw, content])
}

/** Counts a repeated filing once, and records that it was repeated. */
export function removeDuplicates(filings: Filing[], problems: Problem[]): Filing[] {
  const kept: Filing[] = []
  for (const group of groupBy(filings, contentKey).values()) {
    // Prefer the copy with a standard date, so the date needs no explaining elsewhere.
    const keep = group.find((f) => f.dateStyle === 'iso') ?? group[0]!
    kept.push(keep)
    if (group.length === 1) continue
    const styles = [...new Set(group.map((f) => f.filedRaw))]
    const styleNote =
      styles.length > 1 && keep.filed
        ? ` The copies write the date as ${list(styles)}. Both mean ${longDate(keep.filed)}.`
        : ''
    const name = keep.hasId ? keep.id : `A filing with no ID (${keep.form.toLowerCase()})`
    problems.push({
      key: `duplicate-${keep.id}`,
      level: 'minor',
      title: `${name} is listed ${timesOver(group.length)}`,
      found: `The same ${keep.form.toLowerCase()} filing appears ${timesOver(group.length)}.${styleNote}`,
      did: 'Counted it once.',
      why: 'Everything else in the copies is identical.',
      sources: [keep.id],
    })
  }
  return kept
}
