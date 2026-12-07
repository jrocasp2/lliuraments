---
name: project-design
description: Defines the visual and structural rules for this app's pages so they look like a finished product rather than a prototype. Use it whenever a task touches HTML or CSS, or when laying out, styling, or reviewing a page.
---

# Project design

Apply every rule below. The goal is a page that looks like a finished product, not a prototype.

## Structure

- Use semantic HTML: a `header` with the application name in an `h1`, a `main`, a `section` with its own `h2` for each block, and a `footer`.
- The `html` element carries `lang="ca"`.
- The `head` contains a `meta charset`, a `meta viewport`, and a descriptive `title`.

## Styles

- All styles live in `webs/styles.css`. There is no `style` attribute in the HTML and no styling applied from JavaScript.
- Define colors, spacing, and radii once as CSS variables in `:root`.
- Use a single font family: the system font. The base size is 16px or larger.
- Center the content with a maximum width of 1280px.
- Each block is a card: white background, soft border, and rounded corners, on a light gray page background.

## Tables

- The header uses `th` with `scope="col"`.
- Each row's name is a `th` with `scope="row"`.
- Separate rows with a thin line and give cells enough padding.
- Every data cell carries a `data-label` attribute holding its column title, used on mobile.

## States

- Show states as badges: the text plus a soft background color — green for Lliurat, amber for Tard, gray for Pendent.
- Color must never be the only cue: the text is always present.

## Density (from 700px wide)

- The main table is the centerpiece of the page and must be compact. Each row has a single line of content and is no taller than 56px.
- Inside a cell, the state and the date sit side by side, never one below the other, and the date is small text.
- Actions (Edit, Delete) are small, text-only buttons with no background and no border.
- On a student row, actions sit next to the name, on the same line.
- A practice header is narrow: the column has a maximum width of 200px (`max-width`), the title may take two lines (`white-space: normal`), and below it, on one line of small text, go the date, the days, and the actions.
- The student name column is no wider than 280px.
- With three practices plus the summary columns, the whole table fits without horizontal scrolling in a 1280px window.
- The first column stays fixed (`position: sticky`) when the table scrolls horizontally.

## Page order

- The table comes first; the forms for adding items come at the end.

## Controls

- Everything clickable is a `button` with visible text.
- Every form field has its `label`.
- Delete buttons are visually distinct from the others.
- Every action gives visible feedback: the table updates and, if it fails, a message appears.

## Accessibility

- Text contrast meets AA.
- Focus is visible on interactive elements.
- Nothing depends on the mouse alone.

## Mobile (below 700px wide)

- The main table stops being a grid and becomes one card per student, using CSS only, inside a media query `(max-width: 699px)`, without changing the HTML.
- The `table`, `tbody`, rows, and cells switch to `display: block`.
- Each `tbody` row is a card with a border, a radius, and a margin.
- The name cell takes the full width at the top of the card, with the full name legible (never truncated or hidden) and its actions below or beside it; it is not sticky here.
- Each data cell is one line of the card: on the left, the column title via `data-label` with `::before` and `content: attr(data-label)`; on the right, the cell content.
- The label takes at least half the line width and never breaks mid-word (no `word-break: break-all`).
- The table header is still visible: each practice `th` is a block with the title, the date, and the actions stacked, before the cards.
- The other header `th` elements — the corner one and the summary columns — are hidden: on mobile only the practice `th` elements are visible.
- The footer row is shown as one more card.
- The page never scrolls horizontally at any width from 360px up: no element is wider than the screen.

## Responsive

- The page must look good from 360px wide up to desktop.

## Messages

- While data is loading, when it cannot be loaded or saved, and when a list is empty, the page shows a clear message in Catalan.
