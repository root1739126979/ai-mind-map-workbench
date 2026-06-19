import { AppError } from '../shared/index.js';
import { validateNoCycle } from './graph-validator.js';
import type { CandidateOperationPayload } from './candidate-operation-schema.js';
import type { CandidateChangeRepository } from './candidate-repository.js';

export interface CandidatePreviewNodeRecord {
  readonly nodeId: string;
  readonly title: string;
  readonly summary: string | null;
  readonly body: string | null;
  readonly aiSummary: string | null;
  readonly tags: readonly string[];
}

export interface CandidatePreviewGraphRepository {
  readonly getCandidatePreviewGraph: (input: {
    readonly mindMapId: string;
    readonly versionId: string;
  }) => Promise<{
    readonly nodes: readonly CandidatePreviewNodeRecord[];
    readonly treeEdges: readonly {
      readonly versionId: string;
      readonly parentNodeId: string | null;
      readonly childNodeId: string;
      readonly sortOrder: number;
    }[];
  }>;
}

export interface CandidatePreviewResult {
  readonly summary: {
    readonly createdNodes: number;
    readonly editedNodes: number;
    readonly movedNodes: number;
    readonly errors: number;
  };
  readonly nodeDiffs: readonly (
    | { readonly kind: 'created'; readonly nodeId: string; readonly title: string }
    | { readonly kind: 'edited'; readonly nodeId: string; readonly patch: Record<string, unknown> }
  )[];
  readonly treeDiffs: readonly { readonly kind: 'moved'; readonly nodeId: string; readonly parentNodeId: string; readonly sortOrder: number }[];
  readonly errors: readonly { readonly operationId: string; readonly code: string; readonly message: string }[];
}

export class CandidatePreviewService {
  constructor(
    private readonly candidateRepository: CandidateChangeRepository,
    private readonly graphRepository: CandidatePreviewGraphRepository,
  ) {}

  async previewCandidateChangeSet(candidateChangeSetId: string): Promise<CandidatePreviewResult> {
    const candidate = await this.candidateRepository.getCandidateChangeSet(candidateChangeSetId);
    if (!candidate) {
      throw new AppError({ code: 'validation_error', message: `Candidate change set does not exist: ${candidateChangeSetId}.` });
    }

    const graph = await this.graphRepository.getCandidatePreviewGraph({
      mindMapId: candidate.set.mindMapId,
      versionId: candidate.set.baseVersionId,
    });
    const nodes = new Map(graph.nodes.map((node) => [node.nodeId, node]));
    let edges = graph.treeEdges.map((edge) => ({ ...edge }));
    const nodeDiffs: Array<CandidatePreviewResult['nodeDiffs'][number]> = [];
    const treeDiffs: Array<CandidatePreviewResult['treeDiffs'][number]> = [];
    const errors: Array<CandidatePreviewResult['errors'][number]> = [];

    for (const operation of candidate.operations) {
      try {
        const payload = operation.payload;
        switch (payload.type) {
          case 'create_node': {
            if (nodes.has(payload.nodeId)) {
              throwValidationError(`Node already exists: ${payload.nodeId}.`);
            }
            if (!nodes.has(payload.parentNodeId)) {
              throwValidationError(`Parent node does not exist: ${payload.parentNodeId}.`);
            }
            nodes.set(payload.nodeId, {
              nodeId: payload.nodeId,
              title: payload.title,
              summary: payload.summary ?? null,
              body: payload.body ?? null,
              aiSummary: payload.aiSummary ?? null,
              tags: payload.tags ?? [],
            });
            const edge = {
              versionId: candidate.set.baseVersionId,
              parentNodeId: payload.parentNodeId,
              childNodeId: payload.nodeId,
              sortOrder: payload.sortOrder,
            };
            validateNoCycle(edges, edge);
            edges = edges.filter((existing) => existing.childNodeId !== payload.nodeId).concat(edge);
            nodeDiffs.push({ kind: 'created', nodeId: payload.nodeId, title: payload.title });
            break;
          }
          case 'edit_node': {
            if (!nodes.has(payload.nodeId)) {
              throwValidationError(`Node does not exist: ${payload.nodeId}.`);
            }
            nodeDiffs.push({ kind: 'edited', nodeId: payload.nodeId, patch: payload.patch as Record<string, unknown> });
            break;
          }
          case 'move_node': {
            if (!nodes.has(payload.nodeId)) {
              throwValidationError(`Node does not exist: ${payload.nodeId}.`);
            }
            if (!nodes.has(payload.newParentNodeId)) {
              throwValidationError(`Parent node does not exist: ${payload.newParentNodeId}.`);
            }
            const edge = {
              versionId: candidate.set.baseVersionId,
              parentNodeId: payload.newParentNodeId,
              childNodeId: payload.nodeId,
              sortOrder: payload.sortOrder,
            };
            validateNoCycle(edges, edge);
            edges = edges.filter((existing) => existing.childNodeId !== payload.nodeId).concat(edge);
            treeDiffs.push({ kind: 'moved', nodeId: payload.nodeId, parentNodeId: payload.newParentNodeId, sortOrder: payload.sortOrder });
            break;
          }
        }
      } catch (error) {
        errors.push({ operationId: operation.id, code: readErrorCode(error), message: readErrorMessage(error) });
      }
    }

    return {
      summary: {
        createdNodes: nodeDiffs.filter((diff) => diff.kind === 'created').length,
        editedNodes: nodeDiffs.filter((diff) => diff.kind === 'edited').length,
        movedNodes: treeDiffs.length,
        errors: errors.length,
      },
      nodeDiffs,
      treeDiffs,
      errors,
    };
  }
}

function throwValidationError(message: string): never {
  throw new AppError({ code: 'validation_error', message });
}

function readErrorCode(error: unknown): string {
  return error instanceof AppError ? error.code : 'validation_error';
}

function readErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Preview operation failed.';
}
