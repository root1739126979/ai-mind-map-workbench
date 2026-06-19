export type AgentRunStatus = 'running' | 'completed' | 'failed';
export type AgentRunParseStatus = 'pending' | 'parsed' | 'failed';
export type AgentRunRuntimeType = 'direct_proxy' | 'managed_cli';

export interface StartAgentRunInput {
  readonly agentId: string;
  readonly modePresetId: string;
  readonly mindMapId: string;
  readonly branchId: string;
  readonly versionId: string;
  readonly nodeId: string;
  readonly chatThreadId: string;
  readonly userMessageId: string;
  readonly runtimeType: AgentRunRuntimeType;
  readonly contextPackageSummary: Record<string, unknown>;
  readonly contextPackageHash: string;
}

export interface CompleteAgentRunInput {
  readonly agentRunId: string;
  readonly status: AgentRunStatus;
  readonly parseStatus: AgentRunParseStatus;
  readonly assistantMessageId?: string;
  readonly candidateChangeSetId?: string;
  readonly rawOutput?: string;
  readonly errorCode?: string;
  readonly schemaErrors?: readonly string[];
  readonly durationMs?: number;
  readonly usage?: Record<string, unknown>;
}

export interface AgentRunRepository {
  readonly createRun: (
    input: StartAgentRunInput & { readonly status: 'running'; readonly parseStatus: 'pending' },
  ) => Promise<{ readonly agentRunId: string }>;
  readonly completeRun: (input: CompleteAgentRunInput) => Promise<{ readonly agentRunId: string }>;
}

export interface AgentRunTracker {
  readonly start: (input: StartAgentRunInput) => Promise<{ readonly agentRunId: string }>;
  readonly recordFailure: (
    input: Omit<CompleteAgentRunInput, 'status' | 'parseStatus' | 'candidateChangeSetId' | 'assistantMessageId'>,
  ) => Promise<{ readonly agentRunId: string }>;
  readonly recordSuccess: (
    input: Omit<CompleteAgentRunInput, 'status' | 'parseStatus'> & { readonly assistantMessageId: string },
  ) => Promise<{ readonly agentRunId: string }>;
}

export function createAgentRunTracker(repository: AgentRunRepository): AgentRunTracker {
  return {
    start(input) {
      return repository.createRun({ ...input, status: 'running', parseStatus: 'pending' });
    },
    recordFailure(input) {
      return repository.completeRun({
        ...input,
        status: 'failed',
        parseStatus: 'failed',
        candidateChangeSetId: undefined,
        assistantMessageId: undefined,
      });
    },
    recordSuccess(input) {
      return repository.completeRun({ ...input, status: 'completed', parseStatus: 'parsed' });
    },
  };
}
