import { describe, expect, it } from 'vitest';

import { createAgentRunTracker } from '../../../src/modules/agent-runs/index.js';

describe('agent run service', () => {
  it('records runtime failure output without creating a candidate change set', async () => {
    const calls: string[] = [];
    const tracker = createAgentRunTracker({
      async createRun(input) {
        calls.push(`create:${input.agentId}:${input.runtimeType}:${input.status}`);
        return { agentRunId: 'run-1' };
      },
      async completeRun(input) {
        calls.push(`complete:${input.agentRunId}:${input.status}:${input.parseStatus}:${input.candidateChangeSetId ?? ''}`);
        return { agentRunId: input.agentRunId };
      },
    });

    const created = await tracker.start({
      agentId: 'agent-software-architect',
      modePresetId: 'mode-software-project',
      mindMapId: 'mind-map-1',
      branchId: 'branch-1',
      versionId: 'version-1',
      nodeId: 'node-1',
      chatThreadId: 'thread-1',
      userMessageId: 'message-user',
      runtimeType: 'direct_proxy',
      contextPackageSummary: { itemCount: 3, estimatedTokens: 1200 },
      contextPackageHash: 'ctx-hash-1',
    });

    await tracker.recordFailure({
      agentRunId: created.agentRunId,
      rawOutput: 'proxy unavailable after timeout',
      errorCode: 'timeout_error',
      schemaErrors: ['runtime timed out before structured payload'],
      durationMs: 30000,
      usage: { inputTokens: 1200, outputTokens: 0 },
    });

    expect(calls).toEqual([
      'create:agent-software-architect:direct_proxy:running',
      'complete:run-1:failed:failed:',
    ]);
  });
});
