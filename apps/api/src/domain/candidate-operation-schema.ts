import { AppError } from '../shared/index.js';
import type { EditNodePatch } from './operations.js';

export type CandidateOperationType = 'create_node' | 'edit_node' | 'move_node';

export interface CreateCandidateNodeOperation {
  readonly type: 'create_node';
  readonly nodeId: string;
  readonly parentNodeId: string;
  readonly sortOrder: number;
  readonly title: string;
  readonly summary?: string;
  readonly body?: string;
  readonly aiSummary?: string;
  readonly tags?: readonly string[];
}

export interface EditCandidateNodeOperation {
  readonly type: 'edit_node';
  readonly nodeId: string;
  readonly patch: EditNodePatch;
}

export interface MoveCandidateNodeOperation {
  readonly type: 'move_node';
  readonly nodeId: string;
  readonly newParentNodeId: string;
  readonly sortOrder: number;
}

export type CandidateOperationPayload =
  | CreateCandidateNodeOperation
  | EditCandidateNodeOperation
  | MoveCandidateNodeOperation;

const CREATE_NODE_KEYS = [
  'type',
  'nodeId',
  'parentNodeId',
  'sortOrder',
  'title',
  'summary',
  'body',
  'aiSummary',
  'tags',
] as const;
const EDIT_NODE_KEYS = ['type', 'nodeId', 'patch'] as const;
const MOVE_NODE_KEYS = ['type', 'nodeId', 'newParentNodeId', 'sortOrder'] as const;
const EDIT_PATCH_KEYS = ['title', 'summary', 'body', 'aiSummary', 'status', 'tags'] as const;

export function assertCandidateOperationPayload(operation: unknown): asserts operation is CandidateOperationPayload {
  if (!isRecord(operation)) {
    throwValidationError('Candidate operation must be an object.');
  }

  switch (operation.type) {
    case 'create_node':
      assertKnownKeys(operation, CREATE_NODE_KEYS, 'create_node');
      assertCreateNode(operation);
      return;
    case 'edit_node':
      assertKnownKeys(operation, EDIT_NODE_KEYS, 'edit_node');
      assertEditNode(operation);
      return;
    case 'move_node':
      assertKnownKeys(operation, MOVE_NODE_KEYS, 'move_node');
      assertMoveNode(operation);
      return;
    default:
      throwValidationError('Candidate operation type is not supported.');
  }
}

function assertCreateNode(operation: Record<string, unknown>): void {
  assertNonBlankString(operation.nodeId, 'nodeId');
  assertNonBlankString(operation.parentNodeId, 'parentNodeId');
  assertSortOrder(operation.sortOrder);
  assertNonBlankString(operation.title, 'title');
  assertOptionalString(operation.summary, 'summary');
  assertOptionalString(operation.body, 'body');
  assertOptionalString(operation.aiSummary, 'aiSummary');
  assertTags(operation.tags);
}

function assertEditNode(operation: Record<string, unknown>): void {
  assertNonBlankString(operation.nodeId, 'nodeId');
  if (!isRecord(operation.patch)) {
    throwValidationError('Candidate edit patch must be an object.');
  }

  const keys = Object.keys(operation.patch);
  if (keys.length === 0) {
    throwValidationError('Candidate edit patch must include at least one field.');
  }

  for (const key of keys) {
    if (!EDIT_PATCH_KEYS.includes(key as (typeof EDIT_PATCH_KEYS)[number])) {
      throwValidationError(`Candidate edit patch field is not supported: ${key}.`);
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
    throwValidationError('Candidate edit status must be active or archived.');
  }
}

function assertMoveNode(operation: Record<string, unknown>): void {
  assertNonBlankString(operation.nodeId, 'nodeId');
  assertNonBlankString(operation.newParentNodeId, 'newParentNodeId');
  assertSortOrder(operation.sortOrder);
}

function assertKnownKeys(
  value: Record<string, unknown>,
  allowedKeys: readonly string[],
  operationType: CandidateOperationType,
): void {
  for (const key of Object.keys(value)) {
    if (!allowedKeys.includes(key)) {
      throwValidationError(`Candidate ${operationType} field is not supported: ${key}.`);
    }
  }
}

function assertSortOrder(value: unknown): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throwValidationError('Candidate operation sortOrder must be a non-negative integer.');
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
  throw new AppError({ code: 'validation_error', message });
}
