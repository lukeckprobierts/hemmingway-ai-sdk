import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createClient, DEFAULT_BASE_URL, HemmingwayApiError, HemmingwayClient } from '../src/index.mjs';

function startMockServer() {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const body = rawBody ? JSON.parse(rawBody) : null;
    requests.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body,
    });

    if (req.headers.authorization !== 'Bearer valid_test_key') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: {
            message: 'Invalid API key',
            type: 'authentication_error',
            code: 'invalid_api_key',
          },
        }),
      );
      return;
    }

    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          object: 'list',
          data: [
            { id: 'qwen4-35b', object: 'model', owned_by: 'hemmingway' },
            { id: 'hemmingway-1.5', object: 'model', owned_by: 'hemmingway' },
          ],
        }),
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      if (body?.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' });
        res.write('data: {"id":"cmpl-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"Hello"},"finish_reason":null}]}\n');
        res.write('\n');
        res.write('data: {"id":"cmpl-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":" world"},"finish_reason":"stop"}]}\n\n');
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 'cmpl-1',
          object: 'chat.completion',
          created: 1700000000,
          model: body.model,
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: body.response_format ? '{"ok":true}' : null,
                tool_calls: body.tools
                  ? [
                      {
                        id: 'call_1',
                        type: 'function',
                        function: { name: body.tools[0].function.name, arguments: '{"city":"Zurich"}' },
                      },
                    ]
                  : undefined,
              },
              finish_reason: body.tools ? 'tool_calls' : 'stop',
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 4, total_tokens: 14 },
        }),
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'Not found' } }));
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}/v1`,
        requests,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test('HemmingwayClient validates apiKey and exposes default baseUrl', () => {
  const prev = process.env.HEMMINGWAY_API_KEY;
  delete process.env.HEMMINGWAY_API_KEY;
  try {
    assert.throws(() => new HemmingwayClient({}), /requires an apiKey/i);
    assert.equal(DEFAULT_BASE_URL, 'https://cloud.hemmingway.io/v1');
  } finally {
    if (prev !== undefined) process.env.HEMMINGWAY_API_KEY = prev;
  }
});

test('chat.completions.create sends auth header, tools, and structured response_format', async () => {
  const srv = await startMockServer();
  try {
    const client = createClient({ apiKey: 'valid_test_key', baseUrl: srv.baseUrl });
    const res = await client.chat.completions.create({
      model: 'qwen4-35b',
      messages: [{ role: 'user', content: 'Weather in Zurich?' }],
      tools: [
        {
          type: 'function',
          function: {
            name: 'get_weather',
            parameters: { type: 'object', properties: { city: { type: 'string' } } },
          },
        },
      ],
      response_format: { type: 'json_object' },
    });

    assert.equal(res.model, 'qwen4-35b');
    assert.equal(res.choices[0].message.tool_calls[0].function.name, 'get_weather');
    assert.equal(res.choices[0].message.content, '{"ok":true}');
    assert.equal(srv.requests[0].headers.authorization, 'Bearer valid_test_key');
    assert.equal(srv.requests[0].body.response_format.type, 'json_object');
  } finally {
    await srv.close();
  }
});

test('chat.completions.create streams SSE chunks as AsyncGenerator', async () => {
  const srv = await startMockServer();
  try {
    const client = new HemmingwayClient({ apiKey: 'valid_test_key', baseUrl: srv.baseUrl });
    const stream = await client.chat.completions.create({
      model: 'hemmingway-1.5',
      stream: true,
      messages: [{ role: 'user', content: 'Say hi' }],
    });

    let text = '';
    let count = 0;
    for await (const chunk of stream) {
      count += 1;
      text += chunk.choices[0]?.delta?.content ?? '';
    }
    assert.equal(count, 2);
    assert.equal(text, 'Hello world');
  } finally {
    await srv.close();
  }
});

test('models.list retrieves available models', async () => {
  const srv = await startMockServer();
  try {
    const client = new HemmingwayClient({ apiKey: 'valid_test_key', baseUrl: srv.baseUrl });
    const models = await client.models.list();
    assert.equal(models.object, 'list');
    assert.equal(models.data[0].id, 'qwen4-35b');
  } finally {
    await srv.close();
  }
});

test('non-2xx API responses throw HemmingwayApiError with status and code', async () => {
  const srv = await startMockServer();
  try {
    const client = new HemmingwayClient({ apiKey: 'wrong_key', baseUrl: srv.baseUrl });
    await assert.rejects(
      () =>
        client.chat.completions.create({
          model: 'qwen4-35b',
          messages: [{ role: 'user', content: 'Hi' }],
        }),
      (err) => {
        assert.ok(err instanceof HemmingwayApiError);
        assert.equal(err.status, 401);
        assert.equal(err.code, 'invalid_api_key');
        assert.equal(err.type, 'authentication_error');
        return true;
      },
    );
  } finally {
    await srv.close();
  }
});
