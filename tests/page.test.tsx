// @vitest-environment jsdom
/** Tests for the page as a visitor uses it. */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import { ErrorBoundary } from '../src/components/ErrorBoundary'

beforeEach(() => {
  window.scrollTo = vi.fn()
  render(<App />)
})
afterEach(cleanup)

/** The story's headline, below the page's own heading. */
const headline = () => document.querySelector('.summary h2')!

/** The smallest block that a reader sees as one unit. */
const BLOCK = '.readout, .chart-side, .year-story, .filings li, .problem, .numbers > div, tr'

/** Finds text showing a corrected figure, or growth based on one, in a block that doesn't say so. */
function correctedWithoutNote() {
  const pattern = /₹8\.91 crore|₹77 lakh|up 40%|grows 40%|up 26%/
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const bad: string[] = []
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent ?? ''
    if (!pattern.test(text)) continue
    const block = walker.currentNode.parentElement!.closest(BLOCK)
    if (!block || !/filed as ₹8\.91 lakh/.test(block.textContent ?? '')) bad.push(text)
  }
  return bad
}

it('never shows a corrected figure without saying so', async () => {
  const user = userEvent.setup()
  expect(correctedWithoutNote()).toEqual([])
  for (const column of screen.getAllByRole('button', { name: /^20\d\d-\d\d:/ })) {
    await user.click(column)
    expect(correctedWithoutNote()).toEqual([])
  }
  expect(screen.getByRole('button', { name: /^2023-24:.*Corrected by us/ })).toBeTruthy()
})

it('shows filings as filed for a year', async () => {
  const button = screen.getByRole('button', { name: /filings for 2021-22/ })
  await userEvent.click(button)
  const panel = document.getElementById(button.getAttribute('aria-controls')!)!
  expect(panel.hidden).toBe(false)
  expect(within(panel).getByText(/Replaced by S1171/)).toBeTruthy()
})

it.each([
  ['Empty file', /file is empty/],
  ['Broken file', /couldn’t read this file/],
  ['Not filings', /doesn’t look like company filings/],
])('%s keeps the current story and explains the problem', async (label, message) => {
  await userEvent.click(screen.getByRole('button', { name: label }))
  expect(within(screen.getByRole('alert')).getByText(message)).toBeTruthy()
  expect(headline().textContent).toContain('Tarangini')
})

it('puts the file picker and test cases before the story', () => {
  const story = headline()
  for (const name of ['Choose a file', 'Empty file', 'Very long file']) {
    const button = screen.getByRole('button', { name })
    expect(button.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  }
})

it('loads a file with some bad filings, then goes back', async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Some bad filings' }))
  expect(headline().textContent).toContain('Kaveri Tiles')
  expect(screen.getByText('We skipped 3 of 8 filings')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: /Back to Tarangini/ }))
  expect(headline().textContent).toContain('Tarangini')
})

it('shortens a very long file', async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Very long file' }))
  expect(document.querySelectorAll('.year')).toHaveLength(10)
  expect(document.querySelectorAll('.column')).toHaveLength(10)
  await userEvent.click(screen.getByRole('button', { name: /Show all 60 years/ }))
  expect(document.querySelectorAll('.column')).toHaveLength(60)
})

it('loads pasted text', async () => {
  await userEvent.click(screen.getByRole('radio', { name: 'Pasted text' }))
  await userEvent.click(screen.getByRole('textbox', { name: 'Filings in JSON format' }))
  await userEvent.paste('[{"form":"Accounts","financial_year":"2020-21","unit":"lakhs","revenue":5,"profit":1}]')
  await userEvent.click(screen.getByRole('button', { name: 'Show the story' }))
  expect(screen.getByText(/You’re viewing/).textContent).toContain('Pasted text')
})

it('stays on the page when a file is dropped outside the box', () => {
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  document.querySelector('h1')!.dispatchEvent(drop)
  expect(drop.defaultPrevented).toBe(true)
})

it('treats text in a file as text, never as code', async () => {
  const file = new File(
    [
      JSON.stringify({
        company: '<img src=x onerror=alert(1)>',
        filings: [{ form: 'Accounts', financial_year: '2020-21', unit: 'lakhs', revenue: 5, profit: 1 }],
      }),
    ],
    'a.json',
  )
  await userEvent.upload(screen.getByLabelText('Filings file'), file)
  await screen.findByText(/You’re viewing/)
  expect(document.querySelector('main img')).toBeNull()
})

it('shows text from a file as text, never as HTML', async () => {
  const attack = '<img src=x onerror=alert(1)><script>alert(2)</script>'
  const filing = { id: attack, form: attack, filed: '2024-01-01', [attack]: attack }
  await userEvent.upload(
    screen.getByLabelText('Filings file'),
    new File([JSON.stringify({ company: attack, filings: [filing] })], 'x.json', { type: 'application/json' }),
  )
  await screen.findByText(/You’re viewing/)
  expect(headline().textContent).toContain('<img src=x')
  expect(document.querySelector('main img, main script')).toBeNull()
})

it('limits how many fields it draws for one filing', async () => {
  const many = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, 1]))
  await userEvent.upload(
    screen.getByLabelText('Filings file'),
    new File(
      [JSON.stringify([{ form: 'Accounts', filed: '2024-01-01', ...many, revenue: 1, unit: 'lakhs' }])],
      'x.json',
      {
        type: 'application/json',
      },
    ),
  )
  expect(await screen.findByText(/^And 4,\d+ more fields\.$/)).toBeTruthy()
})

it('shows a message instead of a blank page if a story cannot be drawn', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = (): never => {
    throw new Error('test')
  }
  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>,
  )
  expect(screen.getByRole('heading', { name: 'We couldn’t show this story' })).toBeTruthy()
  vi.restoreAllMocks()
})
