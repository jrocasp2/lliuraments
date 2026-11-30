# Lliuraments — Plan

## Objective

**Lliuraments** is a single-user web app a teacher runs on their own machine to keep track of lab/project submissions ("pràctiques") for a class group. It shows one grid: a row per student, a column per practice, each cell saying *done on time / done late / pending*. The teacher marks a submission by entering its date, edits students and practices, and always sees the totals — how many submissions each student has, and per practice the completion rate and days left until the deadline. No login, no accounts, no build step, no third-party dependencies.

## Folder structure

```
lliuraments/
├── server.js              # HTTP server: routing, static files, JSON API
├── package.json           # "type": "module", scripts: start / test
├── README.md              # how to start it, API overview
├── server.http            # VS Code REST Client requests for /api (optional)
├── test/                  # node:test files, run with `npm test`
│   ├── core.test.js
│   ├── store.test.js
│   └── api.test.js
├── core/                  # pure logic, no DOM and no Node APIs
│   ├── status.js          # cell status rules, days left, totals
│   ├── model.js           # validation + mutations (add/edit/delete, lock)
│   └── store.js           # read/write data/lliuraments.json
├── webs/                  # the whole front end
│   ├── index.html
│   ├── styles.css
│   └── app.js             # fetch + render + event handlers only
└── data/
    └── lliuraments.json   # the teacher's data (created on first run)
```

`server.js` serves `webs/` at `/` and `core/` at `/core/`, so `webs/app.js` can `import` the same logic modules the tests exercise — no bundler, no duplicated rules.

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
| `GET /api/state` | the whole grid: students, practices, deliveries, computed totals |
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

**Automated** (`npm test` → `node --test test/`, nothing installed):
- `core/status.js` — on-time vs late boundary (same day = on time), `daysLeft` across month/year boundaries, per-student and per-practice totals, percentages, empty grid.
- `core/model.js` — id generation, duplicate and blank names, deleting a student or practice leaves no orphan delivery, marking and unmarking a cell, the lock (second `PUT` rejected), empty-group and empty-practice lists.
- `core/store.js` — missing file, malformed JSON, atomic write, ids survive a reload.
- `api.test.js` — the server on an ephemeral port against a temp data file: happy path plus `400`/`404`/`409` for every route.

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
4. **`npm start` = `node server.js`**, fixed on port 3000, and it does *not* auto-open a browser (that would need a dependency or a platform-specific shell call, against the "no dependencies" rule).
