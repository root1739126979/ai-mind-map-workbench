import { AppError } from '../shared/index.js';

export const MANUAL_OPERATION_SOURCE = 'user_manual' as const;
export const CANDIDATE_OPERATION_SOURCE = 'candidate_change_set' as const;

export type ManualOperationSource = typeof MANUAL_OPERATION_SOURCE | typeof CANDIDATE_OPERATION_SOURCE;

export type NodeStatus = 'active' | 'archived';

export interface NodeContentFields {
  readonly title?: string;
  readonly summary?: string;
  readonly body?: string;
  readonly aiSummary?: string;
  readonly tags?: readonly string[];
}

export interface CreateRootNodeOperation extends NodeContentFields {
  readonly type: 'create_root_node';
  readonly nodeId: string;
  readonly title: string;
}

export interface CreateNodeOperation extends NodeContentFields {
  readonly type: 'create_node';
  readonly nodeId: string;
  readonly parentNodeId: string;
  readonly sortOrder: number;
  readonly title: string;
}

export interface EditNodePatch extends NodeContentFields {
  readonly status?: NodeStatus;
}

export interface EditNodeOperation {
  readonly type: 'edit_node';
  readonly nodeId: string;
  readonly patch: EditNodePatch;
}

export interface MoveNodeOperation {
  readonly type: 'move_node';
  readonly nodeId: string;
  readonly newParentNodeId: string;
  readonly sortOrder: number;
}

export type ManualGraphOperation = CreateRootNodeOperation | CreateNodeOperation | EditNodeOperation | MoveNodeOperation;

const EDIT_PATCH_KEYS = ['title', 'summary', 'body', 'aiSummary', 'status', 'tags'] as const;

export function assertManualOperation(operation: unknown): asserts operation is ManualGraphOperation {
  if (!isRecord(operation)) {
    throwValidationError('Manual operation must be an object.');
  }

  switch (operation.type) {
    case 'create_root_node':
      assertCreateRootNodeOperation(operation);
      return;
    case 'create_node':
      assertCreateNodeOperation(operation);
      return;
    case 'edit_node':
      assertEditNodeOperation(operation);
      return;
    case 'move_node':
      assertMoveNodeOperation(operation);
      return;
    default:
      throwValidationError('Manual operation type is not supported.');
  }
}

function assertCreateRootNodeOperation(operation: Record<string, unknown>): void {
  assertNonBlankString(operation.nodeId, 'nodeId');
  assertNonBlankString(operation.title, 'title');
  assertOptionalString(operation.summary, 'summary');
  assertOptionalString(operation.body, 'body');
  assertOptionalString(operation.aiSummary, 'aiSummary');
  assertTags(operation.tags);
}

function assertCreateNodeOperation(operation: Record<string, unknown>): void {
  assertNonBlankString(operation.nodeId, 'nodeId');
  assertNonBlankString(operation.parentNodeId, 'parentNodeId');
  assertNonBlankString(operation.title, 'title');
  if (typeof operation.sortOrder !== 'number' || !Number.isInteger(operation.sortOrder) || operation.sortOrder < 0) {
    throwValidationError('Create node sortOrder must be a non-negative integer.');
  }
  assertOptionalString(operation.summary, 'summary');
  assertOptionalString(operation.body, 'body');
  assertOptionalString(operation.aiSummary, 'aiSummary');
  assertTags(operation.tags);
}

function assertEditNodeOperation(operation: Record<string, unknown>): void {
  assertNonBlankString(operation.nodeId, 'nodeId');

  if (!isRecord(operation.patch)) {
    throwValidationError('Edit node patch must be an object.');
  }

  const patchKeys = Object.keys(operation.patch);
  if (patchKeys.length === 0) {
    throwValidationError('Edit node patch must include at least one field.');
  }

  for (const key of patchKeys) {
    if (!EDIT_PATCH_KEYS.includes(key as (typeof EDIT_PATCH_KEYS)[number])) {
      throwValidationError(`Edit node patch field is not supported: ${key}.`);
    }
  }

  if (operation.patch.title !== undefined) {
    assertNonBlankString(operation.patch.title, 'title');
  }
  assertOptionalString(operation.patch.summary, 'summary');
  assertOptionalString(operation.patch.body, 'body');
  assertOptionalString(operation.patch.aiSummary, 'aiSummary');
  assertTags(operation.patch.tags);

  if (operation.patch.status !== undefined && operation.patch.status !== 'active' && operation.patch.status !== 'archived') {
    throwValidationError('Edit node status must be active or archived.');
  }
}

function assertMoveNodeOperation(operation: Record<string, unknown>): void {
  assertNonBlankString(operation.nodeId, 'nodeId');
  assertNonBlankString(operation.newParentNodeId, 'newParentNodeId');

  if (typeof operation.sortOrder !== 'number' || !Number.isInteger(operation.sortOrder) || operation.sortOrder < 0) {
    throwValidationError('Move node sortOrder must be a non-negative integer.');
  }
}

function assertOptionalString(value: unknown, fieldName: string): void {
  if (value !== undefined && typeof value !== 'string') {
    throwValidationError(`${fieldName} must be a string.`);
  }
}

function assertNonBlankString(value: unknown, fieldName: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throwValidationError(`${fieldName} must be a non-empty string.`);
  }
}

function assertTags(value: unknown): void {
  if (value === undefined) {
    return;
  }

  if (!Array.isArray(value)) {
    throwValidationError('tags must be an array.');
  }

  if (value.some((tag) => typeof tag !== 'string' || tag.trim().length === 0)) {
    throwValidationError('tags must contain only non-empty strings.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function throwValidationError(message: string): never {
  throw new AppError({
    code: 'validation_error',
    message,
  });
}
