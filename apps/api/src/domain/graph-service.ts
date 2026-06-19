import type { GraphNodeRef, GraphTreeEdgeRef } from './graph-validator.js';
import { validateNoCycle, validateNodeExists } from './graph-validator.js';
import type { NodeMutationResult, VersionedMutationCommitter } from './node-service.js';
import { assertManualOperation } from './operations.js';

export interface MoveNodeInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly baseVersionId: string;
  readonly idempotencyKey: string;
  readonly nodeId: string;
  readonly newParentNodeId: string;
  readonly sortOrder: number;
  readonly createdBy?: string;
}

export interface VersionGraphState {
  readonly nodes: readonly GraphNodeRef[];
  readonly treeEdges: readonly GraphTreeEdgeRef[];
}

export interface GraphReadRepository {
  readonly getVersionGraph: (input: {
    readonly mindMapId: string;
    readonly versionId: string;
  }) => Promise<VersionGraphState>;
}

export async function moveNode(
  input: MoveNodeInput,
  repository: GraphReadRepository,
  commitMutation: VersionedMutationCommitter,
): Promise<NodeMutationResult> {
  const graph = await repository.getVersionGraph({
    mindMapId: input.mindMapId,
    versionId: input.baseVersionId,
  });

  validateNodeExists(input.nodeId, graph.nodes);
  validateNodeExists(input.newParentNodeId, graph.nodes);

  const operation = {
    type: 'move_node',
    nodeId: input.nodeId,
    newParentNodeId: input.newParentNodeId,
    sortOrder: input.sortOrder,
  } as const;

  assertManualOperation(operation);
  validateNoCycle(graph.treeEdges, {
    versionId: input.baseVersionId,
    parentNodeId: input.newParentNodeId,
    childNodeId: input.nodeId,
    sortOrder: input.sortOrder,
  });

  const result = await commitMutation({
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    baseVersionId: input.baseVersionId,
    idempotencyKey: input.idempotencyKey,
    operations: [operation],
    createdBy: input.createdBy,
  });

  return {
    nodeId: input.nodeId,
    ...result,
  };
}
