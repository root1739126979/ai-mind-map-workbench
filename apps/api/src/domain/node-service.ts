import type { NodeContentFields, EditNodePatch } from './operations.js';
import { assertManualOperation } from './operations.js';
import type { VersionedMutationInput, VersionedMutationResult } from './versioned-mutation-service.js';

export type VersionedMutationCommitter = (
  input: VersionedMutationInput,
) => Promise<VersionedMutationResult>;

export interface CreateRootNodeInput extends NodeContentFields {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly baseVersionId: string;
  readonly idempotencyKey: string;
  readonly nodeId: string;
  readonly title: string;
  readonly createdBy?: string;
}

export interface EditNodeInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly baseVersionId: string;
  readonly idempotencyKey: string;
  readonly nodeId: string;
  readonly patch: EditNodePatch;
  readonly createdBy?: string;
}

export interface NodeMutationResult extends VersionedMutationResult {
  readonly nodeId: string;
}

export async function createRootNode(
  input: CreateRootNodeInput,
  commitMutation: VersionedMutationCommitter,
): Promise<NodeMutationResult> {
  const operation = {
    type: 'create_root_node',
    nodeId: input.nodeId,
    title: input.title,
    summary: input.summary,
    body: input.body,
    aiSummary: input.aiSummary,
    tags: input.tags,
  } as const;

  assertManualOperation(operation);

  const result = await commitMutation({
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    baseVersionId: input.baseVersionId,
    idempotencyKey: input.idempotencyKey,
    operations: [stripUndefinedFields(operation)],
    createdBy: input.createdBy,
  });

  return {
    nodeId: input.nodeId,
    ...result,
  };
}

export async function editNode(
  input: EditNodeInput,
  commitMutation: VersionedMutationCommitter,
): Promise<NodeMutationResult> {
  const operation = {
    type: 'edit_node',
    nodeId: input.nodeId,
    patch: input.patch,
  } as const;

  assertManualOperation(operation);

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

function stripUndefinedFields<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, fieldValue]) => fieldValue !== undefined)) as T;
}
