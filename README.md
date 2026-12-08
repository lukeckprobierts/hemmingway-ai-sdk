# hemmingway-ai-sdk

Zero-dependency ESM & TypeScript client and official-style starter examples for [Hemmingway Cloud](https://cloud.hemmingway.io/) (`https://cloud.hemmingway.io/v1`).

Supports chat completions, SSE streaming, tool calling, structured JSON outputs, and model listing via an OpenAI-compatible interface.

## Installation

```bash
npm install github:lukeckprobierts/hemmingway-ai-sdk
```

Or clone directly:

```bash
git clone https://github.com/lukeckprobierts/hemmingway-ai-sdk.git
cd hemmingway-ai-sdk
cp .env.example .env
```

## Quick Start (Node.js / TypeScript)

```js
import { HemmingwayClient } from 'hemmingway-ai-sdk';

const client = new HemmingwayClient({
  apiKey: process.env.HEMMINGWAY_API_KEY,
});

const response = await client.chat.completions.create({
  model: 'qwen4-35b',
  messages: [{ role: 'user', content: 'Summarize QUIC in one paragraph.' }],
});

console.log(response.choices[0].message.content);
```

### Streaming SSE

```js
const stream = await client.chat.completions.create({
  model: 'hemmingway-1.5',
  stream: true,
  messages: [{ role: 'user', content: 'Write an opening paragraph for a short story.' }],
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? '');
}
```

### Tool Calling & Structured Outputs

See [examples/node-quickstart.mjs](examples/node-quickstart.mjs) and [examples/python_quickstart.py](examples/python_quickstart.py) for complete runnable examples covering:

- Function / tool calling (`tools`, `tool_choice`)
- Structured JSON outputs (`response_format: { type: 'json_schema', ... }`)
- Using the official `openai` Python SDK with `base_url="https://cloud.hemmingway.io/v1"`

## Live Models

| Model ID | Description | Context | Max Output |
| --- | --- | ---: | ---: |
| `qwen4-35b` | Ultrafast 1M-context coding, reasoning, and tool calling | 1M | 64k |
| `hemmingway-1.5` | Natural long-form writing model | 256k | 32k |
| `hemmingway-1` | Everyday writing, emails, and dialogue | 256k | 32k |
| `hemmingway-script` | Standard Fountain screenplay generation | 256k | 32k |

Check live metadata anytime via `await client.models.list()` or visit the [Model Directory](https://cloud.hemmingway.io/models/).

## Testing

Runs offline against a local mock HTTP/SSE server using `node:test`:

```bash
npm test
```

## Documentation & Links

- [Hemmingway Cloud](https://cloud.hemmingway.io/) — API platform & key management
- [Integration Guides](https://cloud.hemmingway.io/guides/) — OpenAI SDK, LangChain, Vercel AI SDK, Cursor, Cline, Windsurf
- [Hemmingway](https://hemmingway.io/) — Writing app & desktop suite

## License

[MIT](LICENSE)
