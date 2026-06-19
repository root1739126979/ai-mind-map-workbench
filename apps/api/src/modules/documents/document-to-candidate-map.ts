import { assertCandidateOperationPayload, type CandidateOperationPayload } from '../../domain/candidate-operation-schema.js';

interface DocumentCandidateChunk {
  readonly id: string;
  readonly titlePath: readonly string[];
  readonly content: string;
}

export async function createDocumentCandidateMap(
  input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly baseVersionId: string;
    readonly documentId: string;
  },
  dependencies: {
    readonly getChunks: (documentId: string) => Promise<readonly DocumentCandidateChunk[]>;
    readonly runtime: {
      readonly invoke: (request: {
        readonly modeSystemPrompt: string;
        readonly agentPrompt: string;
        readonly contextPackage: { readonly items: readonly { readonly title: string; readonly content: string }[] };
        readonly userMessage: string;
        readonly modelTierPreference: 'balanced';
      }) => Promise<{ readonly rawOutput: string; readonly structuredOutput?: unknown }>;
    };
    readonly candidates: {
      readonly create: (request: {
        readonly mindMapId: string;
        readonly branchId: string;
        readonly baseVersionId: string;
        readonly source: 'document_import';
        readonly targetScope: Record<string, unknown>;
        readonly operations: readonly CandidateOperationPayload[];
      }) => Promise<{ readonly candidateChangeSetId: string }>;
    };
  },
): Promise<{ readonly candidateChangeSetId: string }> {
  const chunks = await dependencies.getChunks(input.documentId);
  const contextPackage = {
    items: chunks.map((chunk) => ({ title: chunk.titlePath.join(' / ') || chunk.id, content: `${chunk.titlePath.join(' / ')}\n${chunk.content}`.trim() })),
  };
  const runtimeResponse = await dependencies.runtime.invoke({
    modeSystemPrompt: 'Document import mode: turn source material into reviewable candidate changes only.',
    agentPrompt: 'Return structured CandidateOperation payloads. Do not directly mutate the official graph.',
    contextPackage,
    userMessage: 'Create a candidate mind-map structure from this document.',
    modelTierPreference: 'balanced',
  });
  const operations = extractOperations(runtimeResponse.structuredOutput);
  const candidate = await dependencies.candidates.create({
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    baseVersionId: input.baseVersionId,
    source: 'document_import',
    targetScope: { documentId: input.documentId },
    operations,
  });

  return { candidateChangeSetId: candidate.candidateChangeSetId };
}

function extractOperations(structuredOutput: unknown): readonly CandidateOperationPayload[] {
  if (!isRecord(structuredOutput) || !Array.isArray(structuredOutput.operations)) {
    return [];
  }
  for (const operation of structuredOutput.operations) {
    assertCandidateOperationPayload(operation);
  }
  return structuredOutput.operations;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
