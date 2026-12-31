import { normalise } from './normalise'
import { parse, WRONG_SHAPE } from './parse'
import { resolve } from './resolve'
import { buildStory } from './story'
import type { Filing, LoadResult, Skipped } from './types'

/** Text in, finished story or a clear error out. Never throws. */
export function loadStory(source: string): LoadResult {
  try {
    const parsed = parse(source)
    if (!parsed.ok) return parsed
    const filings: Filing[] = []
    const skipped: Skipped[] = []
    parsed.input.filings.forEach((raw, i) => {
      const result = normalise(raw, i + 1)
      if ('reason' in result) skipped.push(result)
      else filings.push(result)
    })
    const recognised = filings.some((f) => f.kind !== 'other' || f.filed)
    if (!recognised) return { ok: false, error: WRONG_SHAPE }
    return { ok: true, story: buildStory(parsed.input.company, resolve(filings), skipped, parsed.input.filings.length) }
  } catch {
    return {
      ok: false,
      error: { title: 'We couldn’t read this file', message: 'Something in it isn’t what we expected. Compare it with the format below.', showFormat: true },
    }
  }
}

export * from './types'
