import { TOOL_DEFINITIONS } from './tools.js';

export async function callModel(messages) {
  const baseUrl = process.env.OPENAI_BASE_URL?.trim();
  const apiKey = (process.env.OPENAI_API_KEY ?? '').trim();
  const model = process.env.OPENAI_MODEL?.trim();
  const temperature = process.env.TEMPERATURE;
  const maxTokens = process.env.MAX_TOKENS;

  if (!baseUrl) {
    throw new Error('OPENAI_BASE_URL is not set');
  }

  if (!model) {
    throw new Error('OPENAI_MODEL is not set');
  }

  const headers = {
    'Content-Type': 'application/json',
  };

  if (apiKey !== '') {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const requestBody = {
    model,
    messages,
    tools: TOOL_DEFINITIONS,
    tool_choice: 'auto',
    temperature: Number(temperature),
    max_tokens: Number(maxTokens),
  };

  console.log('REQUEST SENT TO MODEL', JSON.stringify(requestBody, null, 2));

  const response = await fetch(baseUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const responseText = await response.text();
    throw new Error(
      `Model request failed with status ${response.status}: ${responseText}`,
    );
  }

  const data = await response.json();
  const message = data.choices[0].message;

  console.log('MODEL RESPONSE', JSON.stringify(message, null, 2));
  console.log('FINISH REASON', data.choices[0].finish_reason);

  return message;
}
