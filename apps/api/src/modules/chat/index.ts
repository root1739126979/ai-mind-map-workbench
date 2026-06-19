import { AppError } from '../../shared/index.js';

export interface StartNodeChatInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly versionId: string;
  readonly selectedNodeId?: string | null;
  readonly modePresetId: string;
  readonly message: string;
  readonly createdBy?: string;
}

export interface StartNodeChatResult {
  readonly chatThreadId: string;
  readonly userMessageId: string;
  readonly selectedNodeId: string;
}

export interface NodeChatRepository {
  readonly isNodeVisibleInVersion: (input: {
    readonly mindMapId: string;
    readonly versionId: string;
    readonly nodeId: string;
  }) => Promise<boolean>;
  readonly findOrCreateThread: (input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly versionId: string;
    readonly nodeId: string;
    readonly modePresetId: string;
  }) => Promise<{ readonly chatThreadId: string }>;
  readonly createUserMessage: (input: {
    readonly chatThreadId: string;
    readonly content: string;
    readonly createdBy?: string;
  }) => Promise<{ readonly chatMessageId: string }>;
}

export async function startNodeChat(
  input: StartNodeChatInput,
  repository: NodeChatRepository,
): Promise<StartNodeChatResult> {
  const selectedNodeId = input.selectedNodeId?.trim();
  if (!selectedNodeId) {
    throw new AppError({
      code: 'validation_error',
      message: 'Normal node chat requires a selected node.',
    });
  }

  const message = input.message.trim();
  if (message.length === 0) {
    throw new AppError({ code: 'validation_error', message: 'Chat message must be a non-empty string.' });
  }

  const isVisible = await repository.isNodeVisibleInVersion({
    mindMapId: input.mindMapId,
    versionId: input.versionId,
    nodeId: selectedNodeId,
  });
  if (!isVisible) {
    throw new AppError({
      code: 'validation_error',
      message: `Selected node is not visible in the current version: ${selectedNodeId}`,
    });
  }

  const thread = await repository.findOrCreateThread({
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    versionId: input.versionId,
    nodeId: selectedNodeId,
    modePresetId: input.modePresetId,
  });
  const userMessage = await repository.createUserMessage({
    chatThreadId: thread.chatThreadId,
    content: message,
    createdBy: input.createdBy,
  });

  return {
    chatThreadId: thread.chatThreadId,
    userMessageId: userMessage.chatMessageId,
    selectedNodeId,
  };
}
