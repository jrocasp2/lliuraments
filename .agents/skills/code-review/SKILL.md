---
name: code-review
description: Reviews changes in this dependency-free app built with HTML, CSS, JavaScript and a Node server. Use it whenever a task's changes must be validated before the task can be marked done.
---

# Code review

Review the current task's changes in this order. Do not skip a step, and do not stop at the first pass: a later step can reveal a problem the earlier ones missed.

## 1. Acceptance criteria

Open the current task in `tasks/` and check every acceptance criterion one by one. For each one, say explicitly whether it is met and point to the code or behaviour that proves it. Do not accept a criterion just because the tests pass. A task that adds functionality must make that functionality visible and usable on the page, not only present in tests.

## 2. No regressions

Confirm that existing functionality still works. Read the surrounding code, not just the diff, and look for broken imports, changed public behaviour, orphaned references, and side effects on other features.

## 3. Data comes from the API only

The page must obtain data with `fetch` against `GET /api/data` using `cache: "no-store"`, and must save every change by calling the API. It must never read `data/lliuraments.json` directly, and it must not hardcode any data in the code or HTML: no seed lists, no sample students, practices, or deliveries. Everything shown must come from a server response.

After each change, the page must re-render from the server's response without reloading. If the server does not respond or returns an error, the page must show a visible Catalan message instead of staying blank.

## 4. Server validation and safety

- `server.js` exports `createServer(dataFile)` and returns the server without making it listen. It listens only when run directly, on `process.env.PORT` or 3000, with `data/lliuraments.json`.
- It reads the data file on every request and writes on every change through a temporary file followed by a rename. It keeps no in-memory copy.
- Every successful write returns `200` with the full updated data.
- Invalid data or malformed JSON returns `400`; an unknown route or id returns `404`.
- Every error response has the body `{ "error": "message" }` and leaves the data unchanged.
- Bodies larger than 100 kB are rejected.
- It never serves a file from outside `webs/`, and path traversal cannot escape that directory.
- It uses only Node built-in modules.

## 5. Safe text insertion

Any text that comes from the data must be inserted into the page with `textContent`, never with `innerHTML`. Search the changed files for `innerHTML` and flag any use that touches user or data-driven content.

## 6. Design and user-facing text

The page must comply with the `project-design` skill. Check the structural, styling, table, state, density, control, accessibility, mobile, responsive, and message rules described there.

Additionally:

- All text the user sees is in Catalan.
- Delivery states always read Lliurat, Tard and Pendent.
- Dates on the page are shown as `DD/MM/YYYY` (for example `05/03/2026`), even though the JSON uses `YYYY-MM-DD`.

## 7. Project shape and tests

- `server.js` is at the repository root. Web files exist only in `webs/`: `index.html`, `styles.css`, `main.js` and `lliuraments.js`. No web file is at the root.
- Application logic lives in `webs/lliuraments.js` as pure functions in an ES module imported by both `webs/main.js` and `server.js`. DOM code stays in `main.js`; HTTP and file code stays in `server.js`.
- Pure-logic tests are in `tests/lliuraments.test.mjs` and use `node:test` and `node:assert`.
- API tests are in `tests/api.test.mjs`: they start `createServer` on port 0 against a temporary copy of the data, make requests with `fetch`, and close the server at the end.
- No test modifies `data/lliuraments.json`.
- `npm test` passes. Include its full output in the report. A task is not done while any test fails.

## 8. Simplicity

The code must be simple and readable. Flag dead code, unused variables or functions, leftover debug output such as `console.log`, and needless complexity.

## Style of fixes

Avoid large refactorings. Prefer small, concrete corrections that fix the actual problem and leave the rest of the code alone. Report findings; do not edit files.
