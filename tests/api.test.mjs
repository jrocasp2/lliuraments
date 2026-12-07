import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { createServer } from "../server.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SOURCE_DATA = path.join(ROOT, "data", "lliuraments.json");

async function startServer(dataFile) {
  const server = createServer(dataFile);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address();
  return {
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function makeTempDir(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lliuraments-test-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

async function copiedDataFile(t) {
  const dir = await makeTempDir(t);
  const dataFile = path.join(dir, "lliuraments.json");
  await fs.copyFile(SOURCE_DATA, dataFile);
  return dataFile;
}

function rawGet(port, requestPath) {
  return new Promise((resolve, reject) => {
    const request = http.get(
      { host: "127.0.0.1", port, path: requestPath },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => {
          resolve({ status: response.statusCode, headers: response.headers, body });
        });
      },
    );
    request.on("error", reject);
  });
}

test("GET /api/data returns the full payload with no-store", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(SOURCE_DATA, "utf8"));
  const response = await fetch(`${server.baseUrl}/api/data`, {
    cache: "no-store",
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(body.students, stored.students);
  assert.deepEqual(body.practices, stored.practices);
  assert.deepEqual(body.deliveries, stored.deliveries);
  assert.equal(body.rows.length, stored.students.length);
  assert.equal(body.practiceTotals.length, stored.practices.length);
  assert.deepEqual(Object.keys(body.rows[0]).sort(), [
    "cells",
    "group",
    "name",
    "studentId",
    "totals",
  ]);
  assert.deepEqual(Object.keys(body.practiceTotals[0]).sort(), [
    "daysLeft",
    "done",
    "late",
    "pending",
    "percent",
    "practiceId",
  ]);
});

test("GET /api/data reads the data file on every request", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const first = await (await fetch(`${server.baseUrl}/api/data`)).json();
  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  stored.students.push({ id: 99, name: "Nova Alumna", group: "2SMIR" });
  await fs.writeFile(dataFile, JSON.stringify(stored), "utf8");

  const second = await (await fetch(`${server.baseUrl}/api/data`)).json();
  assert.equal(second.students.length, first.students.length + 1);
  assert.equal(second.rows.at(-1).name, "Nova Alumna");
});

test("unknown API routes answer 404 with an error body", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  for (const [url, init] of [
    [`${server.baseUrl}/api/nope`, {}],
    [`${server.baseUrl}/api/data`, { method: "POST" }],
  ]) {
    const response = await fetch(url, init);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  }
});

test("malformed JSON answers 400 and leaves the file unchanged", async (t) => {
  const dir = await makeTempDir(t);
  const dataFile = path.join(dir, "lliuraments.json");
  const malformed = '{ "students": [';
  await fs.writeFile(dataFile, malformed, "utf8");
  const server = await startServer(dataFile);
  t.after(server.close);

  const response = await fetch(`${server.baseUrl}/api/data`);
  const body = await response.json();

  assert.equal(response.status, 400);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(typeof body.error, "string");
  assert.equal(await fs.readFile(dataFile, "utf8"), malformed);
});

test("a missing data file is created empty and answers 200", async (t) => {
  const dir = await makeTempDir(t);
  const dataFile = path.join(dir, "data", "lliuraments.json");
  const server = await startServer(dataFile);
  t.after(server.close);

  const response = await fetch(`${server.baseUrl}/api/data`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.students, []);
  assert.deepEqual(body.practices, []);
  assert.deepEqual(body.deliveries, []);
  assert.deepEqual(body.rows, []);
  assert.deepEqual(body.practiceTotals, []);

  const written = JSON.parse(await fs.readFile(dataFile, "utf8"));
  assert.deepEqual(written, { practices: [], students: [], deliveries: [] });
});

test("static files are served from webs and traversal is refused", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const root = await rawGet(server.port, "/");
  assert.equal(root.status, 200);
  assert.equal(root.headers["cache-control"], "no-store");
  assert.match(root.body, /<h1[^>]*>Lliuraments<\/h1>/);
  assert.match(root.headers["content-type"], /text\/html/);

  const styles = await rawGet(server.port, "/styles.css");
  assert.equal(styles.status, 200);
  assert.equal(styles.headers["cache-control"], "no-store");
  assert.match(styles.headers["content-type"], /text\/css/);
  assert.ok(styles.body.length > 0);

  const missing = await rawGet(server.port, "/nope.css");
  assert.equal(missing.status, 404);
  assert.equal(typeof JSON.parse(missing.body).error, "string");

  for (const traversal of ["/../package.json", "/webs/../server.js"]) {
    const response = await rawGet(server.port, traversal);
    assert.equal(response.status, 404);
    assert.equal(typeof JSON.parse(response.body).error, "string");
    assert.ok(!response.body.includes("createServer"));
  }
});

function assertFullPayload(body) {
  assert.ok(Array.isArray(body.students));
  assert.ok(Array.isArray(body.practices));
  assert.ok(Array.isArray(body.deliveries));
  assert.ok(Array.isArray(body.rows));
  assert.ok(Array.isArray(body.practiceTotals));
  assert.deepEqual(Object.keys(body.rows[0]).sort(), [
    "cells",
    "group",
    "name",
    "studentId",
    "totals",
  ]);
}

test("POST /api/students adds a student with max id + 1", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const maxId = Math.max(...stored.students.map((student) => student.id));

  const response = await fetch(`${server.baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "  Fàtima  ", group: "  2SMIR  " }),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assertFullPayload(body);
  assert.deepEqual(body.students.at(-1), {
    id: maxId + 1,
    name: "Fàtima",
    group: "2SMIR",
  });

  const written = JSON.parse(await fs.readFile(dataFile, "utf8"));
  assert.deepEqual(written.students.at(-1), body.students.at(-1));
});

test("POST /api/students stores a missing group as empty", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const response = await fetch(`${server.baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Sense Grup" }),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.students.at(-1).group, "");
});

test("PUT /api/students/:id updates name and group keeping deliveries", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const student = stored.students[0];
  const beforeDeliveries = stored.deliveries.filter(
    (delivery) => delivery.studentId === student.id,
  );

  const response = await fetch(
    `${server.baseUrl}/api/students/${student.id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Nom Nou", group: "Grup Nou" }),
    },
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assertFullPayload(body);
  assert.deepEqual(
    body.students.find((entry) => entry.id === student.id),
    { id: student.id, name: "Nom Nou", group: "Grup Nou" },
  );
  assert.deepEqual(
    body.deliveries.filter((delivery) => delivery.studentId === student.id),
    beforeDeliveries,
  );
});

test("DELETE /api/students/:id removes the student and their deliveries", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const studentId = stored.students[0].id;

  const response = await fetch(
    `${server.baseUrl}/api/students/${studentId}`,
    { method: "DELETE" },
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assertFullPayload(body);
  assert.ok(!body.students.some((entry) => entry.id === studentId));
  assert.ok(
    !body.deliveries.some((delivery) => delivery.studentId === studentId),
  );

  const written = JSON.parse(await fs.readFile(dataFile, "utf8"));
  assert.ok(!written.students.some((entry) => entry.id === studentId));
  assert.ok(
    !written.deliveries.some((delivery) => delivery.studentId === studentId),
  );
});

test("invalid student payloads answer 400 and leave the file unchanged", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");
  const stored = JSON.parse(before);
  const existingName = stored.students[0].name;

  const cases = [
    {
      url: `${server.baseUrl}/api/students`,
      method: "POST",
      body: JSON.stringify({ name: "   ", group: "2SMIR" }),
    },
    {
      url: `${server.baseUrl}/api/students`,
      method: "POST",
      body: JSON.stringify({ name: existingName.toUpperCase(), group: "2SMIR" }),
    },
    {
      url: `${server.baseUrl}/api/students`,
      method: "POST",
      body: JSON.stringify({ name: "x".repeat(101 * 1024) }),
    },
    {
      url: `${server.baseUrl}/api/students`,
      method: "POST",
      body: '{ "name": ',
    },
  ];

  for (const testCase of cases) {
    const response = await fetch(testCase.url, {
      method: testCase.method,
      headers: { "Content-Type": "application/json" },
      body: testCase.body,
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(await fs.readFile(dataFile, "utf8"), before);
  }
});

test("student routes answer 404 for an unknown or non-numeric id", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");

  for (const [method, id] of [
    ["PUT", "999"],
    ["DELETE", "999"],
    ["PUT", "abc"],
    ["DELETE", "abc"],
  ]) {
    const response = await fetch(`${server.baseUrl}/api/students/${id}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: method === "PUT" ? JSON.stringify({ name: "X" }) : undefined,
    });
    const body = await response.json();
    assert.equal(response.status, 404);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  }

  assert.equal(await fs.readFile(dataFile, "utf8"), before);
});

test("POST /api/practices adds a practice with max id + 1", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const maxId = Math.max(...stored.practices.map((practice) => practice.id));

  const response = await fetch(`${server.baseUrl}/api/practices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "  Nova pràctica  ",
      dueDate: "2026-12-18",
    }),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assertFullPayload(body);
  assert.deepEqual(body.practices.at(-1), {
    id: maxId + 1,
    title: "Nova pràctica",
    dueDate: "2026-12-18",
  });

  const written = JSON.parse(await fs.readFile(dataFile, "utf8"));
  assert.deepEqual(written.practices.at(-1), body.practices.at(-1));
});

test("PUT /api/practices/:id updates title and due date keeping deliveries", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const practice = stored.practices[0];
  const beforeDeliveries = stored.deliveries.filter(
    (delivery) => delivery.practiceId === practice.id,
  );

  const response = await fetch(
    `${server.baseUrl}/api/practices/${practice.id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Títol Nou",
        dueDate: "2026-12-24",
      }),
    },
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assertFullPayload(body);
  assert.deepEqual(
    body.practices.find((entry) => entry.id === practice.id),
    { id: practice.id, title: "Títol Nou", dueDate: "2026-12-24" },
  );
  assert.deepEqual(
    body.deliveries.filter((delivery) => delivery.practiceId === practice.id),
    beforeDeliveries,
  );
});

test("DELETE /api/practices/:id removes the practice and its deliveries", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const practiceId = stored.practices[0].id;

  const response = await fetch(
    `${server.baseUrl}/api/practices/${practiceId}`,
    { method: "DELETE" },
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assertFullPayload(body);
  assert.ok(!body.practices.some((entry) => entry.id === practiceId));
  assert.ok(
    !body.deliveries.some((delivery) => delivery.practiceId === practiceId),
  );

  const written = JSON.parse(await fs.readFile(dataFile, "utf8"));
  assert.ok(!written.practices.some((entry) => entry.id === practiceId));
  assert.ok(
    !written.deliveries.some((delivery) => delivery.practiceId === practiceId),
  );
});

test("invalid practice payloads answer 400 and leave the file unchanged", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");
  const stored = JSON.parse(before);
  const existingTitle = stored.practices[0].title;

  const cases = [
    { title: "   ", dueDate: "2026-12-18" },
    { title: existingTitle.toUpperCase(), dueDate: "2026-12-18" },
    { title: "Data Dolenta", dueDate: "2026-02-30" },
    { title: "Data Dolenta", dueDate: "18/12/2026" },
    { title: "x".repeat(101 * 1024), dueDate: "2026-12-18" },
  ];

  for (const payload of cases) {
    const response = await fetch(`${server.baseUrl}/api/practices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(await fs.readFile(dataFile, "utf8"), before);
  }

  const malformed = await fetch(`${server.baseUrl}/api/practices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{ "title": ',
  });
  const malformedBody = await malformed.json();
  assert.equal(malformed.status, 400);
  assert.equal(typeof malformedBody.error, "string");
  assert.equal(await fs.readFile(dataFile, "utf8"), before);
});

test("practice routes answer 404 for an unknown or non-numeric id", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");

  for (const [method, id] of [
    ["PUT", "999"],
    ["DELETE", "999"],
    ["PUT", "abc"],
    ["DELETE", "abc"],
  ]) {
    const response = await fetch(`${server.baseUrl}/api/practices/${id}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body:
        method === "PUT"
          ? JSON.stringify({ title: "X", dueDate: "2026-12-18" })
          : undefined,
    });
    const body = await response.json();
    assert.equal(response.status, 404);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  }

  assert.equal(await fs.readFile(dataFile, "utf8"), before);
});

test("practice routes never touch data/lliuraments.json", async (t) => {
  const sourceBefore = await fs.readFile(SOURCE_DATA, "utf8");
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));

  await fetch(`${server.baseUrl}/api/practices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Temp", dueDate: "2026-12-18" }),
  });
  await fetch(`${server.baseUrl}/api/practices/${stored.practices[0].id}`, {
    method: "DELETE",
  });

  assert.equal(await fs.readFile(SOURCE_DATA, "utf8"), sourceBefore);
});

function findPendingPair(stored) {
  for (const student of stored.students) {
    for (const practice of stored.practices) {
      const exists = stored.deliveries.some(
        (delivery) =>
          delivery.studentId === student.id &&
          delivery.practiceId === practice.id,
      );
      if (!exists) {
        return { studentId: student.id, practiceId: practice.id };
      }
    }
  }
  throw new Error("fixture has no pending pair");
}

async function putDelivery(baseUrl, payload) {
  return fetch(`${baseUrl}/api/deliveries`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

async function deleteDelivery(baseUrl, payload) {
  return fetch(`${baseUrl}/api/deliveries`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
}

test("PUT /api/deliveries marks a pending pair and returns the full payload", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const pair = findPendingPair(stored);

  const response = await putDelivery(server.baseUrl, {
    studentId: pair.studentId,
    practiceId: pair.practiceId,
    date: "2026-12-18",
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assertFullPayload(body);
  assert.deepEqual(
    body.deliveries.find(
      (delivery) =>
        delivery.studentId === pair.studentId &&
        delivery.practiceId === pair.practiceId,
    ),
    { studentId: pair.studentId, practiceId: pair.practiceId, date: "2026-12-18" },
  );
  assert.equal(body.deliveries.length, stored.deliveries.length + 1);

  const written = JSON.parse(await fs.readFile(dataFile, "utf8"));
  assert.deepEqual(written.deliveries, body.deliveries);
});

test("PUT /api/deliveries rejects invalid payloads with 400 and keeps the file", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");
  const stored = JSON.parse(before);
  const pair = findPendingPair(stored);

  const cases = [
    { practiceId: pair.practiceId, date: "2026-12-18" },
    { studentId: pair.studentId, date: "2026-12-18" },
    { studentId: 1.5, practiceId: pair.practiceId, date: "2026-12-18" },
    { studentId: "1", practiceId: pair.practiceId, date: "2026-12-18" },
    { studentId: pair.studentId, practiceId: 2.5, date: "2026-12-18" },
    { studentId: pair.studentId, practiceId: 0, date: "2026-12-18" },
    { studentId: pair.studentId, practiceId: pair.practiceId },
    { studentId: pair.studentId, practiceId: pair.practiceId, date: "2026-02-30" },
    { studentId: pair.studentId, practiceId: pair.practiceId, date: "18/12/2026" },
    {
      studentId: pair.studentId,
      practiceId: pair.practiceId,
      date: "2026-12-18",
      pad: "x".repeat(101 * 1024),
    },
  ];

  for (const testCase of cases) {
    const response = await putDelivery(server.baseUrl, testCase);
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(await fs.readFile(dataFile, "utf8"), before);
  }

  const malformed = await putDelivery(server.baseUrl, '{ "studentId": ');
  const malformedBody = await malformed.json();
  assert.equal(malformed.status, 400);
  assert.equal(typeof malformedBody.error, "string");
  assert.equal(await fs.readFile(dataFile, "utf8"), before);
});

test("PUT /api/deliveries answers 404 for an unknown student or practice", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");
  const stored = JSON.parse(before);
  const pair = findPendingPair(stored);
  const maxStudentId = Math.max(...stored.students.map((student) => student.id));
  const maxPracticeId = Math.max(
    ...stored.practices.map((practice) => practice.id),
  );

  const cases = [
    { studentId: maxStudentId + 100, practiceId: pair.practiceId, date: "2026-12-18" },
    { studentId: pair.studentId, practiceId: maxPracticeId + 100, date: "2026-12-18" },
  ];

  for (const testCase of cases) {
    const response = await putDelivery(server.baseUrl, testCase);
    const body = await response.json();
    assert.equal(response.status, 404);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(await fs.readFile(dataFile, "utf8"), before);
  }
});

test("PUT /api/deliveries rejects a second mark of the same pair with 409", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const pair = findPendingPair(stored);

  const first = await putDelivery(server.baseUrl, {
    studentId: pair.studentId,
    practiceId: pair.practiceId,
    date: "2026-12-18",
  });
  assert.equal(first.status, 200);

  const afterFirst = await fs.readFile(dataFile, "utf8");

  const second = await putDelivery(server.baseUrl, {
    studentId: pair.studentId,
    practiceId: pair.practiceId,
    date: "2026-12-19",
  });
  const body = await second.json();

  assert.equal(second.status, 409);
  assert.equal(typeof body.error, "string");
  assert.ok(body.error.length > 0);
  assert.equal(await fs.readFile(dataFile, "utf8"), afterFirst);
});

test("delivery routes never touch data/lliuraments.json", async (t) => {
  const sourceBefore = await fs.readFile(SOURCE_DATA, "utf8");
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const pair = findPendingPair(stored);

  await putDelivery(server.baseUrl, {
    studentId: pair.studentId,
    practiceId: pair.practiceId,
    date: "2026-12-18",
  });

  assert.equal(await fs.readFile(SOURCE_DATA, "utf8"), sourceBefore);
});

test("DELETE /api/deliveries removes a marked pair and returns the full payload", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const pair = stored.deliveries[0];
  const beforePayload = await (
    await fetch(`${server.baseUrl}/api/data`)
  ).json();
  const beforeRow = beforePayload.rows.find(
    (row) => row.studentId === pair.studentId,
  );
  const beforePractice = beforePayload.practiceTotals.find(
    (entry) => entry.practiceId === pair.practiceId,
  );

  const response = await deleteDelivery(server.baseUrl, {
    studentId: pair.studentId,
    practiceId: pair.practiceId,
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assertFullPayload(body);
  assert.equal(body.deliveries.length, stored.deliveries.length - 1);
  assert.ok(
    !body.deliveries.some(
      (delivery) =>
        delivery.studentId === pair.studentId &&
        delivery.practiceId === pair.practiceId,
    ),
  );

  const row = body.rows.find((entry) => entry.studentId === pair.studentId);
  assert.deepEqual(
    row.cells.find((cell) => cell.practiceId === pair.practiceId),
    { practiceId: pair.practiceId, status: "pending", date: null },
  );
  assert.equal(row.totals.pending, beforeRow.totals.pending + 1);
  assert.equal(
    row.totals.done + row.totals.late,
    beforeRow.totals.done + beforeRow.totals.late - 1,
  );

  const practice = body.practiceTotals.find(
    (entry) => entry.practiceId === pair.practiceId,
  );
  assert.equal(practice.pending, beforePractice.pending + 1);
  assert.equal(
    practice.done + practice.late,
    beforePractice.done + beforePractice.late - 1,
  );
  assert.equal(
    practice.percent,
    Math.round(((practice.done + practice.late) / body.students.length) * 100),
  );
  assert.ok(practice.percent < beforePractice.percent);

  const written = JSON.parse(await fs.readFile(dataFile, "utf8"));
  assert.deepEqual(written.deliveries, body.deliveries);
});

test("DELETE /api/deliveries rejects invalid payloads with 400 and keeps the file", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");
  const stored = JSON.parse(before);
  const pair = stored.deliveries[0];

  const cases = [
    { practiceId: pair.practiceId },
    { studentId: pair.studentId },
    { studentId: 1.5, practiceId: pair.practiceId },
    { studentId: "1", practiceId: pair.practiceId },
    { studentId: pair.studentId, practiceId: 2.5 },
    { studentId: pair.studentId, practiceId: 0 },
    {
      studentId: pair.studentId,
      practiceId: pair.practiceId,
      pad: "x".repeat(101 * 1024),
    },
  ];

  for (const testCase of cases) {
    const response = await deleteDelivery(server.baseUrl, testCase);
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(await fs.readFile(dataFile, "utf8"), before);
  }

  const malformed = await deleteDelivery(server.baseUrl, '{ "studentId": ');
  const malformedBody = await malformed.json();
  assert.equal(malformed.status, 400);
  assert.equal(typeof malformedBody.error, "string");
  assert.equal(await fs.readFile(dataFile, "utf8"), before);
});

test("DELETE /api/deliveries answers 404 for an unknown or pending pair", async (t) => {
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const before = await fs.readFile(dataFile, "utf8");
  const stored = JSON.parse(before);
  const marked = stored.deliveries[0];
  const pending = findPendingPair(stored);
  const maxStudentId = Math.max(...stored.students.map((student) => student.id));
  const maxPracticeId = Math.max(
    ...stored.practices.map((practice) => practice.id),
  );

  const cases = [
    { studentId: maxStudentId + 100, practiceId: marked.practiceId },
    { studentId: marked.studentId, practiceId: maxPracticeId + 100 },
    pending,
  ];

  for (const testCase of cases) {
    const response = await deleteDelivery(server.baseUrl, testCase);
    const body = await response.json();
    assert.equal(response.status, 404);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
    assert.equal(await fs.readFile(dataFile, "utf8"), before);
  }
});

test("DELETE /api/deliveries never touches data/lliuraments.json", async (t) => {
  const sourceBefore = await fs.readFile(SOURCE_DATA, "utf8");
  const dataFile = await copiedDataFile(t);
  const server = await startServer(dataFile);
  t.after(server.close);

  const stored = JSON.parse(await fs.readFile(dataFile, "utf8"));
  const pair = stored.deliveries[0];

  await deleteDelivery(server.baseUrl, {
    studentId: pair.studentId,
    practiceId: pair.practiceId,
  });

  assert.equal(await fs.readFile(SOURCE_DATA, "utf8"), sourceBefore);
});
