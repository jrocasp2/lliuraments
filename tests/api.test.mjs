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
