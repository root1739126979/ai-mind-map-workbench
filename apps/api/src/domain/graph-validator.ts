import { AppError } from '../shared/index.js';

export interface GraphNodeRef {
  readonly nodeId: string;
}

export interface GraphTreeEdgeRef {
  readonly versionId: string;
  readonly parentNodeId: string | null;
  readonly childNodeId: string;
  readonly sortOrder: number;
}

export type CandidateTreeEdgeRef = GraphTreeEdgeRef;

export function validateNodeExists(nodeId: string, nodes: readonly GraphNodeRef[]): void {
  if (!nodes.some((node) => node.nodeId === nodeId)) {
    throwValidationError(`Node does not exist: ${nodeId}.`);
  }
}

export function validateSingleRoot(rootNodeId: string, edges: readonly GraphTreeEdgeRef[]): void {
  const rootHasParent = edges.some(
    (edge) => edge.childNodeId === rootNodeId && edge.parentNodeId !== null,
  );

  if (rootHasParent) {
    throwValidationError('Root node must not have a parent edge.');
  }
}

export function validateSinglePrimaryParent(
  versionId: string,
  childNodeId: string,
  edges: readonly GraphTreeEdgeRef[],
): void {
  const parentCount = edges.filter(
    (edge) =>
      edge.versionId === versionId && edge.childNodeId === childNodeId && edge.parentNodeId !== null,
  ).length;

  if (parentCount > 1) {
    throwValidationError('Node must have only one primary parent in a version.');
  }
}

export function validateNoCycle(
  edges: readonly GraphTreeEdgeRef[],
  candidateEdge: CandidateTreeEdgeRef,
): void {
  if (candidateEdge.parentNodeId === null) {
    return;
  }

  if (candidateEdge.parentNodeId === candidateEdge.childNodeId) {
    throwValidationError('Tree edge would create a cycle.');
  }

  const parentByChild = new Map<string, string>();
  for (const edge of edges) {
    if (
      edge.versionId === candidateEdge.versionId &&
      edge.childNodeId !== candidateEdge.childNodeId &&
      edge.parentNodeId !== null
    ) {
      parentByChild.set(edge.childNodeId, edge.parentNodeId);
    }
  }

  parentByChild.set(candidateEdge.childNodeId, candidateEdge.parentNodeId);

  const visited = new Set<string>();
  let currentNodeId: string | undefined = candidateEdge.parentNodeId;

  while (currentNodeId !== undefined) {
    if (currentNodeId === candidateEdge.childNodeId) {
      throwValidationError('Tree edge would create a cycle.');
    }

    if (visited.has(currentNodeId)) {
      throwValidationError('Existing tree edges contain a cycle.');
    }

    visited.add(currentNodeId);
    currentNodeId = parentByChild.get(currentNodeId);
  }
}

function throwValidationError(message: string): never {
  throw new AppError({
    code: 'validation_error',
    message,
  });
}
