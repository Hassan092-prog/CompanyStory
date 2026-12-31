# Company Story

Turns one company's filings into a story a business owner can follow in about a minute: what happened each year, how revenue and profit changed, and which problems in the data matter.

The company in `data/filings.json` (Tarangini Packaging Private Limited) and all its figures are made up.

## Run it

```
npm install
npm run dev       # local site
npm test          # data rules and page behaviour
npm run build     # type-check, then build to dist/
```

It is a static site: React, TypeScript and Vite, with no server, database or chart library. On Vercel, import the repository and deploy; `vercel.json` sets the security headers.

## How it works

```
JSON -> parse -> normalise -> resolve -> story -> page
```

| File in `src/pipeline` | Job |
|---|---|
| `parse.ts` | Size limits, empty and broken files, overall shape |
| `normalise.ts` | One format for dates, years, units and numbers; skips unusable filings |
| `resolve.ts` | Duplicates, revisions, unit errors, gaps, loans; records every problem |
| `story.ts` | Headline, sentences and key numbers |

The page is generated entirely from the result. Nothing is written specifically for Tarangini, and uploaded files take the same path. They are read in the browser and never sent anywhere.

## Problems in the data, and how each is handled

| Problem | Handling |
|---|---|
| 2023-24 accounts say ₹8.91 lakh, between ₹6.38 crore and ₹11.25 crore | Read as ₹8.91 crore. The correction and the filed value appear wherever the figure or growth based on it does |
| No accounts for 2020-21 | A gap, with no estimate. 2021-22 is compared with 2019-20, "two years earlier" |
| Loan repayment (June 2019) is dated before the loan (January 2020) | Both dates kept. We say we can't confirm the loan is cleared |
| 2021-22 accounts filed twice | The version marked "Revised" is used, and both are shown |
| Accounts use rupees, lakhs and crores | Converted to one unit; filed values stay visible |
| S1081 listed twice, once dated `29/10/2019` | Counted once, date read as day/month |
| 2019-20 accounts filed in January, not October | Noted as later than usual, not called a breach |
| Annual returns missing for 6 of 9 years | Listed; no shareholder numbers assumed |

A unit is corrected only when the years on both sides disagree with it, agree with each other, and another unit fits. Anything less certain is flagged and left as filed.

## Assumptions

- Financial years run from April to March.
- Loans, share issues and board changes are placed by filing date, as no event date is given.
- Filing IDs identify filings. Their order means nothing.
- The filings don't say why anything happened, so neither does the site.

## Empty, wrong or very long input

- **Empty, broken or unrecognised files** get a specific message, and the current story stays on screen.
- **Some bad filings:** they are skipped and listed with reasons; the rest is shown.
- **Long files:** the last 10 years show first, long text is shortened, and the full version is one tap away. The limit is 2 MB or 5,000 filings.

The "Try your own file" section has a sample for each case.
