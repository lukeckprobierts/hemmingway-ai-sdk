export const DEFAULT_BASE_URL: 'https://cloud.hemmingway.io/v1';

export type HemmingwayModelId =
  | 'qwen4-35b'
  | 'hemmingway-1.5'
  | 'hemmingway-1'
  | 'hemmingway-script'
  | (string & {});

export type ChatRole = 'system' | 'developer' | 'user' | 'assistant' | 'tool';

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatMessage {
  role: ChatRole;
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
}

export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
    strict?: boolean;
  };
}

export type ResponseFormat =
  | { type: 'text' }
  | { type: 'json_object' }
  | {
      type: 'json_schema';
      json_schema: {
        name: string;
        description?: string;
        schema: Record<string, unknown>;
        strict?: boolean;
      };
    };

export interface ChatCompletionRequestBase {
  model: HemmingwayModelId;
  messages: ChatMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  stop?: string | string[];
  tools?: ToolDefinition[];
  tool_choice?: 'none' | 'auto' | 'required' | { type: 'function'; function: { name: string } };
  response_format?: ResponseFormat;
  stream_options?: { include_usage?: boolean };
  [key: string]: unknown;
}

export interface ChatCompletionRequestNonStream extends ChatCompletionRequestBase {
  stream?: false;
}

export interface ChatCompletionRequestStream extends ChatCompletionRequestBase {
  stream: true;
}

export interface UsageInfo {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface ChatCompletionResponse {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: ChatMessage;
    finish_reason: string | null;
  }>;
  usage?: UsageInfo;
}

export interface ChatCompletionChunk {
  id: string;
  object: 'chat.completion.chunk';
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: Partial<ChatMessage> & { reasoning_content?: string };
    finish_reason: string | null;
  }>;
  usage?: UsageInfo | null;
}

export interface ModelListResponse {
  object: 'list';
  data: Array<{
    id: string;
    object: 'model';
    owned_by?: string;
    [key: string]: unknown;
  }>;
}

export interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface HemmingwayClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  defaultHeaders?: Record<string, string>;
  fetchImpl?: typeof fetch;
}

export class HemmingwayApiError extends Error {
  status: number;
  code: string | null;
  type: string | null;
  body: unknown;

  constructor(
    message: string,
    details?: { status?: number; code?: string | null; type?: string | null; body?: unknown },
  );
}

export class HemmingwayClient {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  defaultHeaders: Record<string, string>;

  constructor(options?: HemmingwayClientOptions);

  chat: {
    completions: {
      create(
        params: ChatCompletionRequestNonStream,
        requestOptions?: RequestOptions,
      ): Promise<ChatCompletionResponse>;
      create(
        params: ChatCompletionRequestStream,
        requestOptions?: RequestOptions,
      ): Promise<AsyncGenerator<ChatCompletionChunk, void, unknown>>;
    };
  };

  models: {
    list(requestOptions?: RequestOptions): Promise<ModelListResponse>;
  };
}

export function createClient(options?: HemmingwayClientOptions): HemmingwayClient;
