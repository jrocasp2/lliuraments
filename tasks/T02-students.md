# T02 · Students

Depends on: T01

## Goal

The teacher adds, renames (name and group) and deletes students, and the grid re-renders immediately with the new row and its recalculated totals.

## Context

- PLAN.md, feature 2; the `POST`, `PUT` and `DELETE` rows for `/api/students` in "API"; decision 2 (deleting a student also deletes their deliveries); "Data model" says `id = max(existing ids) + 1` and `group` is free text.
- T01 already provides `createServer`, the read-only grid and `buildGrid`. This task adds the student routes, the student logic and the student controls only.
- `data/lliuraments.json` is read and written through the API, never edited by hand here.

## Do not

- Do not add practice routes or practice controls; that is T03.
- Do not add any way to mark or unmark a delivery; those are features 4 and 5.
- Do not change the shape of `buildGrid`'s result or the read-only rendering of the cells.
- Do not add third-party packages or a build step.
- Do not modify `data/lliuraments.json`, `PLAN.md` or files under `tasks/`.

## Acceptance criteria

1. **Server.**
- `POST /api/students` with body `{ "name": "...", "group": "..." }` adds the student with `id` = `max(existing student ids) + 1` (`1` when there are none), trims both fields, stores a missing or empty group as `""`, and answers `200` with the same full payload as `GET /api/data`.
- `PUT /api/students/:id` with body `{ "name": "...", "group": "..." }` updates that student, keeps its `id` and its deliveries, and answers `200` with the same full payload.
- `DELETE /api/students/:id` takes no body, removes the student and every delivery whose `studentId` is that id, and answers `200` with the same full payload.
- `400` with `{ "error": "<message>" }` and the data unchanged: a missing, non-string or blank `name`; a `name` that trims to an existing student's name, compared case-insensitively; a body over 100 kB; malformed JSON.
- `404` with `{ "error": "<message>" }` for `PUT` and `DELETE` on an id that does not exist, including a non-numeric id such as `/api/students/abc`.

2. **Logic.** `webs/lliuraments.js` additionally exports:
- `addStudent(data, input)` → `{ ok: true, data }` with a new data object and the input left unmutated, or `{ ok: false, reason: "invalid" }` when the name is blank or duplicates another student's name.
- `updateStudent(data, id, input)` → `{ ok: true, data }`; `{ ok: false, reason: "missing" }` when no student has that id; `{ ok: false, reason: "invalid" }` under the same name rules, ignoring the student being edited.
- `deleteStudent(data, id)` → `{ ok: true, data }` without the student and without that student's deliveries, or `{ ok: false, reason: "missing" }` for an unknown id.
- In all three, `name` and `group` are trimmed, `id` is a number that is never reused, and the valid-name rule lives in one place used by both add and update. `buildGrid` is unchanged.

3. **Page.**
- After the table, a section with `<h2>` `Alumnes` and a form: `label` `Nom` (text), `label` `Grup` (text), button `Afegeix alumne`. Submitting calls `POST /api/students` and re-renders from the response without reloading the page.
- Each student row shows the text-only buttons `Edita` and `Elimina` next to the name.
- `Edita` turns that row into a form with `label`s `Nom` and `Grup` and the buttons `Desa` and `Cancel·la`; `Desa` calls `PUT /api/students/:id` and `Cancel·la` closes the form without a request.
- `Elimina` asks for confirmation with exactly `Vols eliminar aquest alumne i tots els seus lliuraments?` and, when accepted, calls `DELETE /api/students/:id`.
- After each successful call the grid shows the new, renamed or removed row and its recalculated `Lliurats`, `Tards`, `Pendents` counts and the per-practice `Total` row.
- If a call fails, the page shows `No s'ha pogut desar el canvi. Torna-ho a provar.` and the grid keeps the previous values.
- With no students the page shows `Encara no hi ha alumnes.`; data-driven text is inserted with `textContent`.

4. **Tests.** `npm test` passes, and the pure-logic and API tests listed under Tests cover the student functions, the three student routes, the `400` and `404` cases and the cascade delete.

## Tests

`npm test` (`node --test`) must pass. This task adds:
- `tests/lliuraments.test.mjs`: `addStudent` on an empty list assigning `id` `1` and on an existing list assigning `max + 1`; trimming of `name` and `group`; blank name and case-insensitive duplicate name returning `reason: "invalid"`; `updateStudent` changing name and group while keeping id and deliveries, returning `"missing"` for an unknown id and `"invalid"` for a duplicate that is not itself; `deleteStudent` removing the student and only that student's deliveries; every function leaving the input object unmutated.
- `tests/api.test.mjs`: `POST`, `PUT` and `DELETE` happy paths returning `200` with the full payload; `400` for a blank name, a duplicate name, a body over 100 kB and malformed JSON, each leaving the file unchanged; `404` for an unknown id and for `/api/students/abc`; a delete that leaves no orphan delivery; `data/lliuraments.json` never touched.
