import type { LoadError } from './types'

export const MAX_BYTES = 2 * 1024 * 1024
export const MAX_FILINGS = 5000

export interface RawInput {
  company: unknown
  filings: unknown[]
}

type ParseResult = { ok: true; input: RawInput } | { ok: false; error: LoadError }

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

const TOKEN = /\s*(?:([{}[\],:])|"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-f]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?|true|false|null)/iy

/**
 * Line of the first mistake in text that JSON.parse has already refused.
 * Browsers don't reliably report this themselves.
 */
export function lineOfMistake(text: string): number {
  const open: string[] = []
  let expect: 'value' | 'value-or-end' | 'key' | 'key-or-end' | 'colon' | 'next' = 'value'
  let at = 0
  for (;;) {
    TOKEN.lastIndex = at
    const match = TOKEN.exec(text)
    if (!match) break
    const mark = match[1]
    const isString = !mark && match[0].trimStart().startsWith('"')
    const container = open.at(-1)
    const wantsValue = expect === 'value' || expect === 'value-or-end'
    const wantsKey = expect === 'key' || expect === 'key-or-end'
    if (wantsValue && (mark === '{' || mark === '[')) {
      open.push(mark)
      expect = mark === '{' ? 'key-or-end' : 'value-or-end'
    } else if (wantsValue && !mark) expect = 'next'
    else if (wantsKey && isString) expect = 'colon'
    else if (expect === 'colon' && mark === ':') expect = 'value'
    else if (expect === 'next' && mark === ',' && container) expect = container === '{' ? 'key' : 'value'
    else if (
      (mark === '}' && container === '{' && (expect === 'next' || expect === 'key-or-end')) ||
      (mark === ']' && container === '[' && (expect === 'next' || expect === 'value-or-end'))
    ) {
      open.pop()
      expect = 'next'
    } else break
    at = TOKEN.lastIndex
  }
  // Point at the offending character, or at the last line when the text just stops.
  const rest = text.slice(at)
  return rest.trim() ? text.slice(0, at + rest.search(/\S/)).split('\n').length : text.trimEnd().split('\n').length
}

export function parse(source: string): ParseResult {
  if (new TextEncoder().encode(source).length > MAX_BYTES) return { ok: false, error: TOO_LARGE }
  const text = source.replace(/^\uFEFF/, '')
  if (text.trim() === '') {
    return fail('This file is empty', 'Choose another file, or keep reading the story above.')
  }

  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return fail('We couldn’t read this file', `It may be incomplete, or not a JSON file. The first mistake is near line ${lineOfMistake(text)}.`)
  }

  const input = Array.isArray(data) ? { filings: data } : data
  if (!isRecord(input)) return { ok: false, error: WRONG_SHAPE }
  const filings = input.filings
  const nothingInside = Object.keys(input).length === 0 || (Array.isArray(filings) && filings.length === 0)
  if (nothingInside) {
    return fail('There’s no story to tell yet', 'We found no filings in this file. Add at least one filing and try again.', true)
  }
  if (!Array.isArray(filings)) return { ok: false, error: WRONG_SHAPE }
  if (filings.length > MAX_FILINGS) return { ok: false, error: TOO_LARGE }
  return { ok: true, input: { company: input.company, filings } }
}
