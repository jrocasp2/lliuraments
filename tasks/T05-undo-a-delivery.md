# T05 · Undo a delivery

Depends on: T04

## Goal

The teacher presses `Desmarca` on a locked cell, confirms in a dialog, and the cell goes back to `Pendent`, with the student counts and the practice percentage recalculated everywhere.

## Context

- PLAN.md, feature 5; the `DELETE /api/deliveries` row of "API"; decision 1 (unmarking is the only way out of a locked cell); "Data model" says a delivery is keyed by `(studentId, practiceId)` and its absence means pending.
- T04 provides the locked-cell rendering, the `Marca` flow, `toIsoDate` and `markDelivery`. This task adds only the unmark route, the unmark logic and the `Desmarca` control.
- `data/lliuraments.json` is read and written through the API, never edited by hand here.

## Do not

- Do not add or change student, practice or mark routes, and do not change the `Marca` flow.
- Do not allow editing the date of a marked cell; after unmarking, the cell is pending and is marked again through T04's `Marca`.
- Do not change the shape of `buildGrid`'s result or the `Total` row.
- Do not add third-party packages or a build step.
- Do not modify `data/lliuraments.json`, `PLAN.md` or files under `tasks/`.

## Acceptance criteria

1. **Server.**
- `DELETE /api/deliveries` with body `{ "studentId": 1, "practiceId": 2 }` removes that delivery and answers `200` with the same full payload as `GET /api/data`, with the updated `deliveries`, `rows` and `practiceTotals`.
- `400` with `{ "error": "<message>" }` and the data unchanged: a missing, non-integer or non-positive `studentId` or `practiceId`; a body over 100 kB; malformed JSON.
- `404` with `{ "error": "<message>" }` when `studentId` or `practiceId` does not exist, or when the pair has no delivery to remove.
- This task adds no other route. `PUT /api/deliveries` keeps returning `409` on a filled cell, `GET /api/data` is unchanged, and every response keeps `Cache-Control: no-store`.

2. **Logic.** `webs/lliuraments.js` additionally exports:
- `unmarkDelivery(data, input)` → `{ ok: true, data }` with a new data object whose `deliveries` no longer contains that pair and whose other arrays and deliveries keep their order and values; `{ ok: false, reason: "invalid" }` when the ids are not positive integers; `{ ok: false, reason: "missing" }` when no student or practice has that id, or when the pair has no delivery. The input object is not mutated.
- `markDelivery`, `buildGrid` and the other existing exports are unchanged; after `unmarkDelivery`, `buildGrid` reports the cell as `pending`, updates the student's `done`/`late`/`pending` totals and the practice's `done`/`late`/`pending` and `percent`.

3. **Page.**
- Every marked (`Lliurat` or `Tard`) cell shows its badge, its date as `DD/MM/YYYY` and a text-only button `Desmarca`; a pending cell shows `Pendent` and T04's `Marca` button and no `Desmarca`.
- Pressing `Desmarca` asks for confirmation with exactly `Vols desmarcar aquest lliurament?`; accepting calls `DELETE /api/deliveries` with that row's `studentId` and that column's `practiceId` and re-renders from the response without reloading the page; cancelling makes no request and leaves the cell unchanged.
- After a successful call the cell shows `Pendent` and `Marca`, and the student's `Lliurats`, `Tards` and `Pendents` counts and the practice's `Total` percentage are recalculated from the response.
- If the call fails, the page shows `No s'ha pogut desar el canvi. Torna-ho a provar.` and the cell keeps its previous marked state.
- No other control changes data; all data-driven text is inserted with `textContent`.

4. **Tests.** `npm test` passes, and the pure-logic and API tests listed under Tests cover `unmarkDelivery`, `DELETE /api/deliveries`, the `400` and `404` cases and the recalculated totals.

## Tests

`npm test` (`node --test`) must pass. This task adds:
- `tests/lliuraments.test.mjs`: `unmarkDelivery` removing a marked delivery and keeping every other delivery and every student and practice; the unmarked pair returning to `pending` in `buildGrid` with the student's totals and the practice's `percent` recalculated; an unknown student id, an unknown practice id and an already pending pair each returning `reason: "missing"`; non-integer and missing ids returning `reason: "invalid"`; the input object left unmutated.
- `tests/api.test.mjs`: `DELETE /api/deliveries` happy path returning `200` with the full payload and no delivery for the pair; `400` for missing ids, non-integer ids, a body over 100 kB and malformed JSON, each leaving the file unchanged; `404` for an unknown student id, an unknown practice id and an already pending pair; `data/lliuraments.json` never touched.
