import {
  formatDate,
  toIsoDate,
  statusLabel,
  daysLeftLabel,
  filterStudentRows,
} from "./lliuraments.js";

const SAVE_ERROR = "No s'ha pogut desar el canvi. Torna-ho a provar.";

const statusEl = document.getElementById("status");
const gridEl = document.getElementById("grid");
const filterInput = document.getElementById("student-filter");
let currentPayload = null;
const addForm = document.getElementById("add-student-form");
const newNameInput = document.getElementById("new-student-name");
const newGroupInput = document.getElementById("new-student-group");
const addPracticeForm = document.getElementById("add-practice-form");
const newPracticeTitleInput = document.getElementById("new-practice-title");
const newPracticeDueInput = document.getElementById("new-practice-due");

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

async function sendRequest(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

function applyPayload(payload) {
  renderGrid(payload);
  setStatus("");
}

function startEdit(nameCell, studentRow, payload) {
  const form = document.createElement("form");
  form.className = "student-edit-form";

  const nameLabel = element("label", "field field--inline");
  nameLabel.append(element("span", "field-label", "Nom"));
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.value = studentRow.name;
  nameInput.required = true;
  nameLabel.append(nameInput);

  const groupLabel = element("label", "field field--inline");
  groupLabel.append(element("span", "field-label", "Grup"));
  const groupInput = document.createElement("input");
  groupInput.type = "text";
  groupInput.value = studentRow.group ?? "";
  groupLabel.append(groupInput);

  const actions = element("div", "student-actions");

  const saveButton = element("button", "button button--small", "Desa");
  saveButton.type = "submit";

  const cancelButton = element("button", "link-button", "Cancel·la");
  cancelButton.type = "button";
  cancelButton.addEventListener("click", () => renderGrid(payload));

  actions.append(saveButton, cancelButton);
  form.append(nameLabel, groupLabel, actions);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const updated = await sendRequest(
        `/api/students/${studentRow.studentId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: nameInput.value,
            group: groupInput.value,
          }),
        },
      );
      applyPayload(updated);
    } catch {
      setStatus(SAVE_ERROR, true);
    }
  });

  nameCell.replaceChildren(form);
}

async function deleteStudentRow(studentRow) {
  const confirmed = window.confirm(
    "Vols eliminar aquest alumne i tots els seus lliuraments?",
  );
  if (!confirmed) {
    return;
  }
  try {
    const payload = await sendRequest(
      `/api/students/${studentRow.studentId}`,
      { method: "DELETE" },
    );
    applyPayload(payload);
  } catch {
    setStatus(SAVE_ERROR, true);
  }
}

function buildNameCell(studentRow, payload) {
  const nameCell = document.createElement("th");
  nameCell.scope = "row";
  nameCell.className = "student-head";

  const line = element("div", "student-line");
  line.append(element("span", "student-name", studentRow.name));
  if (studentRow.group) {
    line.append(element("span", "student-group", studentRow.group));
  }

  const actions = element("div", "student-actions");

  const editButton = element("button", "link-button", "Edita");
  editButton.type = "button";
  editButton.addEventListener("click", () =>
    startEdit(nameCell, studentRow, payload),
  );

  const deleteButton = element(
    "button",
    "link-button link-button--danger",
    "Elimina",
  );
  deleteButton.type = "button";
  deleteButton.addEventListener("click", () => deleteStudentRow(studentRow));

  actions.append(editButton, deleteButton);
  line.append(actions);
  nameCell.append(line);
  return nameCell;
}

async function addStudent(event) {
  event.preventDefault();
  try {
    const payload = await sendRequest("/api/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newNameInput.value,
        group: newGroupInput.value,
      }),
    });
    applyPayload(payload);
    addForm.reset();
  } catch {
    setStatus(SAVE_ERROR, true);
  }
}

if (addForm) {
  addForm.addEventListener("submit", addStudent);
}

async function addPractice(event) {
  event.preventDefault();
  try {
    const payload = await sendRequest("/api/practices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newPracticeTitleInput.value,
        dueDate: newPracticeDueInput.value,
      }),
    });
    applyPayload(payload);
    addPracticeForm.reset();
  } catch {
    setStatus(SAVE_ERROR, true);
  }
}

if (addPracticeForm) {
  addPracticeForm.addEventListener("submit", addPractice);
}

function startPracticeEdit(header, practice, payload) {
  const meta = header.querySelector(".practice-meta");
  if (!meta) {
    return;
  }

  const form = document.createElement("form");
  form.className = "practice-edit-form";

  const titleLabel = element("label", "field field--inline");
  titleLabel.append(element("span", "field-label", "Títol"));
  const titleInput = document.createElement("input");
  titleInput.type = "text";
  titleInput.value = practice.title;
  titleInput.required = true;
  titleLabel.append(titleInput);

  const dueLabel = element("label", "field field--inline");
  dueLabel.append(element("span", "field-label", "Data de lliurament"));
  const dueInput = document.createElement("input");
  dueInput.type = "date";
  dueInput.value = practice.dueDate;
  dueInput.required = true;
  dueLabel.append(dueInput);

  const actions = element("div", "practice-actions");

  const saveButton = element("button", "button button--small", "Desa");
  saveButton.type = "submit";

  const cancelButton = element("button", "link-button", "Cancel·la");
  cancelButton.type = "button";
  cancelButton.addEventListener("click", () => renderGrid(payload));

  actions.append(saveButton, cancelButton);
  form.append(titleLabel, dueLabel, actions);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const updated = await sendRequest(`/api/practices/${practice.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleInput.value,
          dueDate: dueInput.value,
        }),
      });
      applyPayload(updated);
    } catch {
      setStatus(SAVE_ERROR, true);
    }
  });

  meta.replaceWith(form);
}

async function deletePracticeRow(practice) {
  const confirmed = window.confirm(
    "Vols eliminar aquesta pràctica i tots els seus lliuraments?",
  );
  if (!confirmed) {
    return;
  }
  try {
    const payload = await sendRequest(`/api/practices/${practice.id}`, {
      method: "DELETE",
    });
    applyPayload(payload);
  } catch {
    setStatus(SAVE_ERROR, true);
  }
}

function buildHeader(practices, payload) {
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

    const meta = element("div", "practice-meta");
    meta.append(
      element("span", "practice-due", `Lliurament: ${formatDate(practice.dueDate)}`),
    );

    const actions = element("div", "practice-actions");

    const editButton = element("button", "link-button", "Edita");
    editButton.type = "button";
    editButton.addEventListener("click", () =>
      startPracticeEdit(header, practice, payload),
    );

    const deleteButton = element(
      "button",
      "link-button link-button--danger",
      "Elimina",
    );
    deleteButton.type = "button";
    deleteButton.addEventListener("click", () => deletePracticeRow(practice));

    actions.append(editButton, deleteButton);
    meta.append(actions);
    header.append(meta);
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

function buildDeliveryForm(studentId, practiceId, payload) {
  const form = document.createElement("form");
  form.className = "delivery-form";

  const dateLabel = element("label", "field field--inline");
  dateLabel.append(element("span", "field-label", "Data del lliurament"));
  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.value = toIsoDate(new Date());
  dateInput.required = true;
  dateLabel.append(dateInput);

  const actions = element("div", "delivery-actions");

  const saveButton = element("button", "button button--small", "Desa");
  saveButton.type = "submit";

  const cancelButton = element("button", "link-button", "Cancel·la");
  cancelButton.type = "button";
  cancelButton.addEventListener("click", () => renderGrid(payload));

  actions.append(saveButton, cancelButton);
  form.append(dateLabel, actions);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const updated = await sendRequest("/api/deliveries", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          practiceId,
          date: dateInput.value,
        }),
      });
      applyPayload(updated);
    } catch {
      renderGrid(payload);
      setStatus(SAVE_ERROR, true);
    }
  });

  return form;
}

async function unmarkDeliveryCell(studentId, practiceId) {
  const confirmed = window.confirm("Vols desmarcar aquest lliurament?");
  if (!confirmed) {
    return;
  }
  try {
    const payload = await sendRequest("/api/deliveries", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, practiceId }),
    });
    applyPayload(payload);
  } catch {
    setStatus(SAVE_ERROR, true);
  }
}

function buildCellContent(cell, studentId, practiceId, payload) {
  const content = element("div", "cell");
  content.append(
    element(
      "span",
      `badge badge--${cell.status}`,
      statusLabel(cell.status),
    ),
  );
  if (cell.date) {
    content.append(element("span", "cell-date", formatDate(cell.date)));

    const unmarkButton = element("button", "link-button", "Desmarca");
    unmarkButton.type = "button";
    unmarkButton.addEventListener("click", () =>
      unmarkDeliveryCell(studentId, practiceId),
    );
    content.append(unmarkButton);
    return content;
  }

  const markButton = element("button", "link-button", "Marca");
  markButton.type = "button";
  markButton.addEventListener("click", () => {
    content.replaceChildren(buildDeliveryForm(studentId, practiceId, payload));
  });
  content.append(markButton);
  return content;
}

function buildPracticeCell(cell, label, studentId, practiceId, payload) {
  const td = element("td", "practice-cell");
  td.dataset.label = label;
  td.append(buildCellContent(cell, studentId, practiceId, payload));
  return td;
}

function summaryCell(label, value) {
  const td = element("td", "summary-cell", String(value));
  td.dataset.label = label;
  return td;
}

function buildBody(payload, rows) {
  const tbody = document.createElement("tbody");

  for (const studentRow of rows) {
    const row = document.createElement("tr");
    row.append(buildNameCell(studentRow, payload));

    for (const practice of payload.practices) {
      const cell = studentRow.cells.find(
        (entry) => entry.practiceId === practice.id,
      ) ?? { status: "pending", date: null };
      row.append(
        buildPracticeCell(
          cell,
          practice.title,
          studentRow.studentId,
          practice.id,
          payload,
        ),
      );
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
  currentPayload = payload;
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

  const rows = filterStudentRows(
    payload.rows,
    filterInput ? filterInput.value : "",
  );
  if (rows.length === 0) {
    gridEl.replaceChildren(
      element(
        "p",
        "empty-state",
        "No hi ha cap alumne que coincideixi amb el filtre.",
      ),
    );
    return;
  }

  const table = document.createElement("table");
  table.className = "grid-table";
  table.append(
    buildHeader(practices, payload),
    buildBody(payload, rows),
    buildFooter(payload),
  );

  const scroll = element("div", "table-scroll");
  scroll.append(table);
  gridEl.replaceChildren(scroll);
}

if (filterInput) {
  filterInput.addEventListener("input", () => {
    if (currentPayload) {
      renderGrid(currentPayload);
    }
  });
}

async function loadData() {
  gridEl.replaceChildren();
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
    setStatus("No s'han pogut carregar les dades. Torna-ho a provar.", true);
    const retryButton = element("button", "button", "Torna-ho a provar");
    retryButton.type = "button";
    retryButton.addEventListener("click", loadData);
    gridEl.replaceChildren(retryButton);
  }
}

loadData();
