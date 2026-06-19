import { describe, expect, it } from 'vitest';

import { startNodeChat } from '../../../src/modules/chat/index.js';

function createRepository() {
  const calls: string[] = [];

  return {
    calls,
    repository: {
      async isNodeVisibleInVersion(input: { mindMapId: string; versionId: string; nodeId: string }) {
        calls.push(`isNodeVisibleInVersion:${input.mindMapId}:${input.versionId}:${input.nodeId}`);
        return input.nodeId === 'node-visible';
      },
      async findOrCreateThread(input: {
        mindMapId: string;
        branchId: string;
        versionId: string;
        nodeId: string;
        modePresetId: string;
      }) {
        calls.push(`findOrCreateThread:${input.mindMapId}:${input.branchId}:${input.versionId}:${input.nodeId}:${input.modePresetId}`);
        return { chatThreadId: 'thread-1' };
      },
      async createUserMessage(input: { chatThreadId: string; content: string; createdBy?: string }) {
        calls.push(`createUserMessage:${input.chatThreadId}:${input.content}:${input.createdBy ?? ''}`);
        return { chatMessageId: 'message-1' };
      },
    },
  };
}

describe('startNodeChat', () => {
  it('rejects normal node chat without a selected node', async () => {
    const { repository } = createRepository();

    await expect(
      startNodeChat(
        {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          versionId: 'version-1',
          selectedNodeId: null,
          modePresetId: 'mode-general-inspiration',
          message: 'Hello',
        },
        repository,
      ),
    ).rejects.toThrow(/selected node/i);
  });

  it('creates a node chat thread and stores the user message for a visible node', async () => {
    const { calls, repository } = createRepository();

    const result = await startNodeChat(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        versionId: 'version-1',
        selectedNodeId: 'node-visible',
        modePresetId: 'mode-software-project',
        message: '  @Architect 请分析  ',
        createdBy: 'user-1',
      },
      repository,
    );

    expect(result).toEqual({ chatThreadId: 'thread-1', userMessageId: 'message-1', selectedNodeId: 'node-visible' });
    expect(calls).toEqual([
      'isNodeVisibleInVersion:mind-map-1:version-1:node-visible',
      'findOrCreateThread:mind-map-1:branch-1:version-1:node-visible:mode-software-project',
      'createUserMessage:thread-1:@Architect 请分析:user-1',
    ]);
  });

  it('rejects node chat when the selected node is not visible in the version', async () => {
    const { repository } = createRepository();

    await expect(
      startNodeChat(
        {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          versionId: 'version-1',
          selectedNodeId: 'node-hidden',
          modePresetId: 'mode-general-inspiration',
          message: 'Hello',
        },
        repository,
      ),
    ).rejects.toThrow(/not visible/i);
  });
});
