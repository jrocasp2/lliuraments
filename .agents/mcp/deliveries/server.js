// MCP server for querying and updating class deliveries.
// Tool logic is kept in pure exported functions for testing; the MCP layer
// only reads and writes the data file and formats tool responses.

import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Resolve the data file from this module's location, not from process.cwd().
const DATA_FILE = fileURLToPath(
  new URL("../../../data/lliuraments.json", import.meta.url),
);

/**
 * Return true when value is a real calendar date in YYYY-MM-DD format.
 */
export function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Return the pending practices for every student, or only for the students
 * in the given group when group is a non-blank string.
 */
export function listPending(data, group) {
  const students = Array.isArray(data?.students) ? data.students : [];
  const practices = Array.isArray(data?.practices) ? data.practices : [];
  const deliveries = Array.isArray(data?.deliveries) ? data.deliveries : [];

  const normalizedGroup = typeof group === "string" ? group.trim() : "";
  const selectedStudents = normalizedGroup
    ? students.filter((student) => student.group === normalizedGroup)
    : students;

  return selectedStudents.map((student) => {
    const deliveredPracticeIds = new Set(
      deliveries
        .filter((delivery) => delivery.studentId === student.id)
        .map((delivery) => delivery.practiceId),
    );
    const pending = practices
      .filter((practice) => !deliveredPracticeIds.has(practice.id))
      .map((practice) => ({
        practiceId: practice.id,
        title: practice.title,
        dueDate: practice.dueDate,
      }));

    return {
      studentId: student.id,
      name: student.name,
      group: student.group,
      pending,
    };
  });
}

/**
 * Return a new data object with a delivery added for the given pair.
 * Throws a descriptive error without changing the input when the student or
 * practice is missing, the date is invalid or the pair is already delivered.
 */
export function addDelivery(data, studentId, practiceId, date) {
  if (!Number.isInteger(studentId)) {
    throw new Error(`Invalid student id: ${studentId}.`);
  }
  if (!Number.isInteger(practiceId)) {
    throw new Error(`Invalid practice id: ${practiceId}.`);
  }

  const student = (data?.students ?? []).find(
    (item) => item.id === studentId,
  );
  if (!student) {
    throw new Error(`Student with id ${studentId} does not exist.`);
  }

  const practice = (data?.practices ?? []).find(
    (item) => item.id === practiceId,
  );
  if (!practice) {
    throw new Error(`Practice with id ${practiceId} does not exist.`);
  }

  if (!isValidDate(date)) {
    throw new Error(
      `Invalid date "${date}": expected a real calendar date in YYYY-MM-DD format.`,
    );
  }

  const deliveries = Array.isArray(data?.deliveries) ? data.deliveries : [];
  if (
    deliveries.some(
      (delivery) =>
        delivery.studentId === studentId &&
        delivery.practiceId === practiceId,
    )
  ) {
    throw new Error(
      `Student ${studentId} (${student.name}) has already delivered practice ${practiceId} (${practice.title}).`,
    );
  }

  return {
    ...data,
    deliveries: [...deliveries, { studentId, practiceId, date }],
  };
}

/**
 * Return a new data object with the given delivery removed.
 * Throws a descriptive error without changing the input when the delivery
 * does not exist.
 */
export function removeDelivery(data, studentId, practiceId) {
  if (!Number.isInteger(studentId)) {
    throw new Error(`Invalid student id: ${studentId}.`);
  }
  if (!Number.isInteger(practiceId)) {
    throw new Error(`Invalid practice id: ${practiceId}.`);
  }

  const deliveries = Array.isArray(data?.deliveries) ? data.deliveries : [];
  const index = deliveries.findIndex(
    (delivery) =>
      delivery.studentId === studentId && delivery.practiceId === practiceId,
  );
  if (index === -1) {
    throw new Error(
      `Delivery for student ${studentId} and practice ${practiceId} does not exist.`,
    );
  }

  return {
    ...data,
    deliveries: [
      ...deliveries.slice(0, index),
      ...deliveries.slice(index + 1),
    ],
  };
}

/**
 * Serialize the data file as indented JSON with a trailing newline.
 */
export function serializeData(data) {
  return `${JSON.stringify(data, null, 2)}\n`;
}

async function readData() {
  const raw = await readFile(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

async function saveData(data) {
  const temporaryFile = `${DATA_FILE}.tmp`;
  await writeFile(temporaryFile, serializeData(data), "utf8");
  await rename(temporaryFile, DATA_FILE);
}

function successResult(value) {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  };
}

function errorResult(error) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [{ type: "text", text: message }],
  };
}

/**
 * Create the MCP server and register the deliveries tools.
 */
export function createServer() {
  const server = new McpServer(
    { name: "deliveries", version: "1.0.0" },
    {
      instructions:
        "Query pending class deliveries and add or remove delivery records in the project's data/lliuraments.json file.",
    },
  );

  server.registerTool(
    "list_pending",
    {
      title: "List pending deliveries",
      description:
        "List each student's pending (not yet delivered) practices, optionally filtered by group.",
      inputSchema: {
        group: z
          .string()
          .optional()
          .describe("Only include students whose group matches this value."),
      },
    },
    async ({ group }) => {
      try {
        const data = await readData();
        return successResult(listPending(data, group));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "add_delivery",
    {
      title: "Add a delivery",
      description:
        "Record a student's delivery of a practice with its submission date and save the data file.",
      inputSchema: {
        studentId: z.number().int().describe("ID of the student."),
        practiceId: z.number().int().describe("ID of the practice."),
        date: z
          .string()
          .describe("Submission date in YYYY-MM-DD format."),
      },
    },
    async ({ studentId, practiceId, date }) => {
      try {
        const data = await readData();
        const updatedData = addDelivery(data, studentId, practiceId, date);
        await saveData(updatedData);
        return successResult({
          message: "Delivery added.",
          delivery: { studentId, practiceId, date },
        });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "remove_delivery",
    {
      title: "Remove a delivery",
      description:
        "Delete a student's delivery of a practice and save the data file.",
      inputSchema: {
        studentId: z.number().int().describe("ID of the student."),
        practiceId: z.number().int().describe("ID of the practice."),
      },
    },
    async ({ studentId, practiceId }) => {
      try {
        const data = await readData();
        const updatedData = removeDelivery(data, studentId, practiceId);
        await saveData(updatedData);
        return successResult({
          message: "Delivery removed.",
          studentId,
          practiceId,
        });
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  return server;
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
