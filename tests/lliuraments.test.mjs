import test from "node:test";
import assert from "node:assert/strict";
import {
  computeStatus,
  daysLeft,
  daysLeftLabel,
  formatDate,
  isValidDate,
  toIsoDate,
  statusLabel,
  buildGrid,
  filterStudentRows,
  addStudent,
  updateStudent,
  deleteStudent,
  addPractice,
  updatePractice,
  deletePractice,
  markDelivery,
  unmarkDelivery,
} from "../webs/lliuraments.js";

test("computeStatus treats the same day as done", () => {
  assert.equal(computeStatus("2026-03-17", "2026-03-17"), "done");
});

test("computeStatus treats the next day as late", () => {
  assert.equal(computeStatus("2026-03-18", "2026-03-17"), "late");
});

test("computeStatus treats a missing date as pending", () => {
  assert.equal(computeStatus(null, "2026-03-17"), "pending");
  assert.equal(computeStatus(undefined, "2026-03-17"), "pending");
});

test("computeStatus treats an earlier date as done", () => {
  assert.equal(computeStatus("2026-03-10", "2026-03-17"), "done");
});

test("daysLeft is zero on the due date", () => {
  assert.equal(daysLeft("2026-03-17", "2026-03-17"), 0);
});

test("daysLeft is correct across a month end", () => {
  assert.equal(daysLeft("2026-04-01", "2026-03-31"), 1);
  assert.equal(daysLeft("2026-03-01", "2026-02-28"), 1);
});

test("daysLeft is correct across a year end", () => {
  assert.equal(daysLeft("2026-01-01", "2025-12-31"), 1);
  assert.equal(daysLeft("2027-01-02", "2026-12-31"), 2);
});

test("daysLeft is negative when overdue", () => {
  assert.equal(daysLeft("2026-03-10", "2026-03-17"), -7);
});

test("formatDate renders DD/MM/YYYY", () => {
  assert.equal(formatDate("2026-03-17"), "17/03/2026");
  assert.equal(formatDate("2026-11-10"), "10/11/2026");
});

test("statusLabel maps each status to its Catalan word", () => {
  assert.equal(statusLabel("done"), "Lliurat");
  assert.equal(statusLabel("late"), "Tard");
  assert.equal(statusLabel("pending"), "Pendent");
});

test("statusLabel returns an unknown value unchanged", () => {
  assert.equal(statusLabel("other"), "other");
  assert.equal(statusLabel(undefined), undefined);
});

test("daysLeftLabel describes a positive number of days left", () => {
  assert.equal(daysLeftLabel(5), "5 dies");
  assert.equal(daysLeftLabel(1), "1 dies");
});

test("daysLeftLabel says Avui on the due date", () => {
  assert.equal(daysLeftLabel(0), "Avui");
});

test("daysLeftLabel describes a negative number as days late", () => {
  assert.equal(daysLeftLabel(-7), "7 dies de retard");
});

const fixture = {
  practices: [
    { id: 1, title: "Fitxers", dueDate: "2026-03-15" },
    { id: 2, title: "Usuaris", dueDate: "2026-03-20" },
  ],
  students: [
    { id: 1, name: "Aitana Ruiz", group: "2SMIR" },
    { id: 2, name: "Bru Soler", group: "2SMIR" },
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-03-15" },
    { studentId: 1, practiceId: 2, date: "2026-03-22" },
    { studentId: 2, practiceId: 1, date: "2026-03-10" },
  ],
};

test("buildGrid builds every cell with its status and date", () => {
  const { rows } = buildGrid(fixture, "2026-03-18");

  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].cells, [
    { practiceId: 1, status: "done", date: "2026-03-15" },
    { practiceId: 2, status: "late", date: "2026-03-22" },
  ]);
  assert.deepEqual(rows[1].cells, [
    { practiceId: 1, status: "done", date: "2026-03-10" },
    { practiceId: 2, status: "pending", date: null },
  ]);
});

test("buildGrid carries the student data and per-student totals", () => {
  const { rows } = buildGrid(fixture, "2026-03-18");

  assert.equal(rows[0].studentId, 1);
  assert.equal(rows[0].name, "Aitana Ruiz");
  assert.equal(rows[0].group, "2SMIR");
  assert.deepEqual(rows[0].totals, { done: 1, late: 1, pending: 0 });
  assert.deepEqual(rows[1].totals, { done: 1, late: 0, pending: 1 });
});

test("buildGrid computes per-practice totals, percent and daysLeft", () => {
  const { practiceTotals } = buildGrid(fixture, "2026-03-18");

  assert.deepEqual(practiceTotals, [
    {
      practiceId: 1,
      done: 2,
      late: 0,
      pending: 0,
      percent: 100,
      daysLeft: -3,
    },
    {
      practiceId: 2,
      done: 0,
      late: 1,
      pending: 1,
      percent: 50,
      daysLeft: 2,
    },
  ]);
});

test("buildGrid rounds the practice percentage", () => {
  const data = {
    practices: [{ id: 1, title: "Fitxers", dueDate: "2026-03-15" }],
    students: [
      { id: 1, name: "A", group: "G" },
      { id: 2, name: "B", group: "G" },
      { id: 3, name: "C", group: "G" },
    ],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-03-10" }],
  };
  const { practiceTotals } = buildGrid(data, "2026-03-01");
  assert.equal(practiceTotals[0].percent, 33);
});

test("buildGrid returns empty rows and practiceTotals for empty arrays", () => {
  const { rows, practiceTotals } = buildGrid(
    { practices: [], students: [], deliveries: [] },
    "2026-03-18",
  );
  assert.deepEqual(rows, []);
  assert.deepEqual(practiceTotals, []);
});

test("buildGrid marks a student with no deliveries pending everywhere", () => {
  const data = {
    practices: [
      { id: 1, title: "Fitxers", dueDate: "2026-03-15" },
      { id: 2, title: "Usuaris", dueDate: "2026-03-20" },
    ],
    students: [{ id: 9, name: "Ester Vidal", group: "2SMIR" }],
    deliveries: [],
  };
  const { rows, practiceTotals } = buildGrid(data, "2026-03-18");

  assert.deepEqual(rows[0].cells, [
    { practiceId: 1, status: "pending", date: null },
    { practiceId: 2, status: "pending", date: null },
  ]);
  assert.deepEqual(rows[0].totals, { done: 0, late: 0, pending: 2 });
  assert.deepEqual(
    practiceTotals.map((entry) => entry.percent),
    [0, 0],
  );
});

test("filterStudentRows returns every row in a new array for empty, blank and non-string queries", () => {
  const rows = [
    { studentId: 1, name: "Aitana Ruiz" },
    { studentId: 2, name: "Bru Soler" },
  ];
  for (const query of ["", "   ", undefined, null, 42]) {
    const result = filterStudentRows(rows, query);
    assert.notEqual(result, rows);
    assert.deepEqual(result, rows);
  }
});

test("filterStudentRows matches a substring in the middle of a name", () => {
  const rows = [
    { studentId: 1, name: "Aitana Ruiz" },
    { studentId: 2, name: "Bru Soler" },
  ];
  assert.deepEqual(
    filterStudentRows(rows, "tan").map((row) => row.studentId),
    [1],
  );
  assert.deepEqual(
    filterStudentRows(rows, "ole").map((row) => row.studentId),
    [2],
  );
});

test("filterStudentRows matches case-insensitively and trims the query", () => {
  const rows = [
    { studentId: 1, name: "Aitana Ruiz" },
    { studentId: 2, name: "Bru Soler" },
  ];
  assert.deepEqual(
    filterStudentRows(rows, "  AITANA ").map((row) => row.studentId),
    [1],
  );
  assert.deepEqual(
    filterStudentRows(rows, "bru").map((row) => row.studentId),
    [2],
  );
});

test("filterStudentRows returns an empty array when nothing matches", () => {
  const rows = [{ studentId: 1, name: "Aitana Ruiz" }];
  assert.deepEqual(filterStudentRows(rows, "zzz"), []);
});

test("filterStudentRows preserves the original row order", () => {
  const rows = [
    { studentId: 3, name: "Carla Pons" },
    { studentId: 1, name: "Aitana Ruiz" },
    { studentId: 2, name: "Marta Soler" },
  ];
  assert.deepEqual(
    filterStudentRows(rows, "a").map((row) => row.studentId),
    [3, 1, 2],
  );
});

test("filterStudentRows returns an empty array for a non-array rows value", () => {
  for (const rows of [undefined, null, {}, "rows", 42]) {
    assert.deepEqual(filterStudentRows(rows, "a"), []);
  }
});

test("filterStudentRows does not mutate the input array or its row objects", () => {
  const rows = [
    { studentId: 1, name: "Aitana Ruiz" },
    { studentId: 2, name: "Bru Soler" },
  ];
  const before = structuredClone(rows);
  const result = filterStudentRows(rows, "bru");
  assert.deepEqual(rows, before);
  assert.deepEqual(result, [{ studentId: 2, name: "Bru Soler" }]);
});

test("filterStudentRows keeps cells and totals of buildGrid rows unchanged", () => {
  const { rows } = buildGrid(fixture, "2026-03-18");
  const before = structuredClone(rows);
  const filtered = filterStudentRows(rows, "aitana");

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].studentId, 1);
  assert.equal(filtered[0].name, "Aitana Ruiz");
  assert.equal(filtered[0].group, "2SMIR");
  assert.deepEqual(filtered[0].cells, before[0].cells);
  assert.deepEqual(filtered[0].totals, before[0].totals);
  assert.deepEqual(rows, before);
});

const studentsFixture = {
  practices: [{ id: 1, title: "Fitxers", dueDate: "2026-03-15" }],
  students: [
    { id: 1, name: "Aitana Ruiz", group: "2SMIR" },
    { id: 2, name: "Bru Soler", group: "2ASIX" },
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-03-10" },
    { studentId: 2, practiceId: 1, date: "2026-03-20" },
  ],
};

test("addStudent assigns id 1 on an empty list", () => {
  const empty = { practices: [], students: [], deliveries: [] };
  const result = addStudent(empty, { name: "Nova", group: "2SMIR" });

  assert.equal(result.ok, true);
  assert.deepEqual(result.data.students, [
    { id: 1, name: "Nova", group: "2SMIR" },
  ]);
});

test("addStudent assigns max existing id plus one", () => {
  const result = addStudent(studentsFixture, { name: "Carla", group: "2SMIR" });

  assert.equal(result.ok, true);
  assert.deepEqual(result.data.students.at(-1), {
    id: 3,
    name: "Carla",
    group: "2SMIR",
  });
});

test("addStudent trims name and group and stores a missing group as empty", () => {
  const trimmed = addStudent(studentsFixture, {
    name: "  Dora  ",
    group: "  2SMIR  ",
  });
  assert.deepEqual(trimmed.data.students.at(-1), {
    id: 3,
    name: "Dora",
    group: "2SMIR",
  });

  const missing = addStudent(studentsFixture, { name: "Eva" });
  assert.equal(missing.data.students.at(-1).group, "");
});

test("addStudent rejects a blank name", () => {
  for (const name of ["", "   ", undefined, 42]) {
    const result = addStudent(studentsFixture, { name, group: "2SMIR" });
    assert.deepEqual(result, { ok: false, reason: "invalid" });
  }
});

test("addStudent rejects a duplicate name case-insensitively", () => {
  const result = addStudent(studentsFixture, {
    name: "  aitana RUIZ ",
    group: "2SMIR",
  });
  assert.deepEqual(result, { ok: false, reason: "invalid" });
});

test("updateStudent changes name and group keeping id and deliveries", () => {
  const result = updateStudent(studentsFixture, 1, {
    name: "Aitana R.",
    group: "2ASIX",
  });

  assert.equal(result.ok, true);
  const student = result.data.students.find((entry) => entry.id === 1);
  assert.deepEqual(student, { id: 1, name: "Aitana R.", group: "2ASIX" });
  assert.deepEqual(
    result.data.deliveries.filter((delivery) => delivery.studentId === 1),
    studentsFixture.deliveries.filter((delivery) => delivery.studentId === 1),
  );
});

test("updateStudent returns missing for an unknown id", () => {
  const result = updateStudent(studentsFixture, 99, { name: "X" });
  assert.deepEqual(result, { ok: false, reason: "missing" });
});

test("updateStudent rejects a duplicate name that is not itself", () => {
  const duplicate = updateStudent(studentsFixture, 1, { name: "bru soler" });
  assert.deepEqual(duplicate, { ok: false, reason: "invalid" });

  const sameName = updateStudent(studentsFixture, 1, { name: "Aitana Ruiz" });
  assert.equal(sameName.ok, true);
});

test("updateStudent rejects a blank name", () => {
  const result = updateStudent(studentsFixture, 1, { name: "   " });
  assert.deepEqual(result, { ok: false, reason: "invalid" });
});

test("deleteStudent removes the student and only that student's deliveries", () => {
  const result = deleteStudent(studentsFixture, 1);

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.data.students.map((student) => student.id),
    [2],
  );
  assert.deepEqual(result.data.deliveries, [
    { studentId: 2, practiceId: 1, date: "2026-03-20" },
  ]);
});

test("deleteStudent returns missing for an unknown id", () => {
  const result = deleteStudent(studentsFixture, 99);
  assert.deepEqual(result, { ok: false, reason: "missing" });
});

test("student mutations never mutate the input object", () => {
  const before = structuredClone(studentsFixture);

  const addInput = { name: "Nova", group: "2SMIR" };
  const addInputBefore = structuredClone(addInput);
  addStudent(studentsFixture, addInput);
  assert.deepEqual(addInput, addInputBefore);

  updateStudent(studentsFixture, 1, { name: "Aitana R.", group: "2ASIX" });
  deleteStudent(studentsFixture, 1);

  assert.deepEqual(studentsFixture, before);
});

test("isValidDate accepts real calendar dates", () => {
  assert.equal(isValidDate("2026-03-17"), true);
  assert.equal(isValidDate("2026-12-01"), true);
});

test("isValidDate accepts a leap day only in a leap year", () => {
  assert.equal(isValidDate("2024-02-29"), true);
  assert.equal(isValidDate("2026-02-29"), false);
});

test("isValidDate rejects a non-existent day", () => {
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2026-13-01"), false);
});

test("isValidDate rejects a wrong format and non-strings", () => {
  for (const value of ["18/12/2026", "", "2026-3-17", undefined, 42, null]) {
    assert.equal(isValidDate(value), false);
  }
});

const practiceFixture = {
  practices: [
    { id: 1, title: "Fitxers", dueDate: "2026-03-15" },
    { id: 2, title: "Usuaris", dueDate: "2026-03-20" },
  ],
  students: [
    { id: 1, name: "Aitana Ruiz", group: "2SMIR" },
    { id: 2, name: "Bru Soler", group: "2SMIR" },
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-03-15" },
    { studentId: 2, practiceId: 1, date: "2026-03-10" },
    { studentId: 1, practiceId: 2, date: "2026-03-22" },
  ],
};

test("addPractice assigns id 1 on an empty list", () => {
  const empty = { practices: [], students: [], deliveries: [] };
  const result = addPractice(empty, {
    title: "Nova",
    dueDate: "2026-12-18",
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.data.practices, [
    { id: 1, title: "Nova", dueDate: "2026-12-18" },
  ]);
});

test("addPractice assigns max existing id plus one", () => {
  const result = addPractice(practiceFixture, {
    title: "Xarxa",
    dueDate: "2026-03-25",
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.data.practices.at(-1), {
    id: 3,
    title: "Xarxa",
    dueDate: "2026-03-25",
  });
});

test("addPractice trims the title", () => {
  const result = addPractice(practiceFixture, {
    title: "  Xarxa  ",
    dueDate: "2026-03-25",
  });
  assert.equal(result.data.practices.at(-1).title, "Xarxa");
});

test("addPractice rejects a blank title", () => {
  for (const title of ["", "   ", undefined, 42]) {
    const result = addPractice(practiceFixture, {
      title,
      dueDate: "2026-03-25",
    });
    assert.deepEqual(result, { ok: false, reason: "invalid" });
  }
});

test("addPractice rejects a duplicate title case-insensitively", () => {
  const result = addPractice(practiceFixture, {
    title: "  fitxers ",
    dueDate: "2026-03-25",
  });
  assert.deepEqual(result, { ok: false, reason: "invalid" });
});

test("addPractice rejects an invalid due date", () => {
  for (const dueDate of ["18/12/2026", "2026-02-30", "", undefined]) {
    const result = addPractice(practiceFixture, { title: "Xarxa", dueDate });
    assert.deepEqual(result, { ok: false, reason: "invalid" });
  }
});

test("updatePractice changes title and due date keeping id and deliveries", () => {
  const result = updatePractice(practiceFixture, 2, {
    title: "Usuaris i grups",
    dueDate: "2026-03-25",
  });

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.data.practices.find((practice) => practice.id === 2),
    { id: 2, title: "Usuaris i grups", dueDate: "2026-03-25" },
  );
  assert.deepEqual(
    result.data.deliveries.filter((delivery) => delivery.practiceId === 2),
    practiceFixture.deliveries.filter(
      (delivery) => delivery.practiceId === 2,
    ),
  );
});

test("updatePractice returns missing for an unknown id", () => {
  const result = updatePractice(practiceFixture, 99, {
    title: "Xarxa",
    dueDate: "2026-03-25",
  });
  assert.deepEqual(result, { ok: false, reason: "missing" });
});

test("updatePractice rejects a duplicate title that is not itself", () => {
  const duplicate = updatePractice(practiceFixture, 1, {
    title: "usuaris",
    dueDate: "2026-03-15",
  });
  assert.deepEqual(duplicate, { ok: false, reason: "invalid" });

  const sameTitle = updatePractice(practiceFixture, 1, {
    title: "Fitxers",
    dueDate: "2026-03-15",
  });
  assert.equal(sameTitle.ok, true);
});

test("updatePractice rejects a blank title and an invalid due date", () => {
  const blank = updatePractice(practiceFixture, 1, {
    title: "   ",
    dueDate: "2026-03-15",
  });
  assert.deepEqual(blank, { ok: false, reason: "invalid" });

  const badDate = updatePractice(practiceFixture, 1, {
    title: "Fitxers",
    dueDate: "2026-02-30",
  });
  assert.deepEqual(badDate, { ok: false, reason: "invalid" });
});

test("a due-date change flips a cell from late to done in buildGrid", () => {
  const before = buildGrid(practiceFixture, "2026-03-18");
  const beforeCell = before.rows
    .find((row) => row.studentId === 1)
    .cells.find((cell) => cell.practiceId === 2);
  assert.equal(beforeCell.status, "late");

  const updated = updatePractice(practiceFixture, 2, {
    title: "Usuaris",
    dueDate: "2026-03-25",
  });
  const after = buildGrid(updated.data, "2026-03-18");
  const afterCell = after.rows
    .find((row) => row.studentId === 1)
    .cells.find((cell) => cell.practiceId === 2);
  assert.equal(afterCell.status, "done");
});

test("deletePractice removes the practice and only its deliveries", () => {
  const result = deletePractice(practiceFixture, 1);

  assert.equal(result.ok, true);
  assert.deepEqual(
    result.data.practices.map((practice) => practice.id),
    [2],
  );
  assert.deepEqual(result.data.deliveries, [
    { studentId: 1, practiceId: 2, date: "2026-03-22" },
  ]);
  assert.deepEqual(result.data.students, practiceFixture.students);
});

test("deletePractice returns missing for an unknown id", () => {
  const result = deletePractice(practiceFixture, 99);
  assert.deepEqual(result, { ok: false, reason: "missing" });
});

test("practice mutations never mutate the input object", () => {
  const before = structuredClone(practiceFixture);

  const addInput = { title: "Xarxa", dueDate: "2026-03-25" };
  const addInputBefore = structuredClone(addInput);
  addPractice(practiceFixture, addInput);
  assert.deepEqual(addInput, addInputBefore);

  updatePractice(practiceFixture, 1, {
    title: "Fitxers",
    dueDate: "2026-03-10",
  });
  deletePractice(practiceFixture, 1);

  assert.deepEqual(practiceFixture, before);
});

test("toIsoDate returns the local date early and late in the day", () => {
  assert.equal(toIsoDate(new Date(2026, 2, 17, 0, 5)), "2026-03-17");
  assert.equal(toIsoDate(new Date(2026, 2, 17, 23, 55)), "2026-03-17");
});

test("toIsoDate pads single-digit months and days", () => {
  assert.equal(toIsoDate(new Date(2026, 0, 5, 12, 0)), "2026-01-05");
});

const deliveryFixture = {
  practices: [
    { id: 1, title: "Fitxers", dueDate: "2026-03-15" },
    { id: 2, title: "Usuaris", dueDate: "2026-03-20" },
  ],
  students: [
    { id: 1, name: "Aitana Ruiz", group: "2SMIR" },
    { id: 2, name: "Bru Soler", group: "2SMIR" },
  ],
  deliveries: [
    { studentId: 1, practiceId: 1, date: "2026-03-15" },
    { studentId: 2, practiceId: 1, date: "2026-03-10" },
  ],
};

test("markDelivery adds the delivery for a pending pair", () => {
  const result = markDelivery(deliveryFixture, {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-20",
  });

  assert.equal(result.ok, true);
  assert.equal(result.data.deliveries.length, 3);
  assert.deepEqual(result.data.deliveries.at(-1), {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-20",
  });
});

test("markDelivery on the due date is done and a later date is late", () => {
  const onTime = markDelivery(deliveryFixture, {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-20",
  });
  const onTimeCell = buildGrid(onTime.data, "2026-03-18")
    .rows.find((row) => row.studentId === 1)
    .cells.find((cell) => cell.practiceId === 2);
  assert.equal(onTimeCell.status, "done");

  const late = markDelivery(deliveryFixture, {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-21",
  });
  const lateCell = buildGrid(late.data, "2026-03-18")
    .rows.find((row) => row.studentId === 1)
    .cells.find((cell) => cell.practiceId === 2);
  assert.equal(lateCell.status, "late");
});

test("markDelivery updates the student totals and the practice percent", () => {
  const before = buildGrid(deliveryFixture, "2026-03-18");
  assert.deepEqual(
    before.rows.find((row) => row.studentId === 1).totals,
    { done: 1, late: 0, pending: 1 },
  );
  assert.equal(
    before.practiceTotals.find((entry) => entry.practiceId === 2).percent,
    0,
  );

  const result = markDelivery(deliveryFixture, {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-19",
  });
  const after = buildGrid(result.data, "2026-03-18");
  assert.deepEqual(
    after.rows.find((row) => row.studentId === 1).totals,
    { done: 2, late: 0, pending: 0 },
  );
  assert.equal(
    after.practiceTotals.find((entry) => entry.practiceId === 2).percent,
    50,
  );
});

test("markDelivery rejects a second mark of the same pair as locked", () => {
  const first = markDelivery(deliveryFixture, {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-20",
  });
  const snapshot = structuredClone(first.data);

  const second = markDelivery(first.data, {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-21",
  });
  assert.deepEqual(second, { ok: false, reason: "locked" });
  assert.deepEqual(first.data, snapshot);

  const existing = markDelivery(deliveryFixture, {
    studentId: 1,
    practiceId: 1,
    date: "2026-03-14",
  });
  assert.deepEqual(existing, { ok: false, reason: "locked" });
});

test("markDelivery returns missing for an unknown student or practice", () => {
  assert.deepEqual(
    markDelivery(deliveryFixture, {
      studentId: 99,
      practiceId: 2,
      date: "2026-03-20",
    }),
    { ok: false, reason: "missing" },
  );
  assert.deepEqual(
    markDelivery(deliveryFixture, {
      studentId: 1,
      practiceId: 99,
      date: "2026-03-20",
    }),
    { ok: false, reason: "missing" },
  );
});

test("markDelivery rejects invalid ids and dates", () => {
  const cases = [
    { studentId: 1.5, practiceId: 2, date: "2026-03-20" },
    { studentId: "1", practiceId: 2, date: "2026-03-20" },
    { studentId: 0, practiceId: 2, date: "2026-03-20" },
    { studentId: -1, practiceId: 2, date: "2026-03-20" },
    { studentId: 1, practiceId: 2.5, date: "2026-03-20" },
    { studentId: 1, practiceId: 2, date: undefined },
    { studentId: 1, practiceId: 2, date: "2026-02-30" },
    { studentId: 1, practiceId: 2, date: "18/12/2026" },
  ];
  for (const input of cases) {
    assert.deepEqual(markDelivery(deliveryFixture, input), {
      ok: false,
      reason: "invalid",
    });
  }
});

test("markDelivery does not mutate its input and keeps delivery order", () => {
  const before = structuredClone(deliveryFixture);
  const input = { studentId: 1, practiceId: 2, date: "2026-03-20" };
  const inputBefore = structuredClone(input);

  const result = markDelivery(deliveryFixture, input);

  assert.deepEqual(input, inputBefore);
  assert.deepEqual(deliveryFixture, before);
  assert.deepEqual(
    result.data.deliveries.slice(0, deliveryFixture.deliveries.length),
    deliveryFixture.deliveries,
  );
});

test("unmarkDelivery removes the pair and keeps every other value", () => {
  const before = structuredClone(deliveryFixture);
  const input = { studentId: 1, practiceId: 1 };
  const inputBefore = structuredClone(input);

  const result = unmarkDelivery(deliveryFixture, input);

  assert.equal(result.ok, true);
  assert.deepEqual(result.data.deliveries, [
    { studentId: 2, practiceId: 1, date: "2026-03-10" },
  ]);
  assert.deepEqual(result.data.students, deliveryFixture.students);
  assert.deepEqual(result.data.practices, deliveryFixture.practices);
  assert.deepEqual(input, inputBefore);
  assert.deepEqual(deliveryFixture, before);
});

test("unmarkDelivery returns the pair to pending and recalculates totals", () => {
  const result = unmarkDelivery(deliveryFixture, {
    studentId: 1,
    practiceId: 1,
  });
  const grid = buildGrid(result.data, "2026-03-18");
  const row = grid.rows.find((entry) => entry.studentId === 1);

  assert.deepEqual(row.cells.find((cell) => cell.practiceId === 1), {
    practiceId: 1,
    status: "pending",
    date: null,
  });
  assert.deepEqual(row.totals, { done: 0, late: 0, pending: 2 });
  assert.deepEqual(
    grid.practiceTotals.find((entry) => entry.practiceId === 1),
    {
      practiceId: 1,
      done: 1,
      late: 0,
      pending: 1,
      percent: 50,
      daysLeft: -3,
    },
  );
});

test("unmarkDelivery returns missing for an unknown or pending pair", () => {
  for (const input of [
    { studentId: 99, practiceId: 1 },
    { studentId: 1, practiceId: 99 },
    { studentId: 1, practiceId: 2 },
  ]) {
    assert.deepEqual(unmarkDelivery(deliveryFixture, input), {
      ok: false,
      reason: "missing",
    });
  }
});

test("unmarkDelivery rejects invalid or missing ids", () => {
  const cases = [
    {},
    { studentId: 1 },
    { practiceId: 1 },
    { studentId: 1.5, practiceId: 1 },
    { studentId: "1", practiceId: 1 },
    { studentId: 0, practiceId: 1 },
    { studentId: -1, practiceId: 1 },
    { studentId: 1, practiceId: 2.5 },
    { studentId: 1, practiceId: "2" },
    { studentId: 1, practiceId: 0 },
    null,
  ];
  for (const input of cases) {
    assert.deepEqual(unmarkDelivery(deliveryFixture, input), {
      ok: false,
      reason: "invalid",
    });
  }
});
