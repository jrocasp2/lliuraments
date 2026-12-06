// HTTP server and JSON API. Node built-in modules only.
// Exports createServer(dataFile), which returns a server without listening.

import { createServer as createHttpServer } from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildGrid } from "./webs/lliuraments.js";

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
      let data;
      try {
        data = await readData(dataFile);
      } catch (error) {
        if (error.status === 400) {
          return sendJson(res, 400, { error: error.message });
        }
        if (error.code === "ENOENT") {
          data = { practices: [], students: [], deliveries: [] };
          try {
            await writeJsonFile(dataFile, data);
          } catch {
            return sendJson(res, 500, { error: "Could not write data file" });
          }
        } else {
          return sendJson(res, 500, { error: "Could not read data file" });
        }
      }

      if (!validateData(data)) {
        return sendJson(res, 400, { error: "Invalid data" });
      }

      const normalized = normalizeData(data);
      let grid;
      try {
        grid = buildGrid(normalized, localToday());
      } catch {
        return sendJson(res, 400, { error: "Invalid data" });
      }
      return sendJson(res, 200, {
        students: normalized.students,
        practices: normalized.practices,
        deliveries: normalized.deliveries,
        rows: grid.rows,
        practiceTotals: grid.practiceTotals,
      });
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
