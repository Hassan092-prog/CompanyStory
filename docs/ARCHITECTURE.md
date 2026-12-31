# Architecture

How Company Story works inside, why it is built this way, and where to look when something is wrong. For what it does and how to run it, see the [README](../README.md).

## Overview

It is a static site. There is no server, database or account, and everything runs in the visitor's browser. The code has two halves:

- **Data code** (`src/pipeline`): turns text into a finished story. It knows nothing about React.
- **Page** (`src/App.tsx`, `src/components`): shows that story. It makes no decisions about the data.

```mermaid
flowchart LR
  A[Bundled example] --> P
  B[File, pasted text or sample] --> P
  subgraph pipeline [src/pipeline]
    P[1. parse] --> N[2. normalise] --> R[3. resolve] --> S[4. story]
  end
  S --> V[Page]
  P -. error .-> E[Message beside the upload box]
```

`loadStory(text)` in `src/pipeline/index.ts` is the only way in. It returns either `{ ok: true, story }` or `{ ok: false, error }`, and never throws. The bundled example takes the same path as an uploaded file, so it gets no special treatment.

## The four steps

| Step | File | In | Out |
|---|---|---|---|
| 1. Parse | `parse.ts`, `jsonMistake.ts` | Text | A list of raw records, or an error for the reader |
| 2. Normalise | `normalise.ts`, `read.ts` | One raw record | A clean `Filing`, or `Skipped` with a reason |
| 3. Resolve | `resolve.ts`, `checks/` | All filings | Filings without copies, one set of accounts per year, and a list of problems |
| 4. Story | `story.ts`, `years.ts`, `sentences.ts` | The resolved filings | A `Story`: everything the page shows |

`format.ts` (money, dates, lists) and `corrections.ts` (the wording of correction notes) are shared helpers. `types.ts` defines every shape passed between steps.

### The checks

Each file in `checks/` looks for one kind of problem and adds what it finds to a shared list. The "What we found in the data" section is drawn from that list, so it always matches what the code did.

| File | Finds | Limits it uses |
|---|---|---|
| `duplicates.ts` | The same filing listed more than once | Everything must match, after reading the date |
| `versions.ts` | Several sets of accounts for one year | Latest revised version, otherwise the latest filed |
| `units.ts` | Figures filed in the wrong unit, and unexplained jumps | See below |
| `gaps.ts` | Years with no accounts or no annual return | Only between the first and last accounts |
| `loans.ts` | Repayments dated before their loan, or with no loan | Matched on lender and amount |
| `timing.ts` | Accounts dated before year end, or later than usual | 60 days past the company's own median, with at least 3 years |
| `fields.ts` | Missing units, years, dates or figures, and shared IDs | – |

**Order matters for the first three:** remove copies, choose one version per year, then compare years. The rest are independent.

### When a unit is corrected

All of these must be true. The limits are constants at the top of `units.ts`.

1. There are accounts on both sides, at most 2 years away.
2. Revenue is more than 20 times larger or smaller than both neighbours.
3. The neighbours are within 5 times of each other.
4. Rupees, lakhs or crores would bring it to within 3 times of the neighbours' range.

Otherwise the figure stays as filed. A change of 50 times or more that can't be corrected is flagged.

## Rules the code must keep

1. **A corrected figure is never shown without saying so.** `Money.correction` carries the filed value, and `Growth.basedOn` does the same for growth measured from a corrected year. Any component showing either must render `<CorrectionNote>` beside it. `tests/page.test.tsx` fails if one doesn't.
2. **Missing data stays missing.** No estimates, and no line drawn across a gap.
3. **IDs only identify filings.** Their order says nothing about dates. Events are sorted by filing date.
4. **No reasons are given,** because the filings don't state any.
5. **Text from a file is only ever shown as text,** never as HTML.

## The page

`App.tsx` holds the only shared state: the current story, the file name (`null` for the example) and the last error. A failed file sets the error and leaves the story alone. A new story changes a React `key`, which closes open panels and resets the selected year. The page then scrolls to the new story.

| Component | Shows |
|---|---|
| `TryYourOwn` | At the top of the page: choose, drop, paste, test cases and error messages |
| `Summary` | The story's headline, summary, key numbers |
| `chart/Chart` | Both charts, using `YearColumn`, `Readout` (selected year) and `FiguresTable` |
| `Timeline` | Each year's story and the filings behind it |
| `Problems` | Skipped filings, problems and limits |
| `ErrorBoundary` | A message in place of a story that can't be drawn |
| `Notes` | `CorrectionNote`, `LongText` ("Show more") and `Years` (keeps 2019-20 on one line) |

**Charts** are ordinary elements sized by CSS. `chart/scale.ts` works out each bar as a share from 0 to 1, and passes it to `site.css` as `--share`. They resize and print without any script, so there is no chart library.

**Layout** is phone first, with changes at 640, 720 and 960px. All styles are in `src/styles/site.css`, in page order.

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| No server | Free to host, and files stay private | No saved stories or shareable links |
| Sentences from templates, not AI | Free, instant, testable and can't invent facts | Plainer writing |
| Correct the 2023-24 unit, visibly | Showing a 99% collapse would mislead | It is our reading, so the page says to check the original |
| Limits of 2 MB and 5,000 filings | Keeps phones responsive | Larger files are declined |

## Security

There is no server code, login, database, cookie or key, so there is nothing of that kind to attack. What remains is a harmful file that someone is persuaded to open, or harmful code reaching the site itself.

**Files are treated as hostile:**

| Attack | Defence |
|---|---|
| HTML or scripts in a value | Shown as text by React. The code never uses `innerHTML` |
| Words built into JavaScript, such as `constructor` | `lookup` in `read.ts` only finds words that are in our tables. Use it for any table searched with text from a file |
| Invisible or text-reversing characters that disguise a name | Removed by `clean` in `read.ts`, for values and file names |
| Files made to freeze the page | Limits on file size, filings, fields drawn (40 for each filing) and how much of a name is examined |
| Extremely deep nesting | That field says it can't be shown, and the rest is kept |
| Anything we missed | `loadStory` returns an error, and `ErrorBoundary` shows a message instead of a blank page |

**Headers** are in `vercel.json`, and `npm run preview` sends the same ones, so problems show up before going live:

| Header | Effect |
|---|---|
| `Content-Security-Policy` | Only the site's own scripts and styles run, turning text into HTML is blocked, and the page can't contact other sites, so an opened file can't be sent elsewhere |
| `frame-ancestors`, `X-Frame-Options` | Other sites can't put this one in a frame to trick clicks |
| `Permissions-Policy` | No camera, microphone, location, payment or USB |
| `Cross-Origin-*`, `nosniff`, `Referrer-Policy` | Keep the site separate from others, and share less with them |

The policy also blocks inline styles in HTML. React's `style` prop still works, because it sets styles from script. Adding an outside font, script or analytics tool means changing the policy on purpose.

**Dependencies:** run `npm audit` now and then. Only React and the font reach visitors, and `package-lock.json` fixes the exact contents of every package.

## Finding a problem

| Symptom | Start here |
|---|---|
| A number is wrong | "See filings" on that year for the filed value, then `normalise.ts` (units), then `checks/units.ts` and `checks/versions.ts` |
| A sentence or title is wrong | `sentences.ts` for a year, `story.ts` for the headline |
| An event is in the wrong year | `placeInYears` in `years.ts` |
| A problem is missing or shouldn't be there | The matching file in `checks/` |
| Problems are in the wrong order | `DISPLAY_ORDER` in `resolve.ts` |
| A filing is missing | The skipped list on the page, then `normalise.ts` |
| A file is refused | `parse.ts` |
| "Something in it isn't what we expected" | A bug. The browser console has the error |
| A bar is the wrong height | `chart/scale.ts`, then "Chart" in `site.css` |

To see everything the data code produced, add this to a test and run `npx vitest run --silent=false`:

```ts
console.dir(loadStory(text), { depth: null })
```

## Making changes

**Add a type of filing:** add it to `Kind` in `types.ts` and `KINDS` in `normalise.ts`, read any new fields there, then write its sentence in `eventSentences`. Until then it appears as "Also filed: …".

**Add a check:** create a file in `checks/` that adds to `problems`, call it from `resolve.ts`, and add a test. Use `major` only if it changes the story. To control where it appears, add the start of its key to `DISPLAY_ORDER`.

**Change the example company:** replace `data/filings.json`. The tests for the eight known problems, and the name in the "Back to Tarangini Packaging" button, will need updating too.

## Tests

- `tests/pipeline.test.ts`: the eight known problems, the general rules, and empty, wrong, very long and hostile input.
- `tests/page.test.tsx`: the page as a visitor uses it, including the correction rule.
