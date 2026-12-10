import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { callModel } from './llm.js';
import { TOOLS } from './tools.js';

const SYSTEM_MESSAGE = {
  role: "system",
  content:
    "You are an assistant for a teacher using a command-line tool about assignment deliveries. The user may write in Catalan, Spanish, or English. Always answer in the same language as the user. You cannot access the data directly. You can only request the available functions. Use function calling when you need information about students, their deliveries or their pending assignments. Never invent data.",
};

export function loadEnvSettings() {
  const currentFilePath = fileURLToPath(import.meta.url);
  const settingsPath = resolve(dirname(currentFilePath), '..', 'settings.env');
  const settingsContent = readFileSync(settingsPath, 'utf8');

  for (const line of settingsContent.split(/\r?\n/)) {
    const trimmedLine = line.trim();

    if (trimmedLine === '' || trimmedLine.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmedLine.indexOf('=');

    if (separatorIndex === -1) {
      continue;
    }

    const variableName = trimmedLine.slice(0, separatorIndex).trim();
    let variableValue = trimmedLine.slice(separatorIndex + 1).trim();

    if (
      (variableValue.startsWith('"') && variableValue.endsWith('"')) ||
      (variableValue.startsWith("'") && variableValue.endsWith("'"))
    ) {
      variableValue = variableValue.slice(1, -1);
    }

    process.env[variableName] = variableValue;
  }
}

loadEnvSettings();

console.log('Lliuraments CLI');

const userQuestion = process.argv.slice(2).join(' ').trim();

if (userQuestion === '') {
  console.log('Usage: npm start -- "question"');
  process.exit(1);
}

console.log('USER MESSAGE', userQuestion);

const messages = [
  SYSTEM_MESSAGE,
  { role: 'user', content: userQuestion },
];

const MAX_MODEL_CALLS = 5;
let modelCallCount = 0;
let finalMessage = null;

while (true) {
  if (modelCallCount >= MAX_MODEL_CALLS) {
    console.error(
      'MODEL CALL LIMIT REACHED: no final response after 5 model calls.',
    );
    process.exitCode = 1;
    break;
  }

  modelCallCount += 1;

  const message = await callModel(messages);

  if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
    messages.push(message);

    for (const toolCall of message.tool_calls) {
      const functionName = toolCall.function.name;
      const functionArguments = toolCall.function.arguments;

      console.log(
        'TOOL CALL DETECTED',
        JSON.stringify(
          { name: functionName, arguments: functionArguments },
          null,
          2,
        ),
      );

      let args;
      let result;

      try {
        args = JSON.parse(functionArguments);
      } catch {
        result = { error: 'invalid JSON arguments' };
      }

      if (!result) {
        result = Object.hasOwn(TOOLS, functionName)
          ? TOOLS[functionName](args)
          : { error: 'unknown function' };
      }

      console.log('FUNCTION EXECUTED', JSON.stringify(result, null, 2));

      const toolMessage = {
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
      };

      messages.push(toolMessage);

      console.log(
        'TOOL RESULT SENT BACK TO MODEL',
        JSON.stringify(toolMessage, null, 2),
      );
    }

    continue;
  }

  if (typeof message.content !== 'string' || message.content.trim() === '') {
    console.error(
      'EMPTY MODEL RESPONSE: no text and no tool calls. If FINISH REASON is length, raise MAX_TOKENS.',
    );
    process.exitCode = 1;
    break;
  }

  finalMessage = message;
  break;
}

if (finalMessage) {
  console.log('FINAL MODEL RESPONSE', finalMessage.content);
}