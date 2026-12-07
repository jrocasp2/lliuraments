# T06 · Polish

Depends on: T02, T03, T04, T05

## Goal

The teacher gets the finished look: a mobile layout, a sticky header and name column, colour-blind-safe status markers, keyboard and screen-reader support, and empty, loading and error states, so the grid is usable from a phone and reads as a finished product.

## Context

- PLAN.md, feature 6 and the "Checked by hand" list of "Testing strategy": mobile at ~360px, sticky first column and header row, status colours that also carry a letter/icon, focus rings, a full keyboard path and text contrast.
- AGENTS.md fixes the Catalan UI, `DD/MM/YYYY`, the states Lliurat/Tard/Pendent, `textContent`, and a visible Catalan message when the server fails.
- T01 already provides the base styles: a mobile card layout below 700px, a sticky name column, `:focus-visible` rings and the loading, empty and error texts. T02–T05 add the forms and the delivery controls. This task completes and harmonises the visual, keyboard and screen-reader behaviour of that finished page; it adds no data and no route.
- `data/lliuraments.json` is not touched by this task.

## Do not

- Do not add, remove or change API routes, request bodies or status codes; the API of T01–T05 stays as it is.
- Do not change the data model, the shape of `buildGrid`'s result or the delivery rules.
- Do not rename or reword the existing Catalan buttons, headers, confirmations or messages.
- Do not add third-party packages, a framework, a build step or an icon library.
- Do not modify `data/lliuraments.json`, `PLAN.md` or files under `tasks/`.

## Acceptance criteria

1. **Server.** This task adds no API route, request body or validation:
- `GET /api/data` and the student, practice and delivery routes of T02–T05 keep their methods, bodies, `200` payloads and `400`/`404`/`409` errors exactly as they are.
- Every response keeps `Cache-Control: no-store`; invalid payloads still answer `400` with `{ "error": "<message>" }` and leave the data unchanged; unknown routes and ids still answer `404`.
- Nothing in this task changes how the server reads, writes or validates the data file.

2. **Logic.** `webs/lliuraments.js` adds two pure display helpers and keeps every existing export unchanged:
- `statusLabel(status)` → `"Lliurat"` for `"done"`, `"Tard"` for `"late"`, `"Pendent"` for `"pending"`, and the input unchanged for any other value.
- `daysLeftLabel(days)` → `"N dies"` for a positive integer, `"Avui"` for `0`, and `"N dies de retard"` for a negative integer, using the absolute value of `days`; it never changes the number.
- `webs/main.js` uses these two functions instead of its local copies, so the visible labels and the tested labels cannot diverge. `buildGrid`, `computeStatus`, `daysLeft`, `formatDate`, `isValidDate`, `toIsoDate`, `markDelivery`, `unmarkDelivery` and the student and practice functions keep their current names, parameters and results.

3. **Page.**
- The page keeps `lang="ca"`, the `<h1>` `Lliuraments`, the `<h2>` `Graella`, `Alumnes` and `Pràctiques`, the table headers `Alumne`, `Lliurats`, `Tards` and `Pendents`, and the total row's `Total`.
- The existing controls keep their exact text: `Afegeix alumne`, `Afegeix pràctica`, `Edita`, `Elimina`, `Desa`, `Cancel·la`, `Marca` and `Desmarca`, and the confirmations `Vols eliminar aquest alumne i tots els seus lliuraments?`, `Vols eliminar aquesta pràctica i tots els seus lliuraments?` and `Vols desmarcar aquest lliurament?`.
- Status is never conveyed by colour alone: every cell shows the exact word `Lliurat`, `Tard` or `Pendent` in its badge, and the badge colour only reinforces that word.
- On screens wider than 699px the header row stays visible while the grid scrolls vertically and the `Alumne` column stays pinned while it scrolls horizontally; at 360px the page has no horizontal page scroll and each student is a card whose cells are labelled by their practice title.
- Every button and input is a native focusable element in visual order and shows the `:focus-visible` ring; table header cells keep their `scope`, and the status line keeps `role="status"` and `aria-live="polite"`.
- The states show exactly: `Carregant les dades…` while loading; `No s'han pogut carregar les dades. Torna-ho a provar.` plus a button `Torna-ho a provar` when the request fails, which repeats `GET /api/data`; `Encara no hi ha alumnes.` with no students and `Encara no hi ha pràctiques.` with no practices; and `No s'ha pogut desar el canvi. Torna-ho a provar.` when a save fails.
- Body text keeps at least WCAG AA contrast, and every data-driven text is inserted with `textContent`.

4. **Tests.** `npm test` passes, and the pure-logic tests listed under Tests cover `statusLabel` and `daysLeftLabel`; the API tests are unchanged because this task adds no route.

## Tests

`npm test` (`node --test`) must pass. This task adds:
- `tests/lliuraments.test.mjs`: `statusLabel` for `"done"`, `"late"`, `"pending"` and an unknown value; `daysLeftLabel` for a positive number, `1`, `0` and a negative number (`-7` → `"7 dies de retard"`).
- `tests/api.test.mjs`: no new test, because the API is unchanged; the existing `GET /api/data`, student, practice and delivery API tests must still pass, and `data/lliuraments.json` is never touched.
