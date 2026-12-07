// Pure application logic shared by the page and the server.
// No DOM, HTTP or file access belongs in this module.

const DAY_MS = 24 * 60 * 60 * 1000;

function parseIsoDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/**
 * Status of a delivery: "pending" when there is no date, "late" when the
 * delivery date is after the due date, "done" otherwise. Equal dates are
 * done. ISO dates compare correctly as strings.
 */
export function computeStatus(date, dueDate) {
  if (date === null || date === undefined) {
    return "pending";
  }
  return date > dueDate ? "late" : "done";
}

/**
 * Whole days from `today` to `dueDate`, both ISO `YYYY-MM-DD` strings.
 * 0 on the due date, negative when overdue. UTC arithmetic keeps the
 * result independent from the machine time zone.
 */
export function daysLeft(dueDate, today) {
  return Math.round((parseIsoDate(dueDate) - parseIsoDate(today)) / DAY_MS);
}

/** ISO `YYYY-MM-DD` to `DD/MM/YYYY`. */
export function formatDate(isoDate) {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

function normalizeData(data) {
  return {
    practices: Array.isArray(data?.practices) ? data.practices : [],
    students: Array.isArray(data?.students) ? data.students : [],
    deliveries: Array.isArray(data?.deliveries) ? data.deliveries : [],
  };
}

function normalizeName(name) {
  return typeof name === "string" ? name.trim() : "";
}

function normalizeGroup(group) {
  return typeof group === "string" ? group.trim() : "";
}

function nextStudentId(students) {
  const ids = students
    .map((student) => student.id)
    .filter((id) => typeof id === "number" && Number.isFinite(id));
  return ids.length === 0 ? 1 : Math.max(...ids) + 1;
}

/**
 * A name is valid when it is a non-blank string after trimming and does not
 * duplicate another student's name, compared case-insensitively. Both add and
 * update use this one rule; `ignoreId` skips the student being edited.
 */
function isValidName(name, students, ignoreId = null) {
  const trimmed = normalizeName(name);
  if (trimmed === "") {
    return false;
  }
  const lower = trimmed.toLowerCase();
  return !students.some(
    (student) =>
      student.id !== ignoreId &&
      normalizeName(student.name).toLowerCase() === lower,
  );
}

/** Add a student, returning a new data object and never mutating the input. */
export function addStudent(data, input) {
  const { practices, students, deliveries } = normalizeData(data);
  const name = normalizeName(input?.name);
  if (!isValidName(name, students)) {
    return { ok: false, reason: "invalid" };
  }
  const student = {
    id: nextStudentId(students),
    name,
    group: normalizeGroup(input?.group),
  };
  return {
    ok: true,
    data: {
      ...data,
      practices,
      students: [...students, student],
      deliveries,
    },
  };
}

/** Update a student's name and group, keeping its id and its deliveries. */
export function updateStudent(data, id, input) {
  const { practices, students, deliveries } = normalizeData(data);
  const existing = students.find((student) => student.id === id);
  if (!existing) {
    return { ok: false, reason: "missing" };
  }
  const name = normalizeName(input?.name);
  if (!isValidName(name, students, id)) {
    return { ok: false, reason: "invalid" };
  }
  const updated = {
    ...existing,
    name,
    group: normalizeGroup(input?.group),
  };
  return {
    ok: true,
    data: {
      ...data,
      practices,
      students: students.map((student) =>
        student.id === id ? updated : student,
      ),
      deliveries,
    },
  };
}

/** Delete a student together with every delivery that belongs to them. */
export function deleteStudent(data, id) {
  const { practices, students, deliveries } = normalizeData(data);
  if (!students.some((student) => student.id === id)) {
    return { ok: false, reason: "missing" };
  }
  return {
    ok: true,
    data: {
      ...data,
      practices,
      students: students.filter((student) => student.id !== id),
      deliveries: deliveries.filter((delivery) => delivery.studentId !== id),
    },
  };
}

function findDelivery(deliveries, studentId, practiceId) {
  return deliveries.find(
    (delivery) =>
      delivery.studentId === studentId && delivery.practiceId === practiceId,
  );
}

/**
 * Build the read-only grid: one row per student (file order) with a cell per
 * practice (file order) and the student's counts, plus one totals entry per
 * practice with its completion percentage and days left.
 */
export function buildGrid(data, today) {
  const { practices, students, deliveries } = normalizeData(data);

  const rows = students.map((student) => {
    const totals = { done: 0, late: 0, pending: 0 };
    const cells = practices.map((practice) => {
      const delivery = findDelivery(deliveries, student.id, practice.id);
      const date = delivery?.date ?? null;
      const status = computeStatus(date, practice.dueDate);
      totals[status] += 1;
      return { practiceId: practice.id, status, date };
    });
    return {
      studentId: student.id,
      name: student.name,
      group: student.group,
      cells,
      totals,
    };
  });

  const practiceTotals = practices.map((practice) => {
    const totals = { done: 0, late: 0, pending: 0 };
    for (const row of rows) {
      const cell = row.cells.find((entry) => entry.practiceId === practice.id);
      if (cell) {
        totals[cell.status] += 1;
      }
    }
    const studentCount = students.length;
    const percent =
      studentCount === 0
        ? 0
        : Math.round(((totals.done + totals.late) / studentCount) * 100);
    return {
      practiceId: practice.id,
      done: totals.done,
      late: totals.late,
      pending: totals.pending,
      percent,
      daysLeft: daysLeft(practice.dueDate, today),
    };
  });

  return { rows, practiceTotals };
}
