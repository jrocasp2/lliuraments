import { formatDate } from "./lliuraments.js";

const STATUS_LABELS = {
  done: "Lliurat",
  late: "Tard",
  pending: "Pendent",
};

const statusEl = document.getElementById("status");
const gridEl = document.getElementById("grid");

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.hidden = message === "";
  statusEl.classList.toggle("status--error", isError);
}

function daysLeftLabel(days) {
  if (days > 0) {
    return `${days} dies`;
  }
  if (days === 0) {
    return "Avui";
  }
  return `${Math.abs(days)} dies de retard`;
}

function buildHeader(practices) {
  const thead = document.createElement("thead");
  const row = document.createElement("tr");

  const corner = element("th", "corner", "Alumne");
  corner.scope = "col";
  row.append(corner);

  for (const practice of practices) {
    const header = document.createElement("th");
    header.scope = "col";
    header.className = "practice-head";
    header.append(element("span", "practice-title", practice.title));
    header.append(
      element("span", "practice-due", `Lliurament: ${formatDate(practice.dueDate)}`),
    );
    row.append(header);
  }

  for (const label of ["Lliurats", "Tards", "Pendents"]) {
    const header = document.createElement("th");
    header.scope = "col";
    header.className = "summary-head";
    header.textContent = label;
    row.append(header);
  }

  thead.append(row);
  return thead;
}

function buildPracticeCell(cell, label) {
  const td = element("td", "practice-cell");
  td.dataset.label = label;

  const content = element("div", "cell");
  content.append(
    element(
      "span",
      `badge badge--${cell.status}`,
      STATUS_LABELS[cell.status] ?? cell.status,
    ),
  );
  if (cell.date) {
    content.append(element("span", "cell-date", formatDate(cell.date)));
  }
  td.append(content);
  return td;
}

function summaryCell(label, value) {
  const td = element("td", "summary-cell", String(value));
  td.dataset.label = label;
  return td;
}

function buildBody(payload) {
  const tbody = document.createElement("tbody");

  for (const studentRow of payload.rows) {
    const row = document.createElement("tr");

    const nameCell = document.createElement("th");
    nameCell.scope = "row";
    nameCell.className = "student-head";
    nameCell.append(element("span", "student-name", studentRow.name));
    nameCell.append(element("span", "student-group", studentRow.group));
    row.append(nameCell);

    for (const practice of payload.practices) {
      const cell = studentRow.cells.find(
        (entry) => entry.practiceId === practice.id,
      ) ?? { status: "pending", date: null };
      row.append(buildPracticeCell(cell, practice.title));
    }

    row.append(summaryCell("Lliurats", studentRow.totals.done));
    row.append(summaryCell("Tards", studentRow.totals.late));
    row.append(summaryCell("Pendents", studentRow.totals.pending));
    tbody.append(row);
  }

  return tbody;
}

function buildFooter(payload) {
  const tfoot = document.createElement("tfoot");
  const row = document.createElement("tr");

  const totalCell = element("th", "total-head", "Total");
  totalCell.scope = "row";
  row.append(totalCell);

  for (const practice of payload.practices) {
    const total = payload.practiceTotals.find(
      (entry) => entry.practiceId === practice.id,
    ) ?? { percent: 0, daysLeft: 0 };
    const td = element("td", "total-cell");
    td.dataset.label = practice.title;
    const values = element("div", "total-values");
    values.append(element("span", "total-percent", `${total.percent} %`));
    values.append(element("span", "total-days", daysLeftLabel(total.daysLeft)));
    td.append(values);
    row.append(td);
  }

  const overall = payload.rows.reduce(
    (acc, studentRow) => {
      acc.done += studentRow.totals.done;
      acc.late += studentRow.totals.late;
      acc.pending += studentRow.totals.pending;
      return acc;
    },
    { done: 0, late: 0, pending: 0 },
  );
  row.append(summaryCell("Lliurats", overall.done));
  row.append(summaryCell("Tards", overall.late));
  row.append(summaryCell("Pendents", overall.pending));

  tfoot.append(row);
  return tfoot;
}

function renderGrid(payload) {
  const students = Array.isArray(payload.students) ? payload.students : [];
  const practices = Array.isArray(payload.practices) ? payload.practices : [];

  if (students.length === 0 || practices.length === 0) {
    const messages = [];
    if (students.length === 0) {
      messages.push("Encara no hi ha alumnes.");
    }
    if (practices.length === 0) {
      messages.push("Encara no hi ha pràctiques.");
    }
    gridEl.replaceChildren(
      ...messages.map((message) => element("p", "empty-state", message)),
    );
    return;
  }

  const table = document.createElement("table");
  table.className = "grid-table";
  table.append(buildHeader(practices), buildBody(payload), buildFooter(payload));

  const scroll = element("div", "table-scroll");
  scroll.append(table);
  gridEl.replaceChildren(scroll);
}

async function loadData() {
  setStatus("Carregant les dades…");
  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = await response.json();
    renderGrid(payload);
    setStatus("");
  } catch {
    gridEl.replaceChildren();
    setStatus("No s'han pogut carregar les dades. Torna-ho a provar.", true);
  }
}

loadData();
