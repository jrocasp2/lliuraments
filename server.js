// HTTP server and JSON API. Node built-in modules only.
// Exports createServer(dataFile), which returns a server without listening.

import { createServer as createHttpServer } from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildGrid,
  addStudent,
  updateStudent,
  deleteStudent,
  addPractice,
  updatePractice,
  deletePractice,
  markDelivery,
  unmarkDelivery,
} from "./webs/lliuraments.js";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WEBS_DIR = path.join(ROOT_DIR, "webs");
const DEFAULT_DATA_FILE = path.join(ROOT_DIR, "data", "lliuraments.json");

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendNotFound(res) {
  sendJson(res, 404, { error: "Not found" });
}

function localToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function validateData(data) {
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return false;
  }
  return ["practices", "students", "deliveries"].every(
    (key) => data[key] === undefined || Array.isArray(data[key]),
  );
}

function normalizeData(data) {
  return {
    practices: Array.isArray(data.practices) ? data.practices : [],
    students: Array.isArray(data.students) ? data.students : [],
    deliveries: Array.isArray(data.deliveries) ? data.deliveries : [],
  };
}

function payloadFor(data) {
  const normalized = normalizeData(data);
  const grid = buildGrid(normalized, localToday());
  return {
    students: normalized.students,
    practices: normalized.practices,
    deliveries: normalized.deliveries,
    rows: grid.rows,
    practiceTotals: grid.practiceTotals,
  };
}

const MAX_BODY_BYTES = 100 * 1024;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

/**
 * Read the request body. Bodies over 100 kB are drained and rejected with a
 * 400 status so the client still receives a proper error response.
 */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) {
        chunks.push(chunk);
      }
    });
    req.on("end", () => {
      if (size > MAX_BODY_BYTES) {
        reject(httpError(400, "Request body too large"));
        return;
      }
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}

/** Read and validate the data file, creating an empty one on first run. */
async function loadData(dataFile) {
  let data;
  try {
    data = await readData(dataFile);
  } catch (error) {
    if (error.status === 400) {
      throw error;
    }
    if (error.code === "ENOENT") {
      data = { practices: [], students: [], deliveries: [] };
      try {
        await writeJsonFile(dataFile, data);
      } catch {
        throw httpError(500, "Could not write data file");
      }
    } else {
      throw httpError(500, "Could not read data file");
    }
  }

  if (!validateData(data)) {
    throw httpError(400, "Invalid data");
  }
  return normalizeData(data);
}

async function handleAddStudent(req, res, dataFile) {
  let raw;
  try {
    raw = await readBody(req);
  } catch (error) {
    return sendJson(res, error.status ?? 400, { error: error.message });
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Malformed JSON" });
  }

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = addStudent(current, input);
  if (!result.ok) {
    return sendJson(res, 400, { error: "Invalid student data" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function handleUpdateStudent(req, res, dataFile, id) {
  let raw;
  try {
    raw = await readBody(req);
  } catch (error) {
    return sendJson(res, error.status ?? 400, { error: error.message });
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Malformed JSON" });
  }

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = updateStudent(current, id, input);
  if (!result.ok) {
    if (result.reason === "missing") {
      return sendJson(res, 404, { error: "Student not found" });
    }
    return sendJson(res, 400, { error: "Invalid student data" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function handleDeleteStudent(req, res, dataFile, id) {
  req.resume();

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = deleteStudent(current, id);
  if (!result.ok) {
    return sendJson(res, 404, { error: "Student not found" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function handleAddPractice(req, res, dataFile) {
  let raw;
  try {
    raw = await readBody(req);
  } catch (error) {
    return sendJson(res, error.status ?? 400, { error: error.message });
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Malformed JSON" });
  }

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = addPractice(current, input);
  if (!result.ok) {
    return sendJson(res, 400, { error: "Invalid practice data" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function handleUpdatePractice(req, res, dataFile, id) {
  let raw;
  try {
    raw = await readBody(req);
  } catch (error) {
    return sendJson(res, error.status ?? 400, { error: error.message });
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Malformed JSON" });
  }

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = updatePractice(current, id, input);
  if (!result.ok) {
    if (result.reason === "missing") {
      return sendJson(res, 404, { error: "Practice not found" });
    }
    return sendJson(res, 400, { error: "Invalid practice data" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function handleDeletePractice(req, res, dataFile, id) {
  req.resume();

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = deletePractice(current, id);
  if (!result.ok) {
    return sendJson(res, 404, { error: "Practice not found" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function handleMarkDelivery(req, res, dataFile) {
  let raw;
  try {
    raw = await readBody(req);
  } catch (error) {
    return sendJson(res, error.status ?? 400, { error: error.message });
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Malformed JSON" });
  }

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = markDelivery(current, input);
  if (!result.ok) {
    if (result.reason === "missing") {
      return sendJson(res, 404, { error: "Student or practice not found" });
    }
    if (result.reason === "locked") {
      return sendJson(res, 409, { error: "Delivery already marked" });
    }
    return sendJson(res, 400, { error: "Invalid delivery data" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function handleUnmarkDelivery(req, res, dataFile) {
  let raw;
  try {
    raw = await readBody(req);
  } catch (error) {
    return sendJson(res, error.status ?? 400, { error: error.message });
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Malformed JSON" });
  }

  let current;
  try {
    current = await loadData(dataFile);
  } catch (error) {
    return sendJson(res, error.status ?? 500, { error: error.message });
  }

  const result = unmarkDelivery(current, input);
  if (!result.ok) {
    if (result.reason === "missing") {
      return sendJson(res, 404, { error: "Delivery not found" });
    }
    return sendJson(res, 400, { error: "Invalid delivery data" });
  }
  return saveAndRespond(res, dataFile, result.data);
}

async function saveAndRespond(res, dataFile, data) {
  try {
    await writeJsonFile(dataFile, data);
  } catch {
    return sendJson(res, 500, { error: "Could not write data file" });
  }
  let payload;
  try {
    payload = payloadFor(data);
  } catch {
    return sendJson(res, 400, { error: "Invalid data" });
  }
  return sendJson(res, 200, payload);
}

async function writeJsonFile(dataFile, data) {
  const dir = path.dirname(dataFile);
  await fs.mkdir(dir, { recursive: true });
  const temporary = `${dataFile}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  await fs.rename(temporary, dataFile);
}

async function readData(dataFile) {
  const raw = await fs.readFile(dataFile, "utf8");
  try {
    return JSON.parse(raw);
  } catch (error) {
    const invalid = new Error(`Invalid JSON: ${error.message}`);
    invalid.status = 400;
    throw invalid;
  }
}

function resolveStaticPath(rawPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(rawPath.split("?")[0] || "/");
  } catch {
    return null;
  }
  if (pathname.includes("\0")) {
    return null;
  }
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const resolved = path.resolve(WEBS_DIR, relative);
  if (resolved !== WEBS_DIR && !resolved.startsWith(`${WEBS_DIR}${path.sep}`)) {
    return null;
  }
  return resolved;
}

async function serveStatic(res, rawPath) {
  const filePath = resolveStaticPath(rawPath);
  if (!filePath) {
    return sendNotFound(res);
  }
  let content;
  try {
    content = await fs.readFile(filePath);
  } catch {
    return sendNotFound(res);
  }
  const contentType =
    CONTENT_TYPES[path.extname(filePath).toLowerCase()] ??
    "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": content.length,
  });
  res.end(content);
}

export function createServer(dataFile) {
  return createHttpServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");

    let pathname;
    try {
      pathname = decodeURIComponent(req.url.split("?")[0] || "/");
    } catch {
      return sendNotFound(res);
    }

    if (req.method === "GET" && pathname === "/api/data") {
      let normalized;
      try {
        normalized = await loadData(dataFile);
      } catch (error) {
        return sendJson(res, error.status ?? 500, { error: error.message });
      }
      let payload;
      try {
        payload = payloadFor(normalized);
      } catch {
        return sendJson(res, 400, { error: "Invalid data" });
      }
      return sendJson(res, 200, payload);
    }

    if (req.method === "POST" && pathname === "/api/students") {
      return handleAddStudent(req, res, dataFile);
    }

    if (
      (req.method === "PUT" || req.method === "DELETE") &&
      pathname.startsWith("/api/students/")
    ) {
      const rawId = pathname.slice("/api/students/".length);
      const id = /^\d+$/.test(rawId) ? Number(rawId) : null;
      if (id === null) {
        req.resume();
        return sendNotFound(res);
      }
      if (req.method === "PUT") {
        return handleUpdateStudent(req, res, dataFile, id);
      }
      return handleDeleteStudent(req, res, dataFile, id);
    }

    if (req.method === "POST" && pathname === "/api/practices") {
      return handleAddPractice(req, res, dataFile);
    }

    if (
      (req.method === "PUT" || req.method === "DELETE") &&
      pathname.startsWith("/api/practices/")
    ) {
      const rawId = pathname.slice("/api/practices/".length);
      const id = /^\d+$/.test(rawId) ? Number(rawId) : null;
      if (id === null) {
        req.resume();
        return sendNotFound(res);
      }
      if (req.method === "PUT") {
        return handleUpdatePractice(req, res, dataFile, id);
      }
      return handleDeletePractice(req, res, dataFile, id);
    }

    if (req.method === "PUT" && pathname === "/api/deliveries") {
      return handleMarkDelivery(req, res, dataFile);
    }

    if (req.method === "DELETE" && pathname === "/api/deliveries") {
      return handleUnmarkDelivery(req, res, dataFile);
    }

    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return sendNotFound(res);
    }

    if (req.method !== "GET") {
      return sendNotFound(res);
    }

    return serveStatic(res, req.url);
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  createServer(DEFAULT_DATA_FILE).listen(port, () => {
    console.log(`Lliuraments running at http://localhost:${port}`);
  });
}
