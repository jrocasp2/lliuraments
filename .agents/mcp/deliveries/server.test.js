import test from "node:test";
import assert from "node:assert/strict";

import {
  addDelivery,
  isValidDate,
  listPending,
  removeDelivery,
  serializeData,
} from "./server.js";

function createSampleData() {
  return {
    practices: [
      { id: 1, title: "Practice One", dueDate: "2026-11-13" },
      { id: 2, title: "Practice Two", dueDate: "2026-11-27" },
    ],
    students: [
      { id: 1, name: "Student One", group: "2SMIR" },
      { id: 2, name: "Student Two", group: "2ASIX" },
    ],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-11-10" }],
  };
}

test("isValidDate accepts real dates in YYYY-MM-DD format", () => {
  assert.equal(isValidDate("2026-11-13"), true);
  assert.equal(isValidDate("2024-02-29"), true);
});

test("isValidDate rejects invalid formats and non-existent dates", () => {
  assert.equal(isValidDate("13/11/2026"), false);
  assert.equal(isValidDate("2026-1-3"), false);
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2025-02-29"), false);
  assert.equal(isValidDate(20261113), false);
});

test("listPending returns pending practices for every student", () => {
  const result = listPending(createSampleData());

  assert.deepEqual(result, [
    {
      studentId: 1,
      name: "Student One",
      group: "2SMIR",
      pending: [
        { practiceId: 2, title: "Practice Two", dueDate: "2026-11-27" },
      ],
    },
    {
      studentId: 2,
      name: "Student Two",
      group: "2ASIX",
      pending: [
        { practiceId: 1, title: "Practice One", dueDate: "2026-11-13" },
        { practiceId: 2, title: "Practice Two", dueDate: "2026-11-27" },
      ],
    },
  ]);
});

test("listPending filters students by group", () => {
  const result = listPending(createSampleData(), "2ASIX");

  assert.equal(result.length, 1);
  assert.equal(result[0].studentId, 2);
  assert.equal(result[0].pending.length, 2);
});

test("listPending returns an empty list when no student matches the group", () => {
  assert.deepEqual(listPending(createSampleData(), "UNKNOWN"), []);
});

test("addDelivery adds a delivery without mutating the input data", () => {
  const data = createSampleData();
  const updated = addDelivery(data, 2, 1, "2026-11-12");

  assert.deepEqual(updated.deliveries, [
    { studentId: 1, practiceId: 1, date: "2026-11-10" },
    { studentId: 2, practiceId: 1, date: "2026-11-12" },
  ]);
  assert.equal(data.deliveries.length, 1);
  assert.equal(updated.practices, data.practices);
  assert.equal(updated.students, data.students);
});

test("addDelivery rejects an unknown student", () => {
  const data = createSampleData();
  assert.throws(
    () => addDelivery(data, 99, 1, "2026-11-12"),
    /Student with id 99 does not exist/,
  );
  assert.equal(data.deliveries.length, 1);
});

test("addDelivery rejects an unknown practice", () => {
  const data = createSampleData();
  assert.throws(
    () => addDelivery(data, 2, 99, "2026-11-12"),
    /Practice with id 99 does not exist/,
  );
  assert.equal(data.deliveries.length, 1);
});

test("addDelivery rejects invalid dates", () => {
  const data = createSampleData();
  assert.throws(
    () => addDelivery(data, 2, 1, "2026-02-30"),
    /Invalid date/,
  );
  assert.throws(
    () => addDelivery(data, 2, 1, "12/11/2026"),
    /Invalid date/,
  );
  assert.equal(data.deliveries.length, 1);
});

test("addDelivery rejects a delivery that already exists", () => {
  const data = createSampleData();
  assert.throws(
    () => addDelivery(data, 1, 1, "2026-11-11"),
    /already delivered practice 1/,
  );
  assert.equal(data.deliveries.length, 1);
});

test("removeDelivery removes an existing delivery without mutating the input", () => {
  const data = createSampleData();
  const updated = removeDelivery(data, 1, 1);

  assert.deepEqual(updated.deliveries, []);
  assert.equal(data.deliveries.length, 1);
});

test("removeDelivery rejects a delivery that does not exist", () => {
  const data = createSampleData();
  assert.throws(
    () => removeDelivery(data, 2, 2),
    /Delivery for student 2 and practice 2 does not exist/,
  );
  assert.equal(data.deliveries.length, 1);
});

test("serializeData formats JSON with two-space indentation", () => {
  const serialized = serializeData(createSampleData());
  assert.match(serialized, /^\{\n  "practices": \[\n    \{\n/);
  assert.equal(serialized.endsWith("\n"), true);
  assert.deepEqual(JSON.parse(serialized), createSampleData());
});
