import { AppError } from '../../shared/index.js';
import { startNodeChat, type NodeChatRepository, type StartNodeChatInput } from './index.js';

export interface SendNodeMessageResult {
  readonly chatThreadId: string;
  readonly userMessageId: string;
  readonly assistantMessageId: string;
  readonly agentRunId: string;
  readonly candidateChangeSetId?: string;
}

export interface SendNodeMessageDependencies {
  readonly nodeChatRepository: NodeChatRepository;
  readonly agentCatalog: {
    readonly getByAlias: (alias: string) =>
      | {
          readonly id: string;
          readonly prompt: string;
          readonly modelTierPreference: 'fast' | 'balanced' | 'reasoning';
        }
      | null;
  };
  readonly modeCatalog: {
    readonly getById: (id: string) => { readonly id: string; readonly systemPrompt: string } | null;
  };
  readonly contextBuilder: {
    readonly build: (input: {
      readonly mindMapId: string;
      readonly branchId: string;
      readonly versionId: string;
      readonly nodeId: string;
      readonly agentId: string;
    }) => Promise<{ readonly items: readonly { readonly title: string; readonly content: string }[]; readonly estimatedTokens?: number }>;
  };
  readonly agentRunTracker: {
    readonly start: (input: {
      readonly agentId: string;
      readonly modePresetId: string;
      readonly mindMapId: string;
      readonly branchId: string;
      readonly versionId: string;
      readonly nodeId: string;
      readonly chatThreadId: string;
      readonly userMessageId: string;
      readonly runtimeType: 'direct_proxy';
      readonly contextPackageSummary: Record<string, unknown>;
      readonly contextPackageHash: string;
    }) => Promise<{ readonly agentRunId: string }>;
    readonly recordSuccess: (input: {
      readonly agentRunId: string;
      readonly assistantMessageId: string;
      readonly candidateChangeSetId?: string;
      readonly rawOutput?: string;
      readonly usage?: Record<string, unknown>;
    }) => Promise<{ readonly agentRunId: string }>;
    readonly recordFailure: (input: {
      readonly agentRunId: string;
      readonly rawOutput?: string;
      readonly errorCode?: string;
      readonly schemaErrors?: readonly string[];
      readonly usage?: Record<string, unknown>;
    }) => Promise<{ readonly agentRunId: string }>;
  };
  readonly runtime: {
    readonly invoke: (input: {
      readonly modeSystemPrompt: string;
      readonly agentPrompt: string;
      readonly contextPackage: { readonly items: readonly { readonly title: string; readonly content: string }[] };
      readonly userMessage: string;
      readonly modelTierPreference: 'fast' | 'balanced' | 'reasoning';
    }) => Promise<{ readonly rawOutput: string; readonly structuredOutput?: unknown; readonly usage?: Record<string, unknown> }>;
  };
  readonly chatMessageRepository: {
    readonly createAssistantMessage: (input: {
      readonly chatThreadId: string;
      readonly content: string;
      readonly agentId: string;
    }) => Promise<{ readonly chatMessageId: string }>;
    readonly markAssistantMessageFailed: (input: {
      readonly chatThreadId: string;
      readonly errorSummary: string;
      readonly agentId: string;
    }) => Promise<{ readonly chatMessageId: string }>;
  };
  readonly candidateRepository: {
    readonly createFromStructuredOutput: (input: {
      readonly mindMapId: string;
      readonly branchId: string;
      readonly baseVersionId: string;
      readonly targetNodeId: string;
      readonly agentRunId: string;
      readonly structuredOutput: unknown;
    }) => Promise<{ readonly candidateChangeSetId: string }>;
  };
}

export async function sendNodeMessage(
  input: StartNodeChatInput,
  dependencies: SendNodeMessageDependencies,
): Promise<SendNodeMessageResult> {
  const startedChat = await startNodeChat(input, dependencies.nodeChatRepository);
  const mention = parseFirstAgentMention(input.message, dependencies.agentCatalog);
  if (!mention) {
    throw new AppError({ code: 'validation_error', message: 'Node chat requires an explicit @Agent mention.' });
  }

  const agent = dependencies.agentCatalog.getByAlias(mention.alias);
  const mode = dependencies.modeCatalog.getById(input.modePresetId);
  if (!agent || !mode) {
    throw new AppError({ code: 'validation_error', message: 'Agent or mode preset not found.' });
  }

  const contextPackage = await dependencies.contextBuilder.build({
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    versionId: input.versionId,
    nodeId: startedChat.selectedNodeId,
    agentId: agent.id,
  });
  const agentRun = await dependencies.agentRunTracker.start({
    agentId: agent.id,
    modePresetId: mode.id,
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    versionId: input.versionId,
    nodeId: startedChat.selectedNodeId,
    chatThreadId: startedChat.chatThreadId,
    userMessageId: startedChat.userMessageId,
    runtimeType: 'direct_proxy',
    contextPackageSummary: {
      itemCount: contextPackage.items.length,
      estimatedTokens: contextPackage.estimatedTokens ?? 0,
    },
    contextPackageHash: createStableContextHash(contextPackage),
  });

  try {
    const runtimeResponse = await dependencies.runtime.invoke({
      modeSystemPrompt: mode.systemPrompt,
      agentPrompt: agent.prompt,
      contextPackage,
      userMessage: input.message,
      modelTierPreference: agent.modelTierPreference,
    });
    const assistantMessage = await dependencies.chatMessageRepository.createAssistantMessage({
      chatThreadId: startedChat.chatThreadId,
      content: runtimeResponse.rawOutput,
      agentId: agent.id,
    });
    const candidate = runtimeResponse.structuredOutput
      ? await dependencies.candidateRepository.createFromStructuredOutput({
          mindMapId: input.mindMapId,
          branchId: input.branchId,
          baseVersionId: input.versionId,
          targetNodeId: startedChat.selectedNodeId,
          agentRunId: agentRun.agentRunId,
          structuredOutput: runtimeResponse.structuredOutput,
        })
      : undefined;

    await dependencies.agentRunTracker.recordSuccess({
      agentRunId: agentRun.agentRunId,
      assistantMessageId: assistantMessage.chatMessageId,
      candidateChangeSetId: candidate?.candidateChangeSetId,
      rawOutput: runtimeResponse.rawOutput,
      usage: runtimeResponse.usage,
    });

    return {
      chatThreadId: startedChat.chatThreadId,
      userMessageId: startedChat.userMessageId,
      assistantMessageId: assistantMessage.chatMessageId,
      agentRunId: agentRun.agentRunId,
      candidateChangeSetId: candidate?.candidateChangeSetId,
    };
  } catch (error) {
    const appError = normalizeError(error);
    const assistantMessage = await dependencies.chatMessageRepository.markAssistantMessageFailed({
      chatThreadId: startedChat.chatThreadId,
      errorSummary: appError.message,
      agentId: agent.id,
    });
    await dependencies.agentRunTracker.recordFailure({
      agentRunId: agentRun.agentRunId,
      errorCode: appError.code,
      schemaErrors: [appError.message],
    });

    return {
      chatThreadId: startedChat.chatThreadId,
      userMessageId: startedChat.userMessageId,
      assistantMessageId: assistantMessage.chatMessageId,
      agentRunId: agentRun.agentRunId,
    };
  }
}

function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }
  return new AppError({ code: 'runtime_error', message: 'Node chat runtime flow failed.', cause: error });
}

function parseFirstAgentMention(
  userMessage: string,
  catalog: SendNodeMessageDependencies['agentCatalog'],
): { readonly alias: string; readonly agentId: string } | null {
  const mentionPattern = /(^|\s)@([A-Za-z0-9_\-\u4e00-\u9fff]+)/g;
  let match: RegExpExecArray | null;

  while ((match = mentionPattern.exec(userMessage)) !== null) {
    const alias = match[2];
    const agent = catalog.getByAlias(alias);
    if (agent) {
      return { alias, agentId: agent.id };
    }
  }

  return null;
}

function createStableContextHash(contextPackage: unknown): string {
  return `ctx-${JSON.stringify(contextPackage).length}`;
}
