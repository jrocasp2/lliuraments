# T04 · Mark a delivery

Depends on: T01, T03

## Goal

The teacher clicks a pending cell, picks the submission date (today pre-filled) and saves; the cell becomes locked and read-only, showing Lliurat or Tard according to the practice due date, and the totals and percentages are recalculated.

## Context

- PLAN.md, feature 4; the `PUT /api/deliveries` row of "API"; the `409` rule in "API" and decision 1 (a filled cell is locked: a second `PUT` is rejected, and the only way out is unmarking, which is T05); "Data model" says a delivery is keyed by `(studentId, practiceId)` and dates are `YYYY-MM-DD`.
- T01 provides `createServer`, the read-only grid, `buildGrid`, `computeStatus`, `formatDate` and the cell rendering. T03 provides `isValidDate`; this task reuses it for the delivery date instead of duplicating the rule.
- T02 is not required: the teacher can mark cells for the students and practices already in the data or added by T02/T03.
- `data/lliuraments.json` is read and written through the API, never edited by hand here.

## Do not

- Do not add `DELETE /api/deliveries` or any unmark control; that is T05.
- Do not add student or practice routes, and do not change the `Alumnes` and `Pràctiques` sections.
- Do not allow editing the date of an already marked cell; a second `PUT` on the same pair must stay rejected.
- Do not change the shape of `buildGrid`'s result or the `Total` row.
- Do not add third-party packages, a build step or a date-picker library; use an `input` of type `date`.
- Do not modify `data/lliuraments.json`, `PLAN.md` or files under `tasks/`.

## Acceptance criteria

1. **Server.**
- `PUT /api/deliveries` with body `{ "studentId": 1, "practiceId": 2, "date": "YYYY-MM-DD" }` adds the delivery for that pair and answers `200` with the same full payload as `GET /api/data`, with the updated `deliveries`, `rows` and `practiceTotals`.
- `400` with `{ "error": "<message>" }` and the data unchanged: a missing, non-integer or non-positive `studentId` or `practiceId`; a missing or non-string `date`; a `date` that is not a real calendar date written `YYYY-MM-DD` (for example `18/12/2026` or `2026-02-30`); a body over 100 kB; malformed JSON.
- `404` with `{ "error": "<message>" }` when `studentId` or `practiceId` in the body does not match an existing student or practice.
- `409` with `{ "error": "<message>" }` and the data unchanged when the pair already has a delivery; this is the lock.
- This task adds no other route. `GET /api/data` keeps its current behaviour and every response keeps `Cache-Control: no-store`.

2. **Logic.** `webs/lliuraments.js` additionally exports:
- `toIsoDate(date)` → the local calendar date of a `Date` as `YYYY-MM-DD`, using the local year, month and day (never `toISOString`), so the page can pre-fill today without a UTC shift.
- `markDelivery(data, input)` → `{ ok: true, data }` with a new data object whose `deliveries` gains `{ studentId, practiceId, date }` and whose arrays are otherwise unchanged; or `{ ok: false, reason: "invalid" }` when the ids are not positive integers or the date fails `isValidDate`; `{ ok: false, reason: "missing" }` when no student or practice has that id; `{ ok: false, reason: "locked" }` when a delivery already exists for the pair. The input object is not mutated and the existing deliveries keep their order.
- `buildGrid` is unchanged; after `markDelivery`, it reports the new cell as `done` or `late`, updates the student's `done`/`late`/`pending` totals and the practice's `done`/`late`/`pending` and `percent`.
- The valid delivery date rule lives in one place, T03's `isValidDate`, and is reused here.

3. **Page.**
- Every `Pendent` cell with no delivery shows the badge `Pendent` and a text-only button `Marca`; pressing `Marca` replaces that cell's content with a form holding `label` `Data del lliurament`, an `input` of type `date` pre-filled with today's local date (`toIsoDate(new Date())`), and the text-only buttons `Desa` and `Cancel·la`.
- `Desa` calls `PUT /api/deliveries` with that row's `studentId`, that column's `practiceId` and the chosen `date`, then re-renders from the response without reloading the page; `Cancel·la` closes the form without a request and the cell shows `Pendent` and `Marca` again.
- An already marked cell, and every cell after a successful save, is read-only: it shows exactly one badge `Lliurat` or `Tard`, its date as `DD/MM/YYYY`, and no `Marca` button or date input.
- After a successful save the student's `Lliurats`, `Tards` and `Pendents` counts and the practice's `Total` percentage are recalculated from the response; a `date` on the due date shows `Lliurat` and a later `date` shows `Tard`.
- If the call fails, the page shows `No s'ha pogut desar el canvi. Torna-ho a provar.` and the cell keeps its previous state.
- No other control changes data; all data-driven text is inserted with `textContent`.

4. **Tests.** `npm test` passes, and the pure-logic and API tests listed under Tests cover `toIsoDate`, `markDelivery`, `PUT /api/deliveries`, the `400`, `404` and `409` cases and the locked cell.

## Tests

`npm test` (`node --test`) must pass. This task adds:
- `tests/lliuraments.test.mjs`: `toIsoDate` for a local date early and late in the day returning the same `YYYY-MM-DD` (no UTC shift); `markDelivery` adding a delivery to a pending pair; the same date as the due date producing `done` and a later date producing `late` in `buildGrid`; the saved cell changing the student's totals and the practice's `percent`; a second mark of the same pair returning `reason: "locked"` and leaving the data unchanged; an unknown student or practice id returning `reason: "missing"`; non-integer ids, a missing date and an invalid date (`2026-02-30`, `18/12/2026`) returning `reason: "invalid"`; the input object left unmutated and other deliveries kept in order.
- `tests/api.test.mjs`: `PUT /api/deliveries` happy path returning `200` with the full payload and the new delivery; `400` for missing ids, non-integer ids, a missing date, an invalid date, a body over 100 kB and malformed JSON, each leaving the file unchanged; `404` for an unknown student id and an unknown practice id; `409` for a second `PUT` on the same pair, leaving the file unchanged; `data/lliuraments.json` never touched.
