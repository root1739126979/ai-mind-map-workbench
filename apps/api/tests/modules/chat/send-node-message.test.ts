import { describe, expect, it } from 'vitest';

import { sendNodeMessage } from '../../../src/modules/chat/send-node-message.js';
import { AppError } from '../../../src/shared/index.js';

function createBaseDependencies(calls: string[] = []) {
  return {
    nodeChatRepository: {
      async isNodeVisibleInVersion() {
        calls.push('isNodeVisibleInVersion');
        return true;
      },
      async findOrCreateThread() {
        calls.push('findOrCreateThread');
        return { chatThreadId: 'thread-1' };
      },
      async createUserMessage(input: { content: string }) {
        calls.push(`createUserMessage:${input.content}`);
        return { chatMessageId: 'message-user' };
      },
    },
    agentCatalog: {
      getByAlias(alias: string) {
        return alias.toLowerCase() === 'architect'
          ? { id: 'agent-software-architect', prompt: 'Architect prompt', modelTierPreference: 'reasoning' as const }
          : null;
      },
    },
    modeCatalog: {
      getById(id: string) {
        return id === 'mode-software-project' ? { id, systemPrompt: 'Software mode prompt' } : null;
      },
    },
    contextBuilder: {
      async build(input: { agentId: string }) {
        calls.push(`buildContext:${input.agentId}`);
        return { items: [{ title: 'Current', content: 'Current node context' }], estimatedTokens: 10 };
      },
    },
    agentRunTracker: {
      async start(input: { agentId: string }) {
        calls.push(`startRun:${input.agentId}`);
        return { agentRunId: 'run-1' };
      },
      async recordSuccess(input: { agentRunId: string; assistantMessageId: string; candidateChangeSetId?: string }) {
        calls.push(`recordSuccess:${input.agentRunId}:${input.assistantMessageId}:${input.candidateChangeSetId ?? ''}`);
        return { agentRunId: input.agentRunId };
      },
      async recordFailure(input: { agentRunId: string; errorCode?: string }) {
        calls.push(`recordFailure:${input.agentRunId}:${input.errorCode ?? ''}`);
        return { agentRunId: input.agentRunId };
      },
    },
    runtime: {
      async invoke() {
        calls.push('invokeRuntime');
        return {
          rawOutput: 'AI 建议新增节点',
          structuredOutput: { operations: [{ operationType: 'create_node', payload: { title: 'New node' } }] },
          usage: { inputTokens: 10, outputTokens: 5 },
        };
      },
    },
    chatMessageRepository: {
      async createAssistantMessage(input: { content: string; agentId: string }) {
        calls.push(`createAssistantMessage:${input.agentId}:${input.content}`);
        return { chatMessageId: 'message-ai' };
      },
      async markAssistantMessageFailed(input: { chatThreadId: string; errorSummary: string }) {
        calls.push(`markAssistantFailed:${input.chatThreadId}:${input.errorSummary}`);
        return { chatMessageId: 'message-ai-failed' };
      },
    },
    candidateRepository: {
      async createFromStructuredOutput(input: { agentRunId: string; structuredOutput: unknown }) {
        calls.push(`createCandidate:${input.agentRunId}:${JSON.stringify(input.structuredOutput)}`);
        return { candidateChangeSetId: 'candidate-1' };
      },
    },
  };
}

describe('sendNodeMessage', () => {
  it('runs selected node chat through agent runtime and creates a candidate change set', async () => {
    const calls: string[] = [];
    const result = await sendNodeMessage(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        versionId: 'version-1',
        selectedNodeId: 'node-1',
        modePresetId: 'mode-software-project',
        message: '@Architect 请生成节点建议',
        createdBy: 'user-1',
      },
      createBaseDependencies(calls),
    );

    expect(result).toEqual({
      chatThreadId: 'thread-1',
      userMessageId: 'message-user',
      assistantMessageId: 'message-ai',
      agentRunId: 'run-1',
      candidateChangeSetId: 'candidate-1',
    });
    expect(calls).toContain('createCandidate:run-1:{"operations":[{"operationType":"create_node","payload":{"title":"New node"}}]}');
    expect(calls.at(-1)).toBe('recordSuccess:run-1:message-ai:candidate-1');
  });

  it('records runtime failure without creating a candidate change set', async () => {
    const calls: string[] = [];
    const dependencies = createBaseDependencies(calls);
    dependencies.runtime.invoke = async () => {
      calls.push('invokeRuntime');
      throw new AppError({ code: 'timeout_error', message: 'runtime timeout' });
    };

    const result = await sendNodeMessage(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        versionId: 'version-1',
        selectedNodeId: 'node-1',
        modePresetId: 'mode-software-project',
        message: '@Architect 请生成节点建议',
      },
      dependencies,
    );

    expect(result.candidateChangeSetId).toBeUndefined();
    expect(result.assistantMessageId).toBe('message-ai-failed');
    expect(calls).not.toContain(expect.stringContaining('createCandidate'));
    expect(calls.at(-1)).toBe('recordFailure:run-1:timeout_error');
  });
});
