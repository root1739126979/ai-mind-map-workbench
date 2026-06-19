import { assertCandidateOperationPayload, type CandidateOperationPayload } from '../../domain/candidate-operation-schema.js';

export type CliOutputParseStatus = 'parsed' | 'failed' | 'rejected';

export interface CliOutputIngestionInput {
  readonly agentRunId: string;
  readonly stdout: string;
  readonly stderr: string;
}

export interface RawOutputLogRefFactoryInput extends CliOutputIngestionInput {
  readonly rawOutput: {
    readonly stdout: string;
    readonly stderr: string;
  };
}

export interface CliOutputIngestionPlannerDependencies {
  readonly rawOutputLogRefFactory: (input: RawOutputLogRefFactoryInput) => string;
}

export interface ChatMessageDraft {
  readonly content: string;
}

export interface CandidateChangeSetDraft {
  readonly operations: readonly CandidateOperationPayload[];
}

export interface ReportMessageDraft {
  readonly title: string;
  readonly body: string;
}

export interface CliOutputIngestionPlan {
  readonly rawOutputLogRef: string;
  readonly parseStatus: CliOutputParseStatus;
  readonly schemaErrors: readonly string[];
  readonly chatMessageDraft?: ChatMessageDraft;
  readonly candidateChangeSetDraft?: CandidateChangeSetDraft;
  readonly reportMessageDraft?: ReportMessageDraft;
}

export interface CliOutputIngestionPlanner {
  readonly planIngestion: (input: CliOutputIngestionInput) => CliOutputIngestionPlan;
}

export function createCliOutputIngestionPlanner(
  dependencies: CliOutputIngestionPlannerDependencies,
): CliOutputIngestionPlanner {
  return {
    planIngestion(input) {
      const rawOutputLogRef = dependencies.rawOutputLogRefFactory({
        ...input,
        rawOutput: { stdout: input.stdout, stderr: input.stderr },
      });
      const parsed = parseCliOutput(input.stdout);

      if (parsed.ok === false) {
        return failedPlan(rawOutputLogRef, [parsed.error]);
      }

      return planStructuredOutput(rawOutputLogRef, parsed.value);
    },
  };
}

function parseCliOutput(stdout: string): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly error: string } {
  try {
    return { ok: true, value: JSON.parse(stdout) };
  } catch {
    return { ok: false, error: 'CLI output is not valid JSON.' };
  }
}

function planStructuredOutput(rawOutputLogRef: string, output: unknown): CliOutputIngestionPlan {
  if (!isRecord(output)) {
    return failedPlan(rawOutputLogRef, ['CLI output must be a JSON object.']);
  }

  if (output.type === 'direct_mind_map_mutation') {
    return rejectedPlan(rawOutputLogRef, ['CLI output cannot directly mutate the formal mind map.']);
  }

  if (containsOfficialGraphTarget(output)) {
    return rejectedPlan(rawOutputLogRef, ['CLI output cannot target the official mind map graph directly.']);
  }

  switch (output.type) {
    case 'chat_message':
      return planChatMessage(rawOutputLogRef, output);
    case 'candidate_change_set':
      return planCandidateChangeSet(rawOutputLogRef, output);
    case 'report':
      return planReportMessage(rawOutputLogRef, output);
    default:
      return failedPlan(rawOutputLogRef, ['CLI output type is not supported.']);
  }
}

function planChatMessage(rawOutputLogRef: string, output: Record<string, unknown>): CliOutputIngestionPlan {
  if (typeof output.content !== 'string' || output.content.trim().length === 0) {
    return failedPlan(rawOutputLogRef, ['chat_message.content must be a non-empty string.']);
  }

  return {
    rawOutputLogRef,
    parseStatus: 'parsed',
    schemaErrors: [],
    chatMessageDraft: { content: output.content },
  };
}

function planCandidateChangeSet(rawOutputLogRef: string, output: Record<string, unknown>): CliOutputIngestionPlan {
  if (!Array.isArray(output.operations)) {
    return failedPlan(rawOutputLogRef, ['candidate_change_set.operations must be an array.']);
  }

  const operations: CandidateOperationPayload[] = [];
  const schemaErrors: string[] = [];

  for (const operation of output.operations) {
    try {
      assertCandidateOperationPayload(operation);
      operations.push(operation);
    } catch (error) {
      schemaErrors.push(error instanceof Error ? error.message : 'Candidate operation is invalid.');
    }
  }

  if (schemaErrors.length > 0) {
    return failedPlan(rawOutputLogRef, schemaErrors);
  }

  return {
    rawOutputLogRef,
    parseStatus: 'parsed',
    schemaErrors: [],
    candidateChangeSetDraft: { operations },
  };
}

function planReportMessage(rawOutputLogRef: string, output: Record<string, unknown>): CliOutputIngestionPlan {
  const schemaErrors: string[] = [];
  if (typeof output.title !== 'string' || output.title.trim().length === 0) {
    schemaErrors.push('report.title must be a non-empty string.');
  }
  if (typeof output.body !== 'string' || output.body.trim().length === 0) {
    schemaErrors.push('report.body must be a non-empty string.');
  }
  if (schemaErrors.length > 0) {
    return failedPlan(rawOutputLogRef, schemaErrors);
  }

  return {
    rawOutputLogRef,
    parseStatus: 'parsed',
    schemaErrors: [],
    reportMessageDraft: { title: output.title as string, body: output.body as string },
  };
}

function failedPlan(rawOutputLogRef: string, schemaErrors: readonly string[]): CliOutputIngestionPlan {
  return { rawOutputLogRef, parseStatus: 'failed', schemaErrors };
}

function rejectedPlan(rawOutputLogRef: string, schemaErrors: readonly string[]): CliOutputIngestionPlan {
  return { rawOutputLogRef, parseStatus: 'rejected', schemaErrors };
}

function containsOfficialGraphTarget(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => containsOfficialGraphTarget(item));
  }

  if (!isRecord(value)) {
    return false;
  }

  if (value.target === 'official_graph' || value.targetGraph === 'official' || value.targetScope === 'official_graph') {
    return true;
  }

  return Object.values(value).some((item) => containsOfficialGraphTarget(item));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
