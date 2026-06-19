import { describe, expect, it } from 'vitest';

import { AppError } from '../../../src/shared/index.js';
import { createDirectProxyRuntime } from '../../../src/modules/ai-runtime/direct-proxy-runtime.js';

describe('direct proxy runtime', () => {
  it('composes mode and agent prompts without giving cc-switch business state ownership', async () => {
    const runtime = createDirectProxyRuntime({
      endpoint: 'https://cc-switch.local/v1/chat/completions',
      timeoutMs: 1000,
      fetch: async (_url, init) => {
        const body = JSON.parse(String(init?.body));
        expect(body.messages[0]).toEqual({ role: 'system', content: 'Mode system prompt\n\nAgent responsibility prompt' });
        expect(body.messages[1].content).toContain('Current node context');
        expect(body.metadata).toEqual({ runtimeBoundary: 'direct_proxy', storesBusinessState: false });
        return new Response(
          JSON.stringify({
            content: 'AI reply',
            structuredOutput: { operations: [] },
            usage: { inputTokens: 10, outputTokens: 2 },
          }),
          { status: 200 },
        );
      },
    });

    await expect(
      runtime.invoke({
        modeSystemPrompt: 'Mode system prompt',
        agentPrompt: 'Agent responsibility prompt',
        contextPackage: { items: [{ title: 'Current', content: 'Current node context' }] },
        userMessage: '请分析',
        modelTierPreference: 'balanced',
      }),
    ).resolves.toEqual({
      rawOutput: 'AI reply',
      structuredOutput: { operations: [] },
      usage: { inputTokens: 10, outputTokens: 2 },
    });
  });

  it('maps direct proxy timeout to a retryable timeout_error', async () => {
    const runtime = createDirectProxyRuntime({
      endpoint: 'https://cc-switch.local/v1/chat/completions',
      timeoutMs: 1,
      fetch: async () => {
        throw new DOMException('aborted', 'AbortError');
      },
    });

    await expect(
      runtime.invoke({
        modeSystemPrompt: 'Mode',
        agentPrompt: 'Agent',
        contextPackage: { items: [] },
        userMessage: 'Hello',
        modelTierPreference: 'fast',
      }),
    ).rejects.toMatchObject({ code: 'timeout_error', retryable: true } satisfies Partial<AppError>);
  });
});
