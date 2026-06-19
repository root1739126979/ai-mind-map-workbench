import { AppError } from '../../shared/index.js';

export interface DirectProxyRuntimeConfig {
  readonly endpoint: string;
  readonly timeoutMs: number;
  readonly fetch?: typeof fetch;
}

export interface RuntimeContextPackage {
  readonly items: readonly { readonly title: string; readonly content: string }[];
}

export interface DirectProxyRuntimeRequest {
  readonly modeSystemPrompt: string;
  readonly agentPrompt: string;
  readonly contextPackage: RuntimeContextPackage;
  readonly userMessage: string;
  readonly modelTierPreference: 'fast' | 'balanced' | 'reasoning';
}

export interface DirectProxyRuntimeResponse {
  readonly rawOutput: string;
  readonly structuredOutput?: unknown;
  readonly usage?: Record<string, unknown>;
}

export interface DirectProxyRuntime {
  readonly invoke: (request: DirectProxyRuntimeRequest) => Promise<DirectProxyRuntimeResponse>;
}

export function createDirectProxyRuntime(config: DirectProxyRuntimeConfig): DirectProxyRuntime {
  const fetchImpl = config.fetch ?? fetch;

  return {
    async invoke(request) {
      try {
        const response = await fetchImpl(config.endpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(createDirectProxyPayload(request)),
          signal: AbortSignal.timeout(config.timeoutMs),
        });

        if (!response.ok) {
          throw new AppError({
            code: 'runtime_error',
            message: `Direct proxy runtime failed with HTTP ${response.status}.`,
            retryable: response.status >= 500,
          });
        }

        const payload = (await response.json()) as {
          readonly content?: unknown;
          readonly structuredOutput?: unknown;
          readonly usage?: Record<string, unknown>;
        };
        if (typeof payload.content !== 'string') {
          throw new AppError({ code: 'parse_error', message: 'Direct proxy response content must be a string.' });
        }

        return {
          rawOutput: payload.content,
          structuredOutput: payload.structuredOutput,
          usage: payload.usage,
        };
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        if (isAbortError(error)) {
          throw new AppError({
            code: 'timeout_error',
            message: `Direct proxy runtime timed out after ${config.timeoutMs}ms.`,
            cause: error,
          });
        }
        throw new AppError({ code: 'runtime_error', message: 'Direct proxy runtime request failed.', cause: error });
      }
    },
  };
}

function createDirectProxyPayload(request: DirectProxyRuntimeRequest): Record<string, unknown> {
  return {
    modelTierPreference: request.modelTierPreference,
    messages: [
      { role: 'system', content: `${request.modeSystemPrompt}\n\n${request.agentPrompt}` },
      { role: 'user', content: renderContextPackage(request.contextPackage, request.userMessage) },
    ],
    metadata: { runtimeBoundary: 'direct_proxy', storesBusinessState: false },
  };
}

function renderContextPackage(contextPackage: RuntimeContextPackage, userMessage: string): string {
  const contextText = contextPackage.items.map((item) => `## ${item.title}\n${item.content}`).join('\n\n');
  return `${contextText}\n\n## User Message\n${userMessage}`.trim();
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
