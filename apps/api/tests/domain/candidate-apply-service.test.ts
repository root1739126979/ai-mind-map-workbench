import { describe, expect, it } from 'vitest';

import {
  CandidateChangeService,
  type CandidateChangeSetRecord,
  type CandidateOperationRecord,
  type CandidateApplyRepository,
} from '../../src/domain/index.js';

const now = new Date('2026-06-12T00:00:00.000Z');
const set: CandidateChangeSetRecord = {
  id: 'candidate-1',
  mindMapId: 'mind-map-1',
  branchId: 'branch-1',
  baseVersionId: 'version-1',
  targetScope: { kind: 'mind_map' },
  source: 'ai_runtime',
  status: 'pending',
  supersededById: null,
  createdBy: null,
  createdAt: now,
  updatedAt: now,
  deletedAt: null,
};
const operations: CandidateOperationRecord[] = [
  {
    id: 'operation-1',
    candidateChangeSetId: set.id,
    operationType: 'edit_node',
    payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } },
    sortOrder: 0,
    status: 'pending',
    appliedChangeLogId: null,
    errorCode: null,
    errorMessage: null,
    editedBy: null,
    editedAt: null,
    createdAt: now,
    updatedAt: now,
  },
];

describe('CandidateChangeService apply flows', () => {
  it('applies all candidate operations transactionally and marks them applied', async () => {
    const calls: string[] = [];
    const repository: CandidateApplyRepository = {
      async createCandidateChangeSet() {
        throw new Error('unused');
      },
      async getCandidateChangeSet() {
        return { set, operations };
      },
      async updateCandidateState() {
        throw new Error('unused');
      },
      async updateCandidateOperationPayload() {
        throw new Error('unused');
      },
      async applyCandidateOperations(input) {
        calls.push(`${input.candidateChangeSetId}:${input.operationIds.join(',')}:${input.status}:${input.idempotencyKey}:${input.appliedBy}`);
        return { changeLogId: 'change-log-1', newVersionId: 'version-2', idempotent: false };
      },
    };
    const service = new CandidateChangeService(repository);

    const result = await service.applyCandidateChangeSet({
      candidateChangeSetId: 'candidate-1',
      idempotencyKey: 'candidate-1:apply',
      appliedBy: 'user-1',
    });

    expect(result).toEqual({ changeLogId: 'change-log-1', newVersionId: 'version-2', idempotent: false });
    expect(calls).toEqual(['candidate-1:operation-1:applied:candidate-1:apply:user-1']);
  });

  it('rejects applying non-pending candidates before official writes', async () => {
    const calls: string[] = [];
    const repository: CandidateApplyRepository = {
      async createCandidateChangeSet() {
        throw new Error('unused');
      },
      async getCandidateChangeSet() {
        return { set: { ...set, status: 'applied' }, operations };
      },
      async updateCandidateState() {
        throw new Error('unused');
      },
      async updateCandidateOperationPayload() {
        throw new Error('unused');
      },
      async applyCandidateOperations() {
        calls.push('applyCandidateOperations');
        throw new Error('must not write');
      },
    };
    const service = new CandidateChangeService(repository);

    await expect(
      service.applyCandidateChangeSet({ candidateChangeSetId: 'candidate-1', idempotencyKey: 'idem', appliedBy: 'user-1' }),
    ).rejects.toMatchObject({ code: 'validation_error' });
    expect(calls).toEqual([]);
  });

  it('applies selected operations and marks the set partially applied', async () => {
    const calls: string[] = [];
    const repository: CandidateApplyRepository = {
      async createCandidateChangeSet() {
        throw new Error('unused');
      },
      async getCandidateChangeSet() {
        return { set, operations: [...operations, { ...operations[0], id: 'operation-2', sortOrder: 1 }] };
      },
      async updateCandidateState() {
        throw new Error('unused');
      },
      async updateCandidateOperationPayload() {
        throw new Error('unused');
      },
      async applyCandidateOperations(input) {
        calls.push(`${input.operationIds.join(',')}:${input.skippedOperationIds.join(',')}:${input.status}`);
        return { changeLogId: 'change-log-1', newVersionId: 'version-2', idempotent: false };
      },
    };
    const service = new CandidateChangeService(repository);

    await service.applyCandidateOperations({
      candidateChangeSetId: 'candidate-1',
      operationIds: ['operation-1'],
      idempotencyKey: 'partial',
      appliedBy: 'user-1',
    });

    expect(calls).toEqual(['operation-1:operation-2:partially_applied']);
  });
});
