/** One JSON token. Group 1 is set for punctuation, and empty for text, numbers, true, false and null. */
const TOKEN =
  /\s*(?:([{}[\],:])|"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-f]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?|true|false|null)/iy

/**
 * Line of the first mistake in text that JSON.parse has already refused.
 * Browsers don't reliably report this themselves.
 *
 * It reads one token at a time while keeping track of what valid JSON would have next, and stops at
 * the first token that doesn't fit. It never builds the data: JSON.parse does that.
 */
export function lineOfMistake(text: string): number {
  /** Brackets we are currently inside */
  const open: string[] = []
  /** What valid JSON would have next */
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
