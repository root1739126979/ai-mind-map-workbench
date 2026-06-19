import type { CandidateOperationPayload, CandidateOperationType } from './candidate-operation-schema.js';
import type { CandidateOperationStatus, CandidateSetStatus } from './candidate-state-machine.js';

export type CandidateTargetScope =
  | { readonly kind: 'mind_map' }
  | { readonly kind: 'subtree'; readonly nodeId: string }
  | { readonly kind: 'node'; readonly nodeId: string };

export type CandidateChangeSource = 'ai_runtime' | 'document_import' | 'system_suggestion' | 'user_draft';

export interface CandidateChangeSetRecord {
  readonly id: string;
  readonly mindMapId: string;
  readonly branchId: string;
  readonly baseVersionId: string;
  readonly targetScope: CandidateTargetScope;
  readonly source: CandidateChangeSource;
  readonly status: CandidateSetStatus;
  readonly supersededById: string | null;
  readonly createdBy: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly deletedAt: Date | null;
}

export interface CandidateOperationRecord {
  readonly id: string;
  readonly candidateChangeSetId: string;
  readonly operationType: CandidateOperationType;
  readonly payload: CandidateOperationPayload;
  readonly sortOrder: number;
  readonly status: CandidateOperationStatus;
  readonly appliedChangeLogId: string | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
  readonly editedBy: string | null;
  readonly editedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CandidateChangeSetWithOperations {
  readonly set: CandidateChangeSetRecord;
  readonly operations: readonly CandidateOperationRecord[];
}

export interface CreateCandidateChangeSetRecordInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly baseVersionId: string;
  readonly targetScope: CandidateTargetScope;
  readonly source: CandidateChangeSource;
  readonly createdBy?: string;
  readonly operations: readonly {
    readonly operationType: CandidateOperationType;
    readonly payload: CandidateOperationPayload;
    readonly sortOrder: number;
  }[];
}

export interface UpdateCandidateStateInput {
  readonly candidateChangeSetId: string;
  readonly status: CandidateSetStatus;
  readonly supersededById?: string;
}

export interface MarkCandidateOperationsAppliedInput {
  readonly candidateChangeSetId: string;
  readonly operationIds: readonly string[];
  readonly skippedOperationIds?: readonly string[];
  readonly status: CandidateSetStatus;
  readonly appliedChangeLogId: string;
}

export interface UpdateCandidateOperationPayloadInput {
  readonly candidateOperationId: string;
  readonly payload: CandidateOperationPayload;
  readonly editedBy?: string;
}

export interface CandidateApplyResult {
  readonly changeLogId: string;
  readonly newVersionId: string;
  readonly idempotent: boolean;
}

export interface ApplyCandidateOperationsRecordInput {
  readonly candidateChangeSetId: string;
  readonly operationIds: readonly string[];
  readonly skippedOperationIds: readonly string[];
  readonly status: CandidateSetStatus;
  readonly idempotencyKey: string;
  readonly appliedBy?: string;
}

export interface CandidateChangeRepository {
  readonly createCandidateChangeSet: (
    input: CreateCandidateChangeSetRecordInput,
  ) => Promise<CandidateChangeSetWithOperations>;
  readonly getCandidateChangeSet: (id: string) => Promise<CandidateChangeSetWithOperations | null>;
  readonly updateCandidateState: (input: UpdateCandidateStateInput) => Promise<CandidateChangeSetWithOperations>;
  readonly markCandidateOperationsApplied?: (
    input: MarkCandidateOperationsAppliedInput,
  ) => Promise<CandidateChangeSetWithOperations>;
  readonly updateCandidateOperationPayload: (
    input: UpdateCandidateOperationPayloadInput,
  ) => Promise<CandidateOperationRecord>;
}

export interface CandidateApplyRepository extends CandidateChangeRepository {
  readonly applyCandidateOperations: (input: ApplyCandidateOperationsRecordInput) => Promise<CandidateApplyResult>;
}
