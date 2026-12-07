# T01 · Server and read-only grid

Depends on: —

## Goal

`npm start` serves the app on `http://localhost:3000` (or `PORT`) and shows the whole grid read-only: students down the side, practices across the top, each cell saying Lliurat, Tard or Pendent, rendered from `data/lliuraments.json`. Nothing is editable yet.

## Context

- PLAN.md, "The six features, in build order", feature 1; also "Folder structure", "Data model" and the `GET /api/data` row of "API".
- `data/lliuraments.json` already holds three practices, five students and eight deliveries. It is read, never edited.
- AGENTS.md fixes the shape: `server.js` at the root with `createServer(dataFile)`, web files only in `webs/`, pure logic in `webs/lliuraments.js` shared by page and server, Catalan UI, dates as `DD/MM/YYYY`, states Lliurat/Tard/Pendent, `textContent`.
- `npm test` is `node --test`. There is no build step and no dependency.

## Do not

- Do not add any API route other than `GET /api/data`, and do not make the grid editable.
- Do not add forms, inputs, or any control that changes data.
- Do not add third-party packages, a framework or a build step.
- Do not create files at the repository root besides `server.js`, and no web file outside `webs/`.
- Do not modify `data/lliuraments.json`, `PLAN.md` or files under `tasks/`.

## Acceptance criteria

1. **Server.** `server.js` is at the repository root, uses only Node built-in modules, and exports `createServer(dataFile)`, which returns a server without listening; executed directly it listens on `process.env.PORT` or `3000` with `data/lliuraments.json`.
- `GET /api/data` takes no body and answers `200` with `{ "students", "practices", "deliveries", "rows", "practiceTotals" }`: the three arrays exactly as stored, plus the derived values of criterion 2.
- Every response carries `Cache-Control: no-store`.
- If `dataFile` is missing, the request creates it with `{ "practices": [], "students": [], "deliveries": [] }` and answers `200` with empty arrays and an empty grid.
- Malformed JSON in the file answers `400` with `{ "error": "<message>" }` and leaves the file unchanged.
- Any other method and path, such as `POST /api/data` or `GET /api/nope`, answers `404` with `{ "error": "<message>" }`. This task creates no id, so there is no unknown-id case yet.
- Static files: `/` serves `webs/index.html`, an existing file under `webs/` is served from its name at the root (for example `/styles.css`), a missing one answers `404`, and a path escaping `webs/` (for example `/../package.json` or `/webs/../server.js`) answers `404` without serving anything outside `webs/`.
- The file is read on every request; the server keeps no in-memory copy and writes only the empty file described above.

2. **Logic.** `webs/lliuraments.js` is an ES module of pure functions — no DOM, no HTTP, no file access — exporting:
- `computeStatus(date, dueDate)` → `"pending"` when `date` is `null` or `undefined`, `"late"` when `date > dueDate`, `"done"` otherwise; equal dates are `"done"`.
- `daysLeft(dueDate, today)` → integer `dueDate − today` in whole days, `0` on the due date, negative when overdue, correct across month and year ends. Both arguments are `YYYY-MM-DD` strings and the result never shifts with the machine's time zone.
- `formatDate(isoDate)` → the same date as `DD/MM/YYYY` (`"2026-03-17"` → `"17/03/2026"`).
- `buildGrid(data, today)` → `{ rows, practiceTotals }` in file order. `rows` has one entry per student `{ studentId, name, group, cells, totals }`, where `cells` has one entry per practice `{ practiceId, status, date }` (`date` is the delivery date or `null`) and `totals` is `{ done, late, pending }` for that student. `practiceTotals` has one entry per practice `{ practiceId, done, late, pending, percent, daysLeft }`, where `percent` is `Math.round((done + late) / students × 100)`, an integer 0–100, and `0` with no students.

3. **Page.** `webs/index.html`, `webs/styles.css` and `webs/main.js` render the grid from `fetch("/api/data", { cache: "no-store" })`:
- `html` has `lang="ca"`; the page has `<h1>` `Lliuraments` and a `<h2>` `Graella` above the table.
- The header's corner cell reads `Alumne`; then one header cell per practice with its title from the data; then three headers exactly `Lliurats`, `Tards` and `Pendents`.
- One body row per student: a `th scope="row"` with the name and the group in small text, one cell per practice, then that student's counts under `Lliurats`, `Tards` and `Pendents`.
- Each cell shows exactly one badge, `Lliurat`, `Tard` or `Pendent`; a marked cell also shows its date as `DD/MM/YYYY` next to the badge (for example `10/11/2026`).
- The last row starts with a `th` `Total`; each practice cell there shows the percentage as `NN %` and the days left as `N dies`, `Avui` at zero, or `N dies de retard` (positive number) when the deadline has passed.
- Nothing is editable: there is no form, no input and no button, and no click changes data.
- While loading the page shows `Carregant les dades…`; if the request fails or does not return `200` it shows `No s'han pogut carregar les dades. Torna-ho a provar.`; with no students it shows `Encara no hi ha alumnes.`, with no practices `Encara no hi ha pràctiques.`
- All data-driven text is inserted with `textContent`.

4. **Tests.** `npm test` passes, and the pure-logic and API tests listed under Tests cover `computeStatus`, `daysLeft`, `formatDate`, `buildGrid`, `GET /api/data`, the error statuses and static serving.

## Tests

`npm test` (`node --test`) must pass. This task adds:
- `tests/lliuraments.test.mjs`: `computeStatus` (same day → `done`, next day → `late`, `null` → `pending`); `daysLeft` on the due date, across a month end and a year end, and negative when overdue; `formatDate`; `buildGrid` on a fixture of two students and two practices, checking every cell status and date, the per-student totals, and the per-practice `percent` (rounding) and `daysLeft`; `buildGrid` on empty arrays returning empty `rows` and `practiceTotals`; a student with no deliveries getting `pending` everywhere.
- `tests/api.test.mjs`: `createServer` on port 0 against a temporary copy of the data; `GET /api/data` returning `200`, the full payload and `Cache-Control: no-store`; `GET /api/nope` and `POST /api/data` returning `404` with `{ "error": ... }`; malformed JSON returning `400` with `{ "error": ... }` and leaving the file unchanged; a missing file created with the empty structure and returning `200`; `/../package.json` returning `404`; `/styles.css` served; the server closed at the end and `data/lliuraments.json` never touched.
