import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_FILE_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'data',
  'lliuraments.json',
);

function readData() {
  const rawData = readFileSync(DATA_FILE_PATH, 'utf8');
  const data = JSON.parse(rawData);

  if (
    !Array.isArray(data?.practices) ||
    !Array.isArray(data?.students) ||
    !Array.isArray(data?.deliveries)
  ) {
    throw new Error('invalid data file');
  }

  return data;
}

function toErrorResult(error) {
  return {
    error: error instanceof Error ? error.message : 'unknown error',
  };
}

function normalizeText(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function findStudent(data, studentId) {
  return data.students.find((student) => student.id === studentId);
}

function validateStudentId(data, studentId) {
  if (typeof studentId !== 'number' || !Number.isInteger(studentId)) {
    return { error: 'studentId must be an integer' };
  }

  if (!findStudent(data, studentId)) {
    return { error: 'student not found' };
  }

  return null;
}

export function get_student_by_name(args) {
  try {
    const name = args?.name;

    if (typeof name !== 'string' || name.trim() === '') {
      return { error: 'name must be a non-empty string' };
    }

    const data = readData();
    const normalizedQuery = normalizeText(name);
    const student = data.students.find((candidate) => {
      const normalizedFullName = normalizeText(candidate.name);
      const normalizedFirstName = normalizeText(
        candidate.name.split(/\s+/)[0] ?? '',
      );

      return (
        normalizedFullName === normalizedQuery ||
        normalizedFirstName === normalizedQuery
      );
    });

    return student ?? { error: 'student not found' };
  } catch (error) {
    return toErrorResult(error);
  }
}

export function get_student_summary(args) {
  try {
    const studentId = args?.studentId;
    const data = readData();
    const validationError = validateStudentId(data, studentId);

    if (validationError) {
      return validationError;
    }

    const summary = {
      studentId,
      delivered: 0,
      late: 0,
      pending: 0,
    };

    for (const practice of data.practices) {
      const delivery = data.deliveries.find(
        (candidate) =>
          candidate.studentId === studentId &&
          candidate.practiceId === practice.id,
      );

      if (!delivery || delivery.date === null || delivery.date === undefined) {
        summary.pending += 1;
      } else if (delivery.date > practice.dueDate) {
        summary.late += 1;
      } else {
        summary.delivered += 1;
      }
    }

    return summary;
  } catch (error) {
    return toErrorResult(error);
  }
}

export function get_pending_practices(args) {
  try {
    const studentId = args?.studentId;
    const data = readData();
    const validationError = validateStudentId(data, studentId);

    if (validationError) {
      return validationError;
    }

    const deliveredPracticeIds = new Set(
      data.deliveries
        .filter((delivery) => delivery.studentId === studentId)
        .map((delivery) => delivery.practiceId),
    );

    const practices = data.practices
      .filter((practice) => !deliveredPracticeIds.has(practice.id))
      .map((practice) => ({
        id: practice.id,
        title: practice.title,
        dueDate: practice.dueDate,
      }));

    return { studentId, practices };
  } catch (error) {
    return toErrorResult(error);
  }
}

export const TOOLS = {
  get_student_by_name,
  get_student_summary,
  get_pending_practices,
};

export const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'get_student_by_name',
      description:
        "Use this function to find a student by name when you need the student's id, name and group. The name is matched case-insensitively and accent-insensitively, and the first name alone is accepted. Use the returned id as studentId for get_student_summary and get_pending_practices.",
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: {
            type: 'string',
            description:
              "The student's full name or first name, without case or accent requirements.",
          },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_student_summary',
      description:
        'Use this function to count how many practices a student has delivered on time, delivered late, or not delivered yet. studentId is the id returned by get_student_by_name.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          studentId: {
            type: 'integer',
            description:
              "The student's id, obtained from get_student_by_name.",
          },
        },
        required: ['studentId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_pending_practices',
      description:
        'Use this function to list the practices a student has not delivered yet. studentId is the id returned by get_student_by_name.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          studentId: {
            type: 'integer',
            description:
              "The student's id, obtained from get_student_by_name.",
          },
        },
        required: ['studentId'],
      },
    },
  },
];
