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

const STATUS_LABELS = {
  done: "Lliurat",
  late: "Tard",
  pending: "Pendent",
};

/** Visible word for a status: Lliurat, Tard or Pendent; unknown values pass through. */
export function statusLabel(status) {
  return Object.hasOwn(STATUS_LABELS, status)
    ? STATUS_LABELS[status]
    : status;
}

/** Visible days-left text: "N dies", "Avui" or "N dies de retard". */
export function daysLeftLabel(days) {
  if (days > 0) {
    return `${days} dies`;
  }
  if (days === 0) {
    return "Avui";
  }
  return `${Math.abs(days)} dies de retard`;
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

/**
 * Local calendar date of a Date as `YYYY-MM-DD`, using the local year, month
 * and day. Never uses `toISOString()`, so the day never shifts near midnight
 * in non-UTC time zones.
 */
export function toIsoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * True only for a real calendar date written `YYYY-MM-DD`. The string is
 * parsed back through UTC so impossible dates such as `2026-02-30` fail.
 */
export function isValidDate(isoDate) {
  if (typeof isoDate !== "string") {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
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

function normalizeTitle(title) {
  return typeof title === "string" ? title.trim() : "";
}

function nextPracticeId(practices) {
  const ids = practices
    .map((practice) => practice.id)
    .filter((id) => typeof id === "number" && Number.isFinite(id));
  return ids.length === 0 ? 1 : Math.max(...ids) + 1;
}

/**
 * A practice title is valid when it is a non-blank string after trimming and
 * does not duplicate another practice's title, compared case-insensitively.
 * Both add and update use this one rule; `ignoreId` skips the practice being
 * edited.
 */
function isValidTitle(title, practices, ignoreId = null) {
  const trimmed = normalizeTitle(title);
  if (trimmed === "") {
    return false;
  }
  const lower = trimmed.toLowerCase();
  return !practices.some(
    (practice) =>
      practice.id !== ignoreId &&
      normalizeTitle(practice.title).toLowerCase() === lower,
  );
}

/** Add a practice, returning a new data object and never mutating the input. */
export function addPractice(data, input) {
  const { practices, students, deliveries } = normalizeData(data);
  if (!isValidTitle(input?.title, practices) || !isValidDate(input?.dueDate)) {
    return { ok: false, reason: "invalid" };
  }
  const practice = {
    id: nextPracticeId(practices),
    title: normalizeTitle(input.title),
    dueDate: input.dueDate,
  };
  return {
    ok: true,
    data: {
      ...data,
      practices: [...practices, practice],
      students,
      deliveries,
    },
  };
}

/** Update a practice's title and due date, keeping its id and its deliveries. */
export function updatePractice(data, id, input) {
  const { practices, students, deliveries } = normalizeData(data);
  const existing = practices.find((practice) => practice.id === id);
  if (!existing) {
    return { ok: false, reason: "missing" };
  }
  if (!isValidTitle(input?.title, practices, id) || !isValidDate(input?.dueDate)) {
    return { ok: false, reason: "invalid" };
  }
  const updated = {
    ...existing,
    title: normalizeTitle(input.title),
    dueDate: input.dueDate,
  };
  return {
    ok: true,
    data: {
      ...data,
      practices: practices.map((practice) =>
        practice.id === id ? updated : practice,
      ),
      students,
      deliveries,
    },
  };
}

/** Delete a practice together with every delivery that belongs to it. */
export function deletePractice(data, id) {
  const { practices, students, deliveries } = normalizeData(data);
  if (!practices.some((practice) => practice.id === id)) {
    return { ok: false, reason: "missing" };
  }
  return {
    ok: true,
    data: {
      ...data,
      practices: practices.filter((practice) => practice.id !== id),
      students,
      deliveries: deliveries.filter((delivery) => delivery.practiceId !== id),
    },
  };
}

function findDelivery(deliveries, studentId, practiceId) {
  return deliveries.find(
    (delivery) =>
      delivery.studentId === studentId && delivery.practiceId === practiceId,
  );
}

function isPositiveInteger(value) {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

/**
 * Mark a delivery for a `(studentId, practiceId)` pair. Returns a new data
 * object and never mutates the input. A pair that already has a delivery is
 * locked, so a second mark is rejected with `reason: "locked"`.
 */
export function markDelivery(data, input) {
  const { practices, students, deliveries } = normalizeData(data);
  const studentId = input?.studentId;
  const practiceId = input?.practiceId;
  const date = input?.date;
  if (
    !isPositiveInteger(studentId) ||
    !isPositiveInteger(practiceId) ||
    !isValidDate(date)
  ) {
    return { ok: false, reason: "invalid" };
  }
  if (!students.some((student) => student.id === studentId)) {
    return { ok: false, reason: "missing" };
  }
  if (!practices.some((practice) => practice.id === practiceId)) {
    return { ok: false, reason: "missing" };
  }
  if (findDelivery(deliveries, studentId, practiceId)) {
    return { ok: false, reason: "locked" };
  }
  return {
    ok: true,
    data: {
      ...data,
      practices,
      students,
      deliveries: [...deliveries, { studentId, practiceId, date }],
    },
  };
}

/**
 * Remove the delivery for a `(studentId, practiceId)` pair. Returns a new
 * data object and never mutates the input. A pair with no delivery, or an
 * unknown student or practice, is reported as `reason: "missing"`.
 */
export function unmarkDelivery(data, input) {
  const { practices, students, deliveries } = normalizeData(data);
  const studentId = input?.studentId;
  const practiceId = input?.practiceId;
  if (!isPositiveInteger(studentId) || !isPositiveInteger(practiceId)) {
    return { ok: false, reason: "invalid" };
  }
  if (!students.some((student) => student.id === studentId)) {
    return { ok: false, reason: "missing" };
  }
  if (!practices.some((practice) => practice.id === practiceId)) {
    return { ok: false, reason: "missing" };
  }
  if (!findDelivery(deliveries, studentId, practiceId)) {
    return { ok: false, reason: "missing" };
  }
  return {
    ok: true,
    data: {
      ...data,
      practices,
      students,
      deliveries: deliveries.filter(
        (delivery) =>
          delivery.studentId !== studentId ||
          delivery.practiceId !== practiceId,
      ),
    },
  };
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

/**
 * Return a new array with the rows whose trimmed name contains the trimmed
 * query, compared case-insensitively and preserving the original order.
 * A missing, non-string or blank query keeps every row; a non-array
 * `rows` returns an empty array. Neither the array nor its rows are mutated.
 */
export function filterStudentRows(rows, query) {
  if (!Array.isArray(rows)) {
    return [];
  }
  const needle = typeof query === "string" ? query.trim().toLowerCase() : "";
  if (needle === "") {
    return [...rows];
  }
  return rows.filter((row) => {
    const name =
      typeof row?.name === "string" ? row.name.trim().toLowerCase() : "";
    return name.includes(needle);
  });
}
