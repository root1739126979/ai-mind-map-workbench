import { describe, expect, it } from 'vitest';

import {
  CandidateChangeService,
  type CandidateChangeRepository,
  type CandidateChangeSetRecord,
  type CandidateOperationRecord,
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
const pendingOperation: CandidateOperationRecord = {
  id: 'operation-1',
  candidateChangeSetId: 'candidate-1',
  operationType: 'edit_node',
  payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'Old' } },
  sortOrder: 0,
  status: 'pending',
  appliedChangeLogId: null,
  errorCode: null,
  errorMessage: null,
  editedBy: null,
  editedAt: null,
  createdAt: now,
  updatedAt: now,
};

function repository(operation: CandidateOperationRecord, updates: unknown[]): CandidateChangeRepository {
  return {
    async createCandidateChangeSet() {
      throw new Error('unused');
    },
    async getCandidateChangeSet() {
      return { set, operations: [operation] };
    },
    async updateCandidateState() {
      throw new Error('unused');
    },
    async updateCandidateOperationPayload(input) {
      updates.push(input);
      return { ...operation, payload: input.payload, editedBy: input.editedBy ?? null };
    },
  };
}

describe('CandidateChangeService edit operation', () => {
  it('edits a pending operation only after validating the replacement payload', async () => {
    const updates: unknown[] = [];
    const service = new CandidateChangeService(repository(pendingOperation, updates));

    const result = await service.editCandidateOperation({
      candidateChangeSetId: 'candidate-1',
      candidateOperationId: 'operation-1',
      payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'New' } },
      editedBy: 'user-1',
    });

    expect(result.payload).toEqual({ type: 'edit_node', nodeId: 'node-1', patch: { title: 'New' } });
    expect(updates).toHaveLength(1);
  });

  it('does not persist invalid replacement payloads', async () => {
    const updates: unknown[] = [];
    const service = new CandidateChangeService(repository(pendingOperation, updates));

    await expect(
      service.editCandidateOperation({
        candidateChangeSetId: 'candidate-1',
        candidateOperationId: 'operation-1',
        payload: { type: 'edit_node', nodeId: 'node-1', patch: {} },
      }),
    ).rejects.toMatchObject({ code: 'validation_error' });
    expect(updates).toEqual([]);
  });

  it('rejects editing an applied operation', async () => {
    const updates: unknown[] = [];
    const service = new CandidateChangeService(repository({ ...pendingOperation, status: 'applied' }, updates));

    await expect(
      service.editCandidateOperation({
        candidateChangeSetId: 'candidate-1',
        candidateOperationId: 'operation-1',
        payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'New' } },
      }),
    ).rejects.toMatchObject({ code: 'validation_error' });
    expect(updates).toEqual([]);
  });
});
