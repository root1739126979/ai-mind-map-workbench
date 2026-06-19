import { AppError } from '../shared/index.js';
import { assertCandidateOperationPayload, type CandidateOperationPayload } from './candidate-operation-schema.js';
import { assertCandidateSetTransition } from './candidate-state-machine.js';
import type {
  CandidateApplyRepository,
  CandidateChangeRepository,
  CandidateChangeSetWithOperations,
  CandidateChangeSource,
  CandidateTargetScope,
} from './candidate-repository.js';

export interface ApplyCandidateChangeSetInput {
  readonly candidateChangeSetId: string;
  readonly idempotencyKey: string;
  readonly appliedBy?: string;
}

export interface ApplyCandidateOperationsInput extends ApplyCandidateChangeSetInput {
  readonly operationIds: readonly string[];
}

export interface EditCandidateOperationInput {
  readonly candidateChangeSetId: string;
  readonly candidateOperationId: string;
  readonly payload: CandidateOperationPayload;
  readonly editedBy?: string;
}

export interface CreateCandidateChangeSetInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly baseVersionId: string;
  readonly targetScope: CandidateTargetScope;
  readonly source: CandidateChangeSource;
  readonly operations: readonly CandidateOperationPayload[];
  readonly createdBy?: string;
}

export class CandidateChangeService {
  constructor(private readonly repository: CandidateChangeRepository) {}

  async applyCandidateChangeSet(input: ApplyCandidateChangeSetInput) {
    const candidate = await this.readPendingCandidate(input.candidateChangeSetId);
    const operationIds = candidate.operations.map((operation) => operation.id);
    return this.applyRepository().applyCandidateOperations({
      candidateChangeSetId: input.candidateChangeSetId,
      operationIds,
      skippedOperationIds: [],
      status: 'applied',
      idempotencyKey: input.idempotencyKey,
      appliedBy: input.appliedBy,
    });
  }

  async applyCandidateOperations(input: ApplyCandidateOperationsInput) {
    if (input.operationIds.length === 0) {
      throw new AppError({ code: 'validation_error', message: 'At least one candidate operation must be selected.' });
    }

    const candidate = await this.readPendingCandidate(input.candidateChangeSetId);
    const pendingOperationIds = new Set(candidate.operations.filter((operation) => operation.status === 'pending').map((operation) => operation.id));
    for (const operationId of input.operationIds) {
      if (!pendingOperationIds.has(operationId)) {
        throw new AppError({ code: 'validation_error', message: `Candidate operation is not pending or does not belong to the set: ${operationId}.` });
      }
    }

    const selected = new Set(input.operationIds);
    const skippedOperationIds = candidate.operations
      .filter((operation) => operation.status === 'pending' && !selected.has(operation.id))
      .map((operation) => operation.id);

    return this.applyRepository().applyCandidateOperations({
      candidateChangeSetId: input.candidateChangeSetId,
      operationIds: input.operationIds,
      skippedOperationIds,
      status: 'partially_applied',
      idempotencyKey: input.idempotencyKey,
      appliedBy: input.appliedBy,
    });
  }

  async rejectCandidateChangeSet(candidateChangeSetId: string): Promise<CandidateChangeSetWithOperations> {
    const candidate = await this.readCandidate(candidateChangeSetId);
    assertCandidateSetTransition(candidate.set.status, 'rejected');
    return this.repository.updateCandidateState({ candidateChangeSetId, status: 'rejected' });
  }

  async supersedeCandidateChangeSet(
    candidateChangeSetId: string,
    supersededById: string,
  ): Promise<CandidateChangeSetWithOperations> {
    assertNonBlank(supersededById, 'supersededById');
    const candidate = await this.readCandidate(candidateChangeSetId);
    assertCandidateSetTransition(candidate.set.status, 'superseded');
    return this.repository.updateCandidateState({ candidateChangeSetId, status: 'superseded', supersededById });
  }

  async editCandidateOperation(input: EditCandidateOperationInput) {
    assertCandidateOperationPayload(input.payload);
    const candidate = await this.readCandidate(input.candidateChangeSetId);
    if (candidate.set.status !== 'pending') {
      throw new AppError({ code: 'validation_error', message: 'Only pending candidate change sets can be edited.' });
    }
    const operation = candidate.operations.find((candidateOperation) => candidateOperation.id === input.candidateOperationId);
    if (!operation) {
      throw new AppError({ code: 'validation_error', message: `Candidate operation does not exist: ${input.candidateOperationId}.` });
    }
    if (operation.status !== 'pending') {
      throw new AppError({ code: 'validation_error', message: 'Only pending candidate operations can be edited.' });
    }
    return this.repository.updateCandidateOperationPayload({
      candidateOperationId: input.candidateOperationId,
      payload: input.payload,
      editedBy: input.editedBy,
    });
  }

  async createCandidateChangeSet(input: CreateCandidateChangeSetInput): Promise<CandidateChangeSetWithOperations> {
    assertNonBlank(input.mindMapId, 'mindMapId');
    assertNonBlank(input.branchId, 'branchId');
    assertNonBlank(input.baseVersionId, 'baseVersionId');
    assertTargetScope(input.targetScope);

    if (input.operations.length === 0) {
      throw new AppError({ code: 'validation_error', message: 'Candidate change set must include at least one operation.' });
    }

    for (const operation of input.operations) {
      assertCandidateOperationPayload(operation);
    }

    return this.repository.createCandidateChangeSet({
      mindMapId: input.mindMapId,
      branchId: input.branchId,
      baseVersionId: input.baseVersionId,
      targetScope: input.targetScope,
      source: input.source,
      createdBy: input.createdBy,
      operations: input.operations.map((operation, index) => ({
        operationType: operation.type,
        payload: operation,
        sortOrder: index,
      })),
    });
  }
  private async readCandidate(candidateChangeSetId: string): Promise<CandidateChangeSetWithOperations> {
    const candidate = await this.repository.getCandidateChangeSet(candidateChangeSetId);
    if (!candidate) {
      throw new AppError({ code: 'validation_error', message: `Candidate change set does not exist: ${candidateChangeSetId}.` });
    }
    return candidate;
  }

  private async readPendingCandidate(candidateChangeSetId: string): Promise<CandidateChangeSetWithOperations> {
    const candidate = await this.readCandidate(candidateChangeSetId);
    assertCandidateSetTransition(candidate.set.status, candidate.set.status === 'pending' ? 'applied' : 'pending');
    if (candidate.operations.some((operation) => operation.status !== 'pending')) {
      throw new AppError({ code: 'validation_error', message: 'Candidate operations must all be pending before apply.' });
    }
    for (const operation of candidate.operations) {
      assertCandidateOperationPayload(operation.payload);
    }
    return candidate;
  }

  private applyRepository(): CandidateApplyRepository {
    const repository = this.repository as CandidateApplyRepository;
    if (typeof repository.applyCandidateOperations !== 'function') {
      throw new AppError({ code: 'validation_error', message: 'Candidate apply repository is not configured.' });
    }
    return repository;
  }
}

function assertTargetScope(scope: CandidateTargetScope): void {
  if (scope.kind === 'mind_map') {
    return;
  }
  assertNonBlank(scope.nodeId, 'targetScope.nodeId');
}

function assertNonBlank(value: string | undefined, fieldName: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError({ code: 'validation_error', message: `${fieldName} must be a non-empty string.` });
  }
}
