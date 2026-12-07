import test from "node:test";
import assert from "node:assert/strict";
import {
  computeStatus,
  daysLeft,
  formatDate,
  buildGrid,
  addStudent,
  updateStudent,
  deleteStudent,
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
