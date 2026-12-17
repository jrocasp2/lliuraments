# T07 · Filter students by name

Depends on: T02, T03, T04, T05

## Goal

The teacher types text into a filter field above the grid and sees only the student rows whose name contains that text, case-insensitively, without reloading the page or changing any saved data.

## Context

- GitHub issue #1: "Filtrar la taula d'alumnes pel nom" (Catalan). The filter is a view-only, client-side feature of the grid.
- AGENTS.md rules: every feature is visible and usable on the page, user-visible text is Catalan, data-driven text is inserted with `textContent`, and a failed request shows a visible Catalan message.
- T01 provides `buildGrid` and the table; T02–T05 provide the student, practice and delivery controls that re-render the grid from a server response. This task adds the pure filtering function to `webs/lliuraments.js`, its tests to `tests/lliuraments.test.mjs`, and the filter control and rendering to the page.
- Filtering never calls the API, never writes data and never changes `data/lliuraments.json`.

## Do not

- Do not add or change API routes, request bodies, status codes or server validation; `server.js` is unchanged.
- Do not change the data model or the shape of `buildGrid`'s result, and do not store the filter in `data/lliuraments.json`.
- Do not add filters for group or practice, sorting, fuzzy matching or accent folding.
- Do not change the existing Catalan labels, buttons, confirmations or messages.
- Do not add third-party packages, a framework or a build step.
- Do not modify `data/lliuraments.json`, `PLAN.md` or files under `tasks/`.

## Acceptance criteria

1. **Server.** This task adds no API route, request body or validation:
- `GET /api/data` and the student, practice and delivery routes keep their methods, bodies, `200` payloads and `400`/`404`/`409` errors exactly as they are.
- Every response keeps `Cache-Control: no-store`; nothing in this task changes how the server reads, writes or validates the data file.

2. **Logic.** `webs/lliuraments.js` additionally exports:
- `filterStudentRows(rows, query)` → a new array containing only the rows whose `name` contains the trimmed `query`, compared case-insensitively after lowercasing both the trimmed `name` and the trimmed `query`, preserving the original row order.
- A missing, non-string or blank `query` returns a new array with every row; a query that matches no row returns `[]`; a non-array `rows` returns `[]`.
- The input array and its row objects are not mutated, and each returned row keeps its `studentId`, `name`, `group`, `cells` and `totals` unchanged.
- `buildGrid` and every other existing export keep their current names, parameters and results.

3. **Page.**
- The `Graella` section shows a filter field above the grid with a `label` whose text is `Filtra per nom`, associated with an `input` of type `search` (or `text`); the field is focusable and usable with the keyboard.
- Typing in the field filters the table immediately on each `input` event, without reloading the page, using `filterStudentRows` on the grid rows; only matching student rows are rendered, and their statuses, dates and `Lliurats`, `Tards` and `Pendents` totals stay correct.
- Clearing the field shows all students again.
- When there are students but no row matches the filter, the page shows exactly `No hi ha cap alumne que coincideixi amb el filtre.` instead of a table with no student rows. With no students at all it keeps `Encara no hi ha alumnes.`, and with no practices it keeps `Encara no hi ha pràctiques.`.
- When a delivery is marked or unmarked, or a student or practice is added, edited or deleted, the grid re-renders from the API response while keeping the current filter text and showing the matching rows (or the no-match message) for the new data.
- Filtering makes no request to the server and does not change any count or total: the `Total` footer and the per-practice totals still reflect all the data in the payload, and only the visible student rows change.
- All data-driven text is inserted with `textContent`.

4. **Tests.** `npm test` passes, and the pure-logic tests listed under Tests cover `filterStudentRows`.

## Tests

`npm test` (`node --test`) must pass. This task adds:
- `tests/lliuraments.test.mjs`: `filterStudentRows` returning all rows in a new array for an empty, whitespace-only or non-string query; substring matching in the middle of a name; case-insensitive matching; trimming of the query; no match returning `[]`; original order preserved; non-array `rows` returning `[]`; the input array and row objects left unmutated; rows produced by `buildGrid` keeping their `cells` and `totals` unchanged when filtered.
- `tests/api.test.mjs`: no new test, because the API is unchanged; the existing API tests must still pass and `data/lliuraments.json` is never touched.
