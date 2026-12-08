export const DEFAULT_BASE_URL = 'https://cloud.hemmingway.io/v1';

/**
 * Error thrown when the Hemmingway Cloud API returns a non-2xx response.
 */
export class HemmingwayApiError extends Error {
  constructor(message, { status = 0, code = null, type = null, body = null } = {}) {
    super(message);
    this.name = 'HemmingwayApiError';
    this.status = status;
    this.code = code;
    this.type = type;
    this.body = body;
  }
}

async function* iterateSseJson(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const extractEvents = (final = false) => {
    const lines = buffer.split(/\r?\n/);
    buffer = final ? '' : lines.pop() ?? '';
    const events = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(':') || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      events.push(JSON.parse(payload));
    }
    return events;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        for (const event of extractEvents(true)) {
          yield event;
        }
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      for (const event of extractEvents(false)) {
        yield event;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Zero-dependency OpenAI-compatible client for Hemmingway Cloud.
 */
export class HemmingwayClient {
  constructor({
    apiKey = process.env.HEMMINGWAY_API_KEY || '',
    baseUrl = process.env.HEMMINGWAY_BASE_URL || DEFAULT_BASE_URL,
    timeoutMs = 60000,
    defaultHeaders = {},
    fetchImpl = globalThis.fetch,
  } = {}) {
    if (!apiKey) {
      throw new Error('HemmingwayClient requires an apiKey (or HEMMINGWAY_API_KEY env var).');
    }
    if (typeof fetchImpl !== 'function') {
      throw new Error('A Fetch API implementation is required.');
    }

    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timeoutMs = timeoutMs;
    this.defaultHeaders = { ...defaultHeaders };
    this.fetchImpl = fetchImpl;

    this.chat = {
      completions: {
        create: (params, requestOptions) => this._createChatCompletion(params, requestOptions),
      },
    };

    this.models = {
      list: (requestOptions) => this._request('GET', '/models', undefined, requestOptions),
    };
  }

  async _request(method, path, body, { signal, headers = {}, stream = false } = {}) {
    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Request timed out after ${this.timeoutMs}ms`)), this.timeoutMs);

    const onExternalAbort = () => controller.abort(signal?.reason);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        throw signal.reason || new Error('Request aborted');
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await this.fetchImpl(url, {
        method,
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(stream ? { Accept: 'text/event-stream' } : { Accept: 'application/json' }),
          ...this.defaultHeaders,
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (!response.ok) {
        const rawText = await response.text().catch(() => '');
        let parsed = null;
        try {
          parsed = rawText ? JSON.parse(rawText) : null;
        } catch {
          parsed = null;
        }
        const apiErr = parsed?.error || {};
        throw new HemmingwayApiError(
          apiErr.message || `Hemmingway API error (HTTP ${response.status})`,
          {
            status: response.status,
            code: apiErr.code ?? null,
            type: apiErr.type ?? null,
            body: parsed ?? rawText,
          },
        );
      }

      if (stream) {
        if (!response.body) {
          throw new HemmingwayApiError('Streaming response had an empty body', { status: response.status });
        }
        return iterateSseJson(response.body);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
      if (signal) {
        signal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  async _createChatCompletion(params, requestOptions = {}) {
    if (!params || !params.model || !Array.isArray(params.messages)) {
      throw new TypeError('chat.completions.create requires `model` and `messages` array.');
    }
    const isStream = Boolean(params.stream);
    return this._request('POST', '/chat/completions', params, {
      ...requestOptions,
      stream: isStream,
    });
  }
}

export function createClient(options) {
  return new HemmingwayClient(options);
}
