# T03 · Practices

Depends on: T01

## Goal

The teacher adds, renames and deletes practices and changes a due date, and the new column appears with its percentage and days-left countdown recalculated.

## Context

- PLAN.md, feature 3; the `POST`, `PUT` and `DELETE` rows for `/api/practices` in "API"; decision 2 (deleting a practice also deletes its deliveries); "Data model" says `id = max(existing ids) + 1` and dates are `YYYY-MM-DD`.
- T01 already provides `createServer`, the read-only grid, `buildGrid`, `daysLeft` and `formatDate`. This task adds the practice routes, the practice logic and the practice controls only.
- `data/lliuraments.json` is read and written through the API, never edited by hand here.

## Do not

- Do not add student routes or student controls, and do not change the `Alumnes` section.
- Do not add any way to mark or unmark a delivery; those are features 4 and 5.
- Do not move the days-left count out of the `Total` row or change the shape of `buildGrid`'s result.
- Do not add third-party packages or a build step, and do not add a date picker library.
- Do not modify `data/lliuraments.json`, `PLAN.md` or files under `tasks/`.

## Acceptance criteria

1. **Server.**
- `POST /api/practices` with body `{ "title": "...", "dueDate": "YYYY-MM-DD" }` adds the practice with `id` = `max(existing practice ids) + 1` (`1` when there are none), trims `title`, and answers `200` with the same full payload as `GET /api/data`.
- `PUT /api/practices/:id` with body `{ "title": "...", "dueDate": "YYYY-MM-DD" }` updates that practice, keeps its `id` and its deliveries, and answers `200` with the same full payload.
- `DELETE /api/practices/:id` takes no body, removes the practice and every delivery whose `practiceId` is that id, and answers `200` with the same full payload.
- `400` with `{ "error": "<message>" }` and the data unchanged: a missing, non-string or blank `title`; a `title` that trims to an existing practice's title, compared case-insensitively; a `dueDate` that is not a real calendar date written `YYYY-MM-DD` (for example `18/12/2026`, `2026-02-30` or a missing field); a body over 100 kB; malformed JSON.
- `404` with `{ "error": "<message>" }` for `PUT` and `DELETE` on an id that does not exist, including a non-numeric id such as `/api/practices/abc`.

2. **Logic.** `webs/lliuraments.js` additionally exports:
- `isValidDate(isoDate)` → `true` only for a real calendar date written `YYYY-MM-DD`, `false` for anything else (`"2026-02-30"`, `"18/12/2026"`, `""`, non-strings).
- `addPractice(data, input)` → `{ ok: true, data }` with a new data object and the input left unmutated, or `{ ok: false, reason: "invalid" }` when the title is blank, duplicates another practice's title, or the due date is invalid.
- `updatePractice(data, id, input)` → `{ ok: true, data }`; `{ ok: false, reason: "missing" }` when no practice has that id; `{ ok: false, reason: "invalid" }` under the same title and due-date rules, ignoring the practice being edited.
- `deletePractice(data, id)` → `{ ok: true, data }` without the practice and without that practice's deliveries, or `{ ok: false, reason: "missing" }` for an unknown id.
- In all three, `title` is trimmed, `id` is a number that is never reused, and the title and date rules each live in one place. `buildGrid` is unchanged, so a new due date immediately changes `status`, `percent` and `daysLeft`.

3. **Page.**
- At the end of the page, a section with `<h2>` `Pràctiques` and a form: `label` `Títol` (text), `label` `Data de lliurament` (input of type `date`), button `Afegeix pràctica`. Submitting calls `POST /api/practices` and re-renders from the response without reloading the page.
- Each practice header cell (`th scope="col"`) shows the title, its due date as `DD/MM/YYYY` in small text, and the text-only buttons `Edita` and `Elimina`.
- `Edita` replaces that small line with a form holding `label`s `Títol` and `Data de lliurament` and the buttons `Desa` and `Cancel·la`; `Desa` calls `PUT /api/practices/:id` and `Cancel·la` closes the form without a request.
- `Elimina` asks for confirmation with exactly `Vols eliminar aquesta pràctica i tots els seus lliuraments?` and, when accepted, calls `DELETE /api/practices/:id`.
- After each successful call the column is added, renamed, removed or updated, and the `Total` row shows the recalculated `NN %` and days left; cells whose due date changed show the new `Lliurat` or `Tard` badge.
- If a call fails, the page shows `No s'ha pogut desar el canvi. Torna-ho a provar.` and the grid keeps the previous values.
- With no practices the page shows `Encara no hi ha pràctiques.`; data-driven text is inserted with `textContent`.

4. **Tests.** `npm test` passes, and the pure-logic and API tests listed under Tests cover the practice functions, the three practice routes, the `400` and `404` cases and the cascade delete.

## Tests

`npm test` (`node --test`) must pass. This task adds:
- `tests/lliuraments.test.mjs`: `isValidDate` for a valid date, a non-existent day (`2026-02-30`), a wrong format and a leap day; `addPractice` on an empty list assigning `id` `1` and on an existing list assigning `max + 1`; trimming of the title; blank title, duplicate title and invalid due date each returning `reason: "invalid"`; `updatePractice` changing title and due date and returning `"missing"` / `"invalid"` correctly; a due-date change flipping a cell from `late` to `done` in `buildGrid`; `deletePractice` removing the practice and only its deliveries; the input left unmutated.
- `tests/api.test.mjs`: `POST`, `PUT` and `DELETE` happy paths returning `200` with the full payload; `400` for a blank title, a duplicate title, an invalid due date, a body over 100 kB and malformed JSON, each leaving the file unchanged; `404` for an unknown id and for `/api/practices/abc`; a delete that leaves no orphan delivery; `data/lliuraments.json` never touched.
