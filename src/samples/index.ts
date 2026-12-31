/** The bundled example, and the difficult files offered as test cases at the top of the page. */
import filings from '../../data/filings.json?raw'

/** Loaded as text, so it goes through the same steps as an uploaded file. */
export const TARANGINI = filings

/** Shown when a file has the wrong structure. */
export const FORMAT_EXAMPLE = `{
  "company": "Example Private Limited",
  "filings": [
    {
      "id": "A1",
      "form": "Accounts",
      "filed": "2024-10-30",
      "financial_year": "2023-24",
      "unit": "lakhs",
      "revenue": 120.5,
      "profit": 9.2
    }
  ]
}`

/** One example of each fault: unreadable figures, no unit, an impossible date, stray text and no form. */
const someBad = JSON.stringify({
  company: 'Kaveri Tiles Private Limited',
  filings: [
    { id: 'K1', form: 'Incorporation', filed: '2020-05-04', directors: ['Nila Bose'], capital_inr: 500000 },
    {
      id: 'K2',
      form: 'Accounts',
      filed: '2021-10-28',
      financial_year: '2020-21',
      unit: 'lakhs',
      revenue: 42.5,
      profit: -3.4,
    },
    {
      id: 'K3',
      form: 'Accounts',
      filed: '2022-10-29',
      financial_year: '2021-22',
      unit: 'lakhs',
      revenue: 'not available',
      profit: null,
    },
    {
      id: 'K4',
      form: 'Accounts',
      filed: '2023-10-27',
      financial_year: '2022-23',
      unit: 'lakhs',
      revenue: '1,08.2',
      profit: 7.9,
    },
    { id: 'K5', form: 'Accounts', filed: '2024-10-30', financial_year: '2023-24', revenue: 131, profit: 11 },
    { id: 'K6', form: 'Office moved', filed: '31/02/2024', city: 'Mysuru' },
    'a stray line of text',
    { id: 'K8', filed: '2024-01-01' },
  ],
})

/** 60 years and about 1,100 filings, with a very long company name. Generated so it stays out of the bundle. */
function veryLong(): string {
  const list: Record<string, unknown>[] = []
  let n = 1
  const id = () => `L${String(n++).padStart(5, '0')}`
  for (let i = 0; i < 60; i++) {
    const y = 1965 + i
    const revenue = Math.round(40 * 1.09 ** i * (1 + 0.15 * Math.sin(i * 1.7)) * 10) / 10
    const financial_year = `${y}-${String((y + 1) % 100).padStart(2, '0')}`
    list.push({
      id: id(),
      form: 'Accounts',
      filed: `${y + 1}-10-28`,
      financial_year,
      unit: 'lakhs',
      revenue,
      profit: Math.round(revenue * 0.12 * Math.sin(i * 0.9 + 1) * 10) / 10,
    })
    list.push({ id: id(), form: 'Annual return', filed: `${y + 1}-11-27`, financial_year, shareholders: 5 + i })
    for (let k = 0; k < 16; k++) {
      list.push({
        id: id(),
        form: k % 2 ? 'Director left' : 'Director joined',
        filed: `${y}-${String(5 + (k % 7)).padStart(2, '0')}-1${k % 9}`,
        name: `Director ${i}-${k >> 1}`,
      })
    }
  }
  list.push({
    id: id(),
    form: 'Office moved',
    filed: '2025-02-10',
    remarks: 'The registered office moved within the same city. '.repeat(60).trim(),
  })
  return JSON.stringify({
    company: `${'The Greater Bharat Consolidated Packaging, Printing, Paper and Allied Industries '.repeat(3)}Private Limited`,
    filings: list,
  })
}

/** `text` is a function so that large samples are only built when asked for. */
export const SAMPLES: { label: string; name: string; text: () => string }[] = [
  { label: 'Empty file', name: 'Empty file', text: () => '' },
  { label: 'Broken file', name: 'Broken file', text: () => TARANGINI.slice(0, 900) },
  { label: 'Not filings', name: 'Not filings', text: () => '{"shopping": ["tea", "rice"], "total": 240}' },
  { label: 'Some bad filings', name: 'Some bad filings', text: () => someBad },
  { label: 'Very long file', name: 'Very long file', text: veryLong },
]
