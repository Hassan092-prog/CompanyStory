/**
 * Step 1: turn text into a list of raw filings, or explain why that isn't possible.
 * Handles empty, broken, oversized and unrelated files. Nothing here looks inside a filing.
 */
import { lineOfMistake } from './jsonMistake'
import type { LoadError } from './types'

export const MAX_BYTES = 2 * 1024 * 1024
export const MAX_FILINGS = 5000

export interface RawInput {
  company: unknown
  filings: unknown[]
}

type ParseResult = { ok: true; input: RawInput } | { ok: false; error: LoadError }

/** Stops with a message written for the reader. `showFormat` adds an example of the expected file. */
const fail = (title: string, message: string, showFormat = false): ParseResult => ({
  ok: false,
  error: { title, message, showFormat },
})

export const TOO_LARGE: LoadError = {
  title: 'This file is too large',
  message: 'The limit is 2 MB or 5,000 filings. Try a file with fewer years.',
}
export const WRONG_SHAPE: LoadError = {
  title: 'This doesn’t look like company filings',
  message: 'The file opened, but we couldn’t find filings we recognise in it. Compare it with the format below.',
  showFormat: true,
}

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export function parse(source: string): ParseResult {
  if (new TextEncoder().encode(source).length > MAX_BYTES) return { ok: false, error: TOO_LARGE }
  // Some Windows programs add an invisible marker (BOM) that JSON.parse rejects.
  const text = source.replace(/^\uFEFF/, '')
  if (text.trim() === '') {
    return fail('This file is empty', 'Choose another file, or keep reading the story above.')
  }

  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail(
      'We couldn’t read this file',
      `It may be incomplete, or not a JSON file. The first mistake is near line ${lineOfMistake(text)}.`,
    )
  }

  // A bare list of filings is fine too. It just has no company name.
  const input = Array.isArray(data) ? { filings: data } : data
  if (!isRecord(input)) return { ok: false, error: WRONG_SHAPE }
  const filings = input.filings
  const nothingInside = Object.keys(input).length === 0 || (Array.isArray(filings) && filings.length === 0)
  if (nothingInside) {
    return fail(
      'There’s no story to tell yet',
      'We found no filings in this file. Add at least one filing and try again.',
      true,
    )
  }
  if (!Array.isArray(filings)) return { ok: false, error: WRONG_SHAPE }
  if (filings.length > MAX_FILINGS) return { ok: false, error: TOO_LARGE }
  return { ok: true, input: { company: input.company, filings } }
}
