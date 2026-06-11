import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'x-request-id' as const;

export interface RequestContext {
  readonly request_id: string;
  readonly user_id?: string;
  readonly session_id?: string;
  readonly trace_id?: string;
}

export type HeaderValue = string | readonly string[] | undefined;
export type HeaderMap = Record<string, HeaderValue>;

export interface CreateRequestContextOptions {
  readonly headers?: HeaderMap;
  readonly request_id?: string;
  readonly user_id?: string;
  readonly session_id?: string;
  readonly trace_id?: string;
}

export function createRequestContext(options: CreateRequestContextOptions = {}): RequestContext {
  return {
    request_id:
      normalizeRequestId(options.request_id) ??
      getRequestIdFromHeaders(options.headers ?? {}) ??
      generateRequestId(),
    ...(options.user_id ? { user_id: options.user_id } : {}),
    ...(options.session_id ? { session_id: options.session_id } : {}),
    ...(options.trace_id ? { trace_id: options.trace_id } : {}),
  };
}

export function getRequestIdFromHeaders(headers: HeaderMap): string | undefined {
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === REQUEST_ID_HEADER) {
      return normalizeHeaderValue(value);
    }
  }

  return undefined;
}

export function withRequestId(
  context: Pick<RequestContext, 'request_id'>,
  headers: Record<string, string> = {},
): Record<string, string> {
  return {
    ...headers,
    [REQUEST_ID_HEADER]: context.request_id,
  };
}

function normalizeHeaderValue(value: HeaderValue): string | undefined {
  if (Array.isArray(value)) {
    return normalizeRequestId(value[0]);
  }

  return normalizeRequestId(value);
}

function normalizeRequestId(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function generateRequestId(): string {
  return `req_${Date.now().toString(36)}_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
}
