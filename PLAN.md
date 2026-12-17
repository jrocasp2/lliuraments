# Lliuraments — Plan

## Objective

**Lliuraments** is a single-user web app a teacher runs on their own machine to keep track of lab/project submissions ("pràctiques") for a class group. It shows one grid: a row per student, a column per practice, each cell saying *done on time / done late / pending*. The teacher marks a submission by entering its date, edits students and practices, and always sees the totals — how many submissions each student has, and per practice the completion rate and days left until the deadline. No login, no accounts, no build step, no third-party dependencies.

## Folder structure

```
lliuraments/
├── server.js              # HTTP server and JSON API; exports createServer(dataFile)
├── package.json           # "type": "module", scripts: start / test, no dependencies
├── webs/                  # the whole front end
│   ├── index.html         # the page
│   ├── styles.css         # all styles
│   ├── main.js            # fetch + render + event handlers only
│   └── lliuraments.js     # pure application logic, shared by the page and the server
├── tests/                 # node:test files, run with `npm test`
│   ├── lliuraments.test.mjs
│   └── api.test.mjs
└── data/
    └── lliuraments.json   # the teacher's data (created on first run)
```

`server.js` serves `webs/` at `/` and the JSON API under `/api`. `webs/main.js` imports the pure logic from `webs/lliuraments.js`, and `server.js` imports the same module, so there is no duplicated rule set.

## Data model

`data/lliuraments.json`, one JSON object, written atomically (temp file + rename) and re-read on every request so an external edit is never lost:

```json
{
  "practices": [{ "id": 1, "title": "Listes", "dueDate": "2026-03-15" }],
  "students":  [{ "id": 1, "name": "Aitana Ruiz", "group": "2SMIR" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-03-17" }]
}
```

- `id` is an integer, assigned as `max(existing ids) + 1`, never reused while the file is edited by hand.
- Dates are `YYYY-MM-DD` local dates, never `Date.toISOString()` (UTC shifts the day).
- A delivery is keyed by the pair `(studentId, practiceId)`; its absence means *pending*.
- Derived, never stored: `status` (`done` / `late` / `pending`), `isLate` (`date > dueDate`), `daysLeft` (`dueDate − today`, negative when overdue), per-student `done/late/pending` counts, per-practice `percent` and `daysLeft`.

## API

All under `/api`, JSON in and out, `Cache-Control: no-store` on every response (a stale grid on a shared classroom browser is the one bug that would actually annoy you).

| Method + path | Does |
|---|---|
| `GET /api/data` | the whole grid: students, practices, deliveries, computed totals |
| `POST /api/students` | add a student |
| `PUT /api/students/:id` | rename / change group |
| `DELETE /api/students/:id` | delete the student **and** their deliveries |
| `POST /api/practices` | add a practice |
| `PUT /api/practices/:id` | rename / change due date |
| `DELETE /api/practices/:id` | delete the practice **and** its deliveries |
| `PUT /api/deliveries` | mark `{studentId, practiceId, date}` |
| `DELETE /api/deliveries` | unmark `{studentId, practiceId}` |

Errors come back as `{ error: "…" }` with a real status: `400` invalid payload, `404` unknown id, `409` already-marked cell (a second `PUT` on a filled cell is rejected — that is the lock).

## Testing strategy

**Automated** (`npm test` → `node --test tests/`, nothing installed):
- `webs/lliuraments.js` — pure logic: on-time vs late boundary (same day = on time), `daysLeft` across month/year boundaries, per-student and per-practice totals, percentages, empty grid; id generation, duplicate and blank names, deleting a student or practice leaves no orphan delivery, marking and unmarking a cell, the lock (second write rejected), empty-group and empty-practice lists; date formatting.
- `tests/lliuraments.test.mjs` — the pure-logic suite above, written with `node:test` and `node:assert`.
- `tests/api.test.mjs` — the server on an ephemeral port (port 0) against a temporary copy of the data: happy path plus `400`, `404` and `409` (locked cell) for every route, request bodies over 100 kB rejected, and no file outside `webs/` served. It closes the server at the end and never touches `data/lliuraments.json`.

**Checked by hand** (no browser automation, deliberately):
- Grid with many students and many practices — horizontal scroll, sticky first column and header row, readable on a ~360px phone.
- Click-to-mark flow: date pre-filled with today, cell locked after saving, the *Unmark* button's confirm dialog, and that a reload shows the same value.
- Deleting a student or practice warns about the submissions that disappear with it.
- Status colours also carry a letter/icon (colour is never the only signal), focus rings, full keyboard path, and text contrast.

## The six features, in build order

1. **Server + grid** — The teacher starts the app with `npm start`, opens `http://localhost:3000` and sees the read-only grid: students down the side, practices across the top, each cell showing done / late / pending, with per-student totals on the right and per-practice percentage and days left at the bottom — all rendered from a hand-edited `data/lliuraments.json`, with nothing editable yet.
2. **Students** — The teacher adds, renames and deletes students (with their group), and the grid re-renders immediately with the new row and recalculated totals.
3. **Practices** — The teacher adds, renames and deletes practices and changes a due date, and the new column appears with its completion percentage and days-left countdown recalculated.
4. **Mark a delivery** — The teacher clicks any cell, picks the submission date (today pre-filled) and saves, and the cell becomes locked and read-only, showing *done* or *late* according to the due date.
5. **Undo a delivery** — The teacher presses *Unmark* on a locked cell, confirms in a dialog, and the cell goes back to *pending*, with the totals and percentages recalculated everywhere.
6. **Polish** — The teacher gets the finished look: mobile layout, sticky header and name column, colour-blind-safe status markers, keyboard and screen-reader support, and empty, loading and error states, so the grid is usable from a phone and reads as a finished product.

## Decisions I'd like you to confirm

1. **Locking.** I read "un cop marcat queda bloquejat" as *the date cannot be edited, only unmarked and re-marked*, so `PUT /api/deliveries` on a filled cell returns `409` and the only way out is the confirm dialog. Say so if you'd rather have an "Edit date" affordance too.
2. **Cascade deletes.** Deleting a student or a practice also removes their delivery rows (with an explicit warning in the UI). Otherwise the totals would count ghosts.
3. **`group` is free text** — one group per teacher, no group management screen.
4. **`npm start` = `node server.js`**, on `PORT` or 3000, and it does *not* auto-open a browser (that would need a dependency or a platform-specific shell call, against the "no dependencies" rule).

## Tasks

- 1:[done] T01 — Server and read-only grid — `tasks/T01-server-and-grid.md`
- 2:[done] T02 — Students — `tasks/T02-students.md` (Depends on: T01)
- 3:[done] T03 — Practices — `tasks/T03-practices.md` (Depends on: T01)
- 4:[done] T04 — Mark a delivery — `tasks/T04-mark-a-delivery.md` (Depends on: T01, T03)
- 5:[done] T05 — Undo a delivery — `tasks/T05-undo-a-delivery.md` (Depends on: T04)
- 6:[done] T06 — Polish — `tasks/T06-polish.md` (Depends on: T02, T03, T04, T05)
- 7:[done] T07 — Filter students by name — `tasks/T07-filter-students-by-name.md` (Depends on: T02, T03, T04, T05)
