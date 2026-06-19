import { describe, expect, it } from 'vitest';

import { runMentionedAgentsInParallel } from '../../../src/modules/agents/multi-agent-runner.js';

describe('multi-agent runner', () => {
  it('runs multiple mentioned agents in parallel with one shared context package', async () => {
    const calls: string[] = [];
    const result = await runMentionedAgentsInParallel(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        versionId: 'version-1',
        nodeId: 'node-1',
        chatThreadId: 'thread-1',
        userMessageId: 'message-user',
        userMessage: '@Architect 和 @Reviewer 分别回答',
        modePreset: { id: 'mode-software-project', systemPrompt: 'Mode prompt' },
      },
      {
        agentCatalog: {
          getByAlias(alias: string) {
            const agents = {
              Architect: { id: 'agent-software-architect', prompt: 'Architect prompt', modelTierPreference: 'reasoning' as const },
              Reviewer: { id: 'agent-software-reviewer', prompt: 'Reviewer prompt', modelTierPreference: 'reasoning' as const },
            };
            return agents[alias as keyof typeof agents] ?? null;
          },
        },
        contextBuilder: {
          async build(input: { agentIds: readonly string[] }) {
            calls.push(`buildContext:${input.agentIds.join(',')}`);
            return { items: [{ title: 'Current', content: 'Shared context' }], estimatedTokens: 8 };
          },
        },
        agentRunTracker: {
          async start(input: { agentId: string }) {
            calls.push(`startRun:${input.agentId}`);
            return { agentRunId: `run-${input.agentId}` };
          },
          async recordSuccess(input: { agentRunId: string; assistantMessageId: string; candidateChangeSetId?: string }) {
            calls.push(`recordSuccess:${input.agentRunId}:${input.assistantMessageId}:${input.candidateChangeSetId ?? ''}`);
            return { agentRunId: input.agentRunId };
          },
          async recordFailure(input: { agentRunId: string }) {
            calls.push(`recordFailure:${input.agentRunId}`);
            return { agentRunId: input.agentRunId };
          },
        },
        runtime: {
          async invoke(input: { agentPrompt: string }) {
            calls.push(`invoke:${input.agentPrompt}`);
            return { rawOutput: `reply:${input.agentPrompt}`, usage: { outputTokens: 3 } };
          },
        },
        chatMessageRepository: {
          async createAssistantMessage(input: { agentId: string; content: string }) {
            calls.push(`message:${input.agentId}:${input.content}`);
            return { chatMessageId: `message-${input.agentId}` };
          },
          async markAssistantMessageFailed(input: { agentId: string }) {
            calls.push(`messageFailed:${input.agentId}`);
            return { chatMessageId: `message-failed-${input.agentId}` };
          },
        },
      },
    );

    expect(result.agentRuns.map((run) => run.agentId)).toEqual(['agent-software-architect', 'agent-software-reviewer']);
    expect(result.candidateChangeSetId).toBeUndefined();
    expect(calls.filter((call) => call.startsWith('buildContext'))).toEqual([
      'buildContext:agent-software-architect,agent-software-reviewer',
    ]);
    expect(calls).toContain('message:agent-software-architect:reply:Architect prompt');
    expect(calls).toContain('message:agent-software-reviewer:reply:Reviewer prompt');
  });
});
