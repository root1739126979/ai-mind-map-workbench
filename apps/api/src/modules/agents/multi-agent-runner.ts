import { AppError } from '../../shared/index.js';

export interface MultiAgentRunnerInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly versionId: string;
  readonly nodeId: string;
  readonly chatThreadId: string;
  readonly userMessageId: string;
  readonly userMessage: string;
  readonly modePreset: { readonly id: string; readonly systemPrompt: string };
}

export interface MultiAgentProfile {
  readonly id: string;
  readonly prompt: string;
  readonly modelTierPreference: 'fast' | 'balanced' | 'reasoning';
}

export interface MultiAgentRunnerDependencies {
  readonly agentCatalog: {
    readonly getByAlias: (alias: string) => MultiAgentProfile | null;
  };
  readonly contextBuilder: {
    readonly build: (input: {
      readonly mindMapId: string;
      readonly branchId: string;
      readonly versionId: string;
      readonly nodeId: string;
      readonly agentIds: readonly string[];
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
      readonly rawOutput?: string;
      readonly usage?: Record<string, unknown>;
    }) => Promise<{ readonly agentRunId: string }>;
    readonly recordFailure: (input: {
      readonly agentRunId: string;
      readonly errorCode?: string;
      readonly schemaErrors?: readonly string[];
    }) => Promise<{ readonly agentRunId: string }>;
  };
  readonly runtime: {
    readonly invoke: (input: {
      readonly modeSystemPrompt: string;
      readonly agentPrompt: string;
      readonly contextPackage: { readonly items: readonly { readonly title: string; readonly content: string }[] };
      readonly userMessage: string;
      readonly modelTierPreference: 'fast' | 'balanced' | 'reasoning';
    }) => Promise<{ readonly rawOutput: string; readonly usage?: Record<string, unknown> }>;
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
}

export interface MultiAgentRunSummary {
  readonly agentId: string;
  readonly agentRunId: string;
  readonly assistantMessageId: string;
  readonly status: 'completed' | 'failed';
}

export interface MultiAgentRunnerResult {
  readonly agentRuns: readonly MultiAgentRunSummary[];
  readonly candidateChangeSetId?: string;
}

export async function runMentionedAgentsInParallel(
  input: MultiAgentRunnerInput,
  dependencies: MultiAgentRunnerDependencies,
): Promise<MultiAgentRunnerResult> {
  const agents = parseMentionedAgents(input.userMessage, dependencies.agentCatalog);
  if (agents.length === 0) {
    throw new AppError({ code: 'validation_error', message: 'Multi-agent run requires at least one valid @Agent mention.' });
  }

  const contextPackage = await dependencies.contextBuilder.build({
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    versionId: input.versionId,
    nodeId: input.nodeId,
    agentIds: agents.map((agent) => agent.id),
  });
  const contextPackageHash = `ctx-${JSON.stringify(contextPackage).length}`;
  const contextPackageSummary = { itemCount: contextPackage.items.length, estimatedTokens: contextPackage.estimatedTokens ?? 0 };

  const agentRuns = await Promise.all(
    agents.map(async (agent): Promise<MultiAgentRunSummary> => {
      const agentRun = await dependencies.agentRunTracker.start({
        agentId: agent.id,
        modePresetId: input.modePreset.id,
        mindMapId: input.mindMapId,
        branchId: input.branchId,
        versionId: input.versionId,
        nodeId: input.nodeId,
        chatThreadId: input.chatThreadId,
        userMessageId: input.userMessageId,
        runtimeType: 'direct_proxy',
        contextPackageSummary,
        contextPackageHash,
      });

      try {
        const runtimeResponse = await dependencies.runtime.invoke({
          modeSystemPrompt: input.modePreset.systemPrompt,
          agentPrompt: agent.prompt,
          contextPackage,
          userMessage: input.userMessage,
          modelTierPreference: agent.modelTierPreference,
        });
        const assistantMessage = await dependencies.chatMessageRepository.createAssistantMessage({
          chatThreadId: input.chatThreadId,
          content: runtimeResponse.rawOutput,
          agentId: agent.id,
        });
        await dependencies.agentRunTracker.recordSuccess({
          agentRunId: agentRun.agentRunId,
          assistantMessageId: assistantMessage.chatMessageId,
          rawOutput: runtimeResponse.rawOutput,
          usage: runtimeResponse.usage,
        });
        return {
          agentId: agent.id,
          agentRunId: agentRun.agentRunId,
          assistantMessageId: assistantMessage.chatMessageId,
          status: 'completed',
        };
      } catch (error) {
        const appError = error instanceof AppError ? error : new AppError({ code: 'runtime_error', message: 'Agent runtime failed.', cause: error });
        const assistantMessage = await dependencies.chatMessageRepository.markAssistantMessageFailed({
          chatThreadId: input.chatThreadId,
          errorSummary: appError.message,
          agentId: agent.id,
        });
        await dependencies.agentRunTracker.recordFailure({
          agentRunId: agentRun.agentRunId,
          errorCode: appError.code,
          schemaErrors: [appError.message],
        });
        return {
          agentId: agent.id,
          agentRunId: agentRun.agentRunId,
          assistantMessageId: assistantMessage.chatMessageId,
          status: 'failed',
        };
      }
    }),
  );

  return { agentRuns };
}

function parseMentionedAgents(
  userMessage: string,
  catalog: MultiAgentRunnerDependencies['agentCatalog'],
): readonly MultiAgentProfile[] {
  const agents: MultiAgentProfile[] = [];
  const seenAgentIds = new Set<string>();
  const mentionPattern = /(^|\s)@([A-Za-z0-9_\-\u4e00-\u9fff]+)/g;
  let match: RegExpExecArray | null;

  while ((match = mentionPattern.exec(userMessage)) !== null) {
    const agent = catalog.getByAlias(match[2]);
    if (!agent || seenAgentIds.has(agent.id)) {
      continue;
    }
    seenAgentIds.add(agent.id);
    agents.push(agent);
  }

  return agents;
}
