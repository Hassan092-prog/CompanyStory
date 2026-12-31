# Company Story

Turns a company's filings into a story a business owner can understand in a minute: what happened year by year, how revenue and profit changed, and which problems in the data the reader should know about.

The company in `data/filings.json` and all its figures are made up.

**Status:** planning is complete and the build is starting.

## Approach

- A static site (React, TypeScript, Vite) with no server or database
- Data steps: parse, validate, normalise, resolve, build the story
- Every corrected figure is shown with the value that was originally filed
- Uploaded files stay in the visitor's browser
