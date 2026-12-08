import { HemmingwayClient } from '../src/index.mjs';

const client = new HemmingwayClient({
  apiKey: process.env.HEMMINGWAY_API_KEY,
});

// 1. Standard chat completion
const completion = await client.chat.completions.create({
  model: 'qwen4-35b',
  messages: [
    { role: 'system', content: 'Be concise.' },
    { role: 'user', content: 'Explain HTTP/3 in two sentences.' },
  ],
});
console.log('Chat:', completion.choices[0]?.message?.content);

// 2. Streaming SSE
const stream = await client.chat.completions.create({
  model: 'hemmingway-1.5',
  stream: true,
  messages: [{ role: 'user', content: 'Write a 3-sentence opening to a coastal mystery.' }],
});
process.stdout.write('Stream: ');
for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? '');
}
process.stdout.write('\n');

// 3. Tool calling
const toolRes = await client.chat.completions.create({
  model: 'qwen4-35b',
  messages: [{ role: 'user', content: 'What is the weather in Zurich?' }],
  tools: [
    {
      type: 'function',
      function: {
        name: 'get_weather',
        description: 'Get current weather for a city',
        parameters: {
          type: 'object',
          properties: { city: { type: 'string' } },
          required: ['city'],
        },
      },
    },
  ],
});
console.log('Tool calls:', toolRes.choices[0]?.message?.tool_calls);

// 4. Structured JSON output
const jsonRes = await client.chat.completions.create({
  model: 'qwen4-35b',
  messages: [{ role: 'user', content: 'Return a JSON summary of TypeScript.' }],
  response_format: {
    type: 'json_schema',
    json_schema: {
      name: 'language_summary',
      strict: true,
      schema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          typing: { type: 'string' },
        },
        required: ['name', 'typing'],
        additionalProperties: false,
      },
    },
  },
});
console.log('Structured:', jsonRes.choices[0]?.message?.content);
