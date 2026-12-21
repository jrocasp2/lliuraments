import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

const REQUEST_TIMEOUT_MS = 180_000;
const SPEED_PROMPT = 'Write a story of about 200 words about a lighthouse keeper.';
const QUESTIONS = [
  {
    prompt: 'What is 17 times 23? Answer with the number only.',
    test: (text) => text.includes('391'),
  },
  {
    prompt:
      'A class has 28 students. Three quarters of them handed in the assignment, and 5 of those were late. How many handed it in on time? Answer with the number only.',
    test: (text) => text.includes('16'),
  },
  {
    prompt:
      'If March 14 is a Friday, what day of the week is March 31 of the same year? Answer with the day only.',
    test: (text) => text.toLowerCase().includes('monday'),
  },
];

function parseEnv(text) {
  const values = {};
  for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('export ')) line = line.slice(7).trim();
    const index = line.indexOf('=');
    if (index === -1) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (
      value.length >= 2 &&
      ((value[0] === '"' && value.at(-1) === '"') ||
        (value[0] === "'" && value.at(-1) === "'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function readEnv(url) {
  return parseEnv(readFileSync(url, 'utf8'));
}

function loadModels() {
  const settingsUrl = new URL('../cli/settings.env', import.meta.url);
  let settings = {};
  try {
    settings = readEnv(settingsUrl);
  } catch {
    settings = {};
  }

  const baseUrl = (settings.OPENAI_BASE_URL ?? '').trim();
  const apiKey = (settings.OPENAI_API_KEY ?? '').trim();

  if (apiKey === '') {
    console.error(
      'Missing key: write your IETI key in cli/settings.env (OPENAI_API_KEY)',
    );
    process.exit(1);
  }
  if (baseUrl === '') {
    console.error('Missing URL: write OPENAI_BASE_URL in cli/settings.env');
    process.exit(1);
  }

  const models = [
    {
      model: 'active-model',
      url: baseUrl,
      apiKey,
      where: 'course server',
    },
    {
      model: 'deepseek-flash',
      url: baseUrl,
      apiKey,
      where: 'course server',
    },
  ];

  const localUrl = new URL('./local.env', import.meta.url);
  if (existsSync(localUrl)) {
    const local = readEnv(localUrl);
    models.push({
      model: (local.LOCAL_MODEL ?? '').trim(),
      url: (local.LOCAL_BASE_URL ?? '').trim(),
      apiKey: (local.LOCAL_API_KEY ?? '').trim(),
      where: (local.LOCAL_WHERE ?? '').trim(),
    });
  }

  return models;
}

function isConnectionRefused(error) {
  const seen = new Set();
  const pending = [error];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);
    if (current.code === 'ECONNREFUSED') return true;
    if (String(current.message ?? '').includes('ECONNREFUSED')) return true;
    if (Array.isArray(current.errors)) pending.push(...current.errors);
    if (current.cause) pending.push(current.cause);
  }
  return false;
}

function findErrorCode(error) {
  const seen = new Set();
  const pending = [error];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);
    if (typeof current.code === 'string') return current.code;
    if (Array.isArray(current.errors)) pending.push(...current.errors);
    if (current.cause) pending.push(current.cause);
  }
  return '';
}

function networkError(error, aborted) {
  if (aborted) return new Error('timeout');
  if (isConnectionRefused(error)) return new Error('server not reachable');
  const code = findErrorCode(error);
  return new Error(code ? `request failed (${code})` : 'request failed');
}

async function sendRequest(model, prompt) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const started = performance.now();

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (model.apiKey !== '') {
      headers.Authorization = `Bearer ${model.apiKey}`;
    }

    let response;
    try {
      response = await fetch(model.url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: model.model,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0,
          max_tokens: 1500,
          stream: false,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      throw networkError(error, controller.signal.aborted);
    }

    if (!response.ok) {
      await response.text().catch(() => {});
      throw new Error(`HTTP ${response.status}`);
    }

    let text;
    try {
      text = await response.text();
    } catch (error) {
      throw networkError(error, controller.signal.aborted);
    }
    const elapsedSeconds = (performance.now() - started) / 1000;

    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('invalid JSON response');
    }

    return { data, elapsedSeconds };
  } finally {
    clearTimeout(timer);
  }
}

function responseContent(data) {
  const message = data?.choices?.[0]?.message;
  if (!message) throw new Error('invalid response');
  return typeof message.content === 'string' ? message.content : '';
}

function completionTokens(data) {
  const tokens = data?.usage?.completion_tokens;
  if (typeof tokens !== 'number' || !Number.isFinite(tokens)) {
    throw new Error('missing completion tokens');
  }
  return tokens;
}

function stripThink(text) {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '');
}

function roundOneDecimal(value) {
  return Math.round(value * 10) / 10;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

async function benchmarkModel(model) {
  const rawRuns = [];
  const runs = [];
  let correct = 0;
  let error = null;
  let label = 'benchmark';

  try {
    for (let i = 0; i < 3; i += 1) {
      label = `speed ${i + 1}/3`;
      const { data, elapsedSeconds } = await sendRequest(model, SPEED_PROMPT);
      const tokens = completionTokens(data);
      const tps = elapsedSeconds > 0 ? tokens / elapsedSeconds : 0;
      rawRuns.push(tps);
      runs.push(roundOneDecimal(tps));
      console.log(
        `${model.model} | ${label} | ${tps.toFixed(1)} tokens/s | ${elapsedSeconds.toFixed(2)}s`,
      );
    }

    for (let i = 0; i < QUESTIONS.length; i += 1) {
      label = `correct ${i + 1}/3`;
      const question = QUESTIONS[i];
      const { data } = await sendRequest(model, question.prompt);
      const answer = stripThink(responseContent(data));
      const ok = question.test(answer);
      if (ok) correct += 1;
      console.log(`${model.model} | ${label} | ${ok ? 'correct' : 'wrong'}`);
    }
  } catch (caught) {
    error = caught instanceof Error ? caught.message : 'request failed';
    console.log(`${model.model} | ${label} | error: ${error}`);
  }

  const tokensPerSecond =
    rawRuns.length === 3 ? roundOneDecimal(median(rawRuns)) : null;

  return {
    model: model.model,
    where: model.where,
    tokensPerSecond,
    runs,
    correct,
    total: QUESTIONS.length,
    error,
  };
}

function printTable(rows) {
  const headers = ['model', 'where', 'tokens per second', 'correct', 'error'];
  const data = rows.map((row) => [
    row.model,
    row.where,
    row.tokensPerSecond === null ? '-' : row.tokensPerSecond.toFixed(1),
    `${row.correct}/${row.total}`,
    row.error ?? '',
  ]);
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...data.map((row) => String(row[index]).length)),
  );
  const formatRow = (row) =>
    row
      .map((cell, index) => String(cell).padEnd(widths[index]))
      .join('  ')
      .trimEnd();

  console.log('');
  console.log(formatRow(headers));
  console.log(widths.map((width) => '-'.repeat(width)).join('  '));
  for (const row of data) console.log(formatRow(row));
}

async function main() {
  const models = loadModels();
  const rows = [];

  for (const model of models) {
    rows.push(await benchmarkModel(model));
  }

  printTable(rows);

  const output = {
    date: new Date().toISOString(),
    models: rows,
  };
  const resultsUrl = new URL('./results.json', import.meta.url);
  writeFileSync(resultsUrl, `${JSON.stringify(output, null, 2)}\n`);
}

await main();
