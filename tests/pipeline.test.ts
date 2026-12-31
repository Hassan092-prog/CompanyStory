/** Tests for the data code: the eight known problems, the general rules, and difficult input. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { change, money } from '../src/pipeline/format'
import { loadStory, type Story } from '../src/pipeline'
import { readDate, readFy, saysRevised, toNumber } from '../src/pipeline/read'

const FILE = readFileSync('data/filings.json', 'utf8')
function ok(input: unknown): Story {
  const r = loadStory(typeof input === 'string' ? input : JSON.stringify(input))
  if (!r.ok) throw new Error(r.error.title)
  return r.story
}
function err(input: string) {
  const r = loadStory(input)
  if (r.ok) throw new Error('expected an error')
  return r.error
}
const accounts = (start: number, revenue: unknown, extra: object = {}) => ({
  id: `A${start}`,
  form: 'Accounts',
  filed: `${start + 1}-10-30`,
  unit: 'lakhs',
  profit: 1,
  revenue,
  financial_year: `${start}-${String((start + 1) % 100).padStart(2, '0')}`,
  ...extra,
})
const keys = (s: Story) => s.problems.map((p) => p.key)

describe('Tarangini: the eight problems', () => {
  const s = ok(FILE)
  const year = (fy: number) => s.years.find((y) => y.fy === fy)!
  const problem = (prefix: string) => s.problems.find((p) => p.key.startsWith(prefix))!

  it('reports exactly eight, four of them major', () => {
    expect(s.problems).toHaveLength(8)
    expect(s.problems.filter((p) => p.level === 'major').map((p) => p.key)).toEqual([
      'unit-2023',
      'missing-accounts',
      'loan-S1190',
      'versions-2021',
    ])
  })
  it('puts every unit on one scale', () => {
    expect(s.years.map((y) => y.revenue?.rupees)).toEqual([
      1840000,
      9640000,
      21470000,
      19830000,
      undefined,
      41290000,
      63800000,
      89100000,
      112460000,
    ])
    expect(s.years.map((y) => y.profit?.rupees)).toEqual([
      -310000,
      410000,
      1820000,
      -2260000,
      undefined,
      2980000,
      5400000,
      7700000,
      10230000,
    ])
  })
  it('corrects 2023-24 and keeps what was filed', () => {
    expect(year(2023).revenue?.correction).toMatchObject({ filed: '₹8.91 lakh', used: '₹8.91 crore' })
    expect(year(2023).profit?.correction).toMatchObject({ filed: '₹0.77 lakh', used: '₹0.77 crore' })
    expect(s.years.filter((y) => y.revenue?.correction || y.profit?.correction)).toHaveLength(1)
  })
  it('marks growth measured from a corrected figure', () => {
    expect(year(2024).growth?.basedOn?.filed).toBe('₹8.91 lakh')
  })
  it('leaves 2020-21 empty', () => {
    expect(year(2020)).toMatchObject({ missing: true, hasAccounts: false, title: 'No accounts on file' })
  })
  it('compares 2021-22 with two years earlier, not one', () => {
    expect(year(2021).sentences[0]).toContain('2019-20, two years earlier')
  })
  it('uses the revised 2021-22 accounts', () => {
    expect(year(2021).revenue?.source).toBe('S1171')
  })
  it('counts S1081 once and reads its date', () => {
    expect(s.years.flatMap((y) => y.filings).filter((f) => f.id === 'S1081')).toHaveLength(1)
    expect(problem('duplicate').found).toContain('29 October 2019')
  })
  it('does not claim the loan is repaid', () => {
    expect(problem('loan').did).toContain('can’t confirm')
    expect(year(2019).sentences.join(' ')).toContain('can’t confirm the loan is cleared')
  })
  it('notes the late accounts, missing returns and mixed units', () => {
    expect(problem('late').title).toContain('2019-20')
    expect(problem('missing-returns').title).toContain('6 of 9')
    expect(problem('mixed-units').title).toContain('three')
  })
  it('never infers anything from the order of IDs', () => {
    const shuffled = JSON.parse(FILE)
    shuffled.filings.reverse()
    expect(ok(shuffled).years.map((y) => y.sentences)).toEqual(s.years.map((y) => y.sentences))
  })
})

describe('general rules', () => {
  it('does not correct a unit without a neighbour on each side', () => {
    const s = ok({ filings: [accounts(2020, 500), accounts(2021, 600), accounts(2022, 7)] })
    expect(s.years.at(-1)!.revenue?.correction).toBeUndefined()
    expect(keys(s)).toContain('jump-2022')
  })
  it('does not correct a genuine collapse that fits no other unit', () => {
    const s = ok({ filings: [accounts(2020, 500), accounts(2021, 20), accounts(2022, 600)] })
    expect(s.years[1]!.revenue?.correction).toBeUndefined()
  })
  it('uses the latest version when none is marked revised', () => {
    const s = ok({ filings: [accounts(2020, 10, { id: 'X', filed: '2021-12-01' }), accounts(2020, 12, { id: 'Y' })] })
    expect(s.years[0]!.revenue?.source).toBe('X')
  })
  it('accepts an ordinary loan and repayment', () => {
    const loan = { lender: 'B', amount_inr: 100 }
    const s = ok({
      filings: [
        { id: '1', form: 'Loan registered', filed: '2020-01-01', ...loan },
        { id: '2', form: 'Loan repaid', filed: '2021-06-01', ...loan },
      ],
    })
    expect(s.problems.filter((p) => p.key.startsWith('loan') || p.key.startsWith('repaid'))).toEqual([])
  })
  it('leaves out figures with no unit', () => {
    const s = ok({ filings: [accounts(2020, 10, { unit: undefined })] })
    expect(s.years[0]!.revenue).toBeUndefined()
    expect(keys(s)).toContain('no-unit')
  })
  it('keeps different filings that share an ID', () => {
    expect(keys(ok({ filings: [accounts(2020, 10, { id: 'S' }), accounts(2021, 11, { id: 'S' })] }))).toContain(
      'shared-id',
    )
  })
  it('counts identical filings once even without an ID', () => {
    const joined = { form: 'Director joined', filed: '2020-05-01', name: 'A' }
    const s = ok({ filings: [joined, joined] })
    expect(s.years[0]!.sentences).toEqual(['A joined the board.'])
    expect(s.problems.some((p) => p.key.startsWith('duplicate'))).toBe(true)
  })
  it('reports accounts with only one readable figure', () => {
    expect(keys(ok({ filings: [accounts(2020, 10, { profit: 'n/a' })] }))).toContain('partial')
    expect(keys(ok({ filings: [accounts(2020, 1e300)] }))).toContain('partial')
  })
  it('reads dates, years and numbers', () => {
    expect(readDate('29/10/2019').filed).toBe('2019-10-29')
    expect(readDate('05/06/2019').filed).toBe('2019-06-05')
    expect(readDate('31/02/2024').filed).toBeNull()
    expect(readFy('2018-19')).toBe(2018)
    expect(readFy('1999-00')).toBe(1999)
    expect(readFy('2018-20')).toBeNull()
    expect(toNumber('12,34,000')).toBe(1234000)
    expect(toNumber('n/a')).toBeUndefined()
  })
  it('writes money the Indian way', () => {
    expect([50000, 1840000, 9999999, 112460000, -310000, 2e12, 0].map(money)).toEqual([
      '₹50,000',
      '₹18.4 lakh',
      '₹1 crore',
      '₹11.25 crore',
      '−₹3.1 lakh',
      '₹2 lakh crore',
      '₹0',
    ])
    expect([1.55, 2.02, 5.24, 0.92].map(change)).toEqual(['up 55% on', 'about double', '5.2 times', 'down 8% on'])
  })
})

describe('empty, wrong and very long input', () => {
  it.each([
    ['', 'empty'],
    ['  \n', 'empty'],
    ['\uFEFF', 'empty'],
    ['{}', 'no story'],
    ['[]', 'no story'],
    ['{"filings":[]}', 'no story'],
    ['{"filings": [', 'couldn’t read'],
    ['hello', 'couldn’t read'],
    ['null', 'doesn’t look like'],
    ['42', 'doesn’t look like'],
    ['"x"', 'doesn’t look like'],
    ['{"a":1}', 'doesn’t look like'],
    ['{"filings":{"a":1}}', 'doesn’t look like'],
    ['[1,2,null]', 'doesn’t look like'],
    ['{"filings":[{"form":"???"}]}', 'doesn’t look like'],
  ])('%j gives a clear message', (input, part) => {
    expect(err(input).title.toLowerCase()).toContain(part)
  })
  it('says where the JSON breaks', () => {
    expect(err('{\n"filings": [\n{"id": oops}]}').message).toContain('line 3')
    expect(err('{\n"a": 1,\n"b": [1, 2,\n]}').message).toContain('line 4')
    expect(err('{\n"a": [\n{"b": 1}').message).toContain('line 3')
  })
  it('refuses files over either limit', () => {
    expect(err(' '.repeat(2 * 1024 * 1024 + 1)).title).toContain('too large')
    expect(err(JSON.stringify({ filings: Array(5001).fill({}) })).title).toContain('too large')
  })
  it('skips bad filings and keeps the rest', () => {
    const s = ok({ filings: [accounts(2020, 10), null, 'x', { id: 'q' }, accounts(2021, 'n/a', { profit: null })] })
    expect(s.skipped.map((k) => k.position)).toEqual([2, 3, 4, 5])
    expect(s.total).toBe(5)
  })
  it('copes with only one year, no accounts, and no company name', () => {
    expect(ok({ filings: [accounts(2020, 10)] }).headline).toContain('reported revenue of ₹10 lakh in 2020-21')
    const s = ok({ filings: [{ form: 'Director joined', name: 'A', filed: '2020-01-01' }] })
    expect(s.headline).toContain('no revenue on file')
    expect(s.company).toBe('Unnamed company')
  })
  it('handles 5,000 filings quickly', () => {
    const filings = Array.from({ length: 5000 }, (_, i) => ({
      id: `D${i}`,
      form: 'Loan registered',
      lender: 'B',
      amount_inr: i,
      filed: `${1970 + (i % 55)}-05-01`,
    }))
    const start = performance.now()
    ok({ company: 'Long '.repeat(500), filings })
    expect(performance.now() - start).toBeLessThan(2000)
  })
})

describe('hostile files', () => {
  it('ignores words that are built into JavaScript objects', () => {
    const base = JSON.stringify(accounts(2020, 10))
    const s = ok(`{"filings":[${base.slice(0, -1)},"__proto__":{"x":1},"constructor":"y"}]}`)
    for (const row of s.years[0]!.filings[0]!.rows) expect(typeof row.label).toBe('string')
    for (const unit of ['constructor', '__proto__', 'toString']) {
      const story = ok({ filings: [accounts(2020, 10, { unit })] })
      expect(story.years[0]!.revenue).toBeUndefined()
      expect(keys(story)).toContain('no-unit')
    }
  })
  it('removes characters that disguise text, and keeps the ones Indian scripts need', () => {
    expect(ok({ company: 'Safe \u202Eetoh\u200B\u0007 Ltd', filings: [accounts(2020, 10)] }).company).toBe(
      'Safe etoh Ltd',
    )
    expect(ok({ company: 'क्\u200Dष', filings: [accounts(2020, 10)] }).company).toBe('क्\u200Dष')
  })
  it('does not freeze on names made to slow it down', () => {
    const start = performance.now()
    for (const filler of [' ', ',', 'ltd ', ', '])
      ok({ company: `a${filler.repeat(100_000)}b`, filings: [accounts(2020, 10)] })
    expect(performance.now() - start).toBeLessThan(1000)
  })
  it('keeps the filing when one field is nested too deeply', () => {
    const base = JSON.stringify(accounts(2020, 10))
    const s = ok(`{"filings":[${base.slice(0, -1)},"deep":${'['.repeat(50_000)}${']'.repeat(50_000)}}]}`)
    expect(s.years[0]!.filings[0]!.rows.at(-1)!.value).toBe('Too deeply nested to show')
  })
  it('never cuts an emoji in half', () => {
    for (const pad of [57, 58, 59]) {
      const name = 'a'.repeat(pad) + '😀'.repeat(5)
      expect(ok({ company: name, filings: [accounts(2020, 10)] }).shortName).not.toMatch(
        /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/,
      )
    }
  })
})

it('does not read "Not revised" as revised', () => {
  for (const yes of ['Revised', 'Revised figures', 'Amended on 3 May', 'Not the original: revised'])
    expect(saysRevised(yes), yes).toBe(true)
  for (const no of ['Not revised', 'Unrevised', 'Not yet revised', 'No amendments', 'Has not been amended', 'Original'])
    expect(saysRevised(no), no).toBe(false)
})
