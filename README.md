# Company Story

**Live site: [companystory-one.vercel.app](https://companystory-one.vercel.app/)**

Turns one company's filings into a story a business owner can follow in about a minute: what happened each year, how revenue and profit changed, and which problems in the data matter.

The example, Tarangini Packaging Private Limited, and all its figures are made up.

## Features

- **Use your own file, right at the top:** choose, drop or paste a JSON file, or try a test case. Files stay on your device.
- **The story in one line,** with three key numbers.
- **Revenue and profit charts** that share the same years. Hover, tap or use the keyboard to see a year in full, or open the figures as a table.
- **Year by year:** a short summary of each year, with the filings behind it one tap away for accountants and lawyers.
- **What we found in the data:** each problem, what we did about it and why.
- **Works on any screen** from 320px wide, by keyboard, and in print.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or later.

```
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts the site locally and reloads as you edit |
| `npm test` | Runs all tests |
| `npm run build` | Checks types, then builds the site into `dist/` |
| `npm run preview` | Serves the built site with the live security headers |
| `npm run format` | Tidies the code style |

## How it works

It is a static site built with React, TypeScript and Vite. There is no server, database or chart library.

```
JSON -> parse -> normalise -> resolve -> story -> page
```

```
data/filings.json     The example company, never edited
docs/ARCHITECTURE.md  How the code works, and where to look when something is wrong
src/
  pipeline/           Data code: text in, finished story out
    checks/           One file for each kind of problem
  components/         The page, section by section
    chart/            The two charts
  samples/            Difficult files to try
  styles/site.css     All styles
tests/                Data rules and page behaviour
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the design, the rules the code must keep, debugging and how to extend it.

## Problems in the data, and how each is handled

| Problem | Handling |
|---|---|
| 2023-24 accounts say ₹8.91 lakh, between ₹6.38 crore and ₹11.25 crore | Read as ₹8.91 crore. The correction and the filed value appear wherever the figure, or growth based on it, does |
| No accounts for 2020-21 | A gap, with no estimate. 2021-22 is compared with 2019-20, "two years earlier" |
| Loan repayment (June 2019) is dated before the loan (January 2020) | Both dates kept. We say we can't confirm the loan is cleared |
| 2021-22 accounts filed twice | The version marked "Revised" is used, and both are shown |
| Accounts use rupees, lakhs and crores | Converted to one unit, with the filed values still visible |
| S1081 listed twice, once dated `29/10/2019` | Counted once, with the date read as day/month |
| 2019-20 accounts filed in January, not October | Noted as later than usual, not called a breach |
| Annual returns missing for 6 of 9 years | Listed, with no shareholder numbers assumed |

These come from general rules, not special cases, so they apply to any file. When a rule isn't certain, the figure is flagged and left as filed.

## Assumptions

- Financial years run from April to March.
- Loans, share issues and board changes are placed by filing date, as no event date is given.
- Filing IDs only identify filings. Their order means nothing.
- The filings don't say why anything happened, so neither does the site.

## Empty, wrong or very long input

| Input | What happens |
|---|---|
| Empty, broken or not filings | A specific message, and the current story stays on screen. For broken JSON it gives the line |
| Some bad filings | They are skipped and listed with reasons, and the rest is shown |
| Missing unit, date or year | The filing is listed, but its figures aren't guessed |
| Many years or long text | The last 10 years show first and long text is shortened, with the rest one tap away |
| Over 2 MB or 5,000 filings | Declined, with the limit stated |
| Made to attack the page | Shown as harmless text, or cut short. See [Security](docs/ARCHITECTURE.md#security) |

The test cases at the top of the page show the main ones in one click.

### File format

```json
{
  "company": "Example Private Limited",
  "filings": [
    { "id": "A1", "form": "Accounts", "filed": "2024-10-30", "financial_year": "2023-24",
      "unit": "lakhs", "revenue": 120.5, "profit": 9.2 }
  ]
}
```

| Form | Fields it uses, besides `id` and `filed` |
|---|---|
| Accounts | `financial_year`, `unit`, `revenue`, `profit`, `note` |
| Annual return | `financial_year`, `shareholders` |
| Incorporation | `directors`, `capital_inr` |
| Share allotment | `shares`, `raised_inr` |
| Loan registered, Loan repaid | `lender`, `amount_inr` |
| Director joined, Director left | `name` |

Any other form is listed under its own name.

## Put it online

The live site runs on [Vercel](https://vercel.com), which publishes every push to `main`.

To host your own copy, import the repository there and deploy. No settings are needed: `vercel.json` covers the build and the security headers.

## Known limits

- It hasn't been tested on a physical phone, in Safari or Firefox, or with a screen reader.
- Stories can't be saved or shared by link.
