import { describe, expect, it } from 'vitest';

import { CandidateChangeService, type CandidateChangeRepository, type CandidateChangeSetRecord } from '../../src/domain/index.js';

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
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  deletedAt: null,
};

function repository(currentSet: CandidateChangeSetRecord, updates: unknown[]): CandidateChangeRepository {
  return {
    async createCandidateChangeSet() {
      throw new Error('unused');
    },
    async getCandidateChangeSet() {
      return { set: currentSet, operations: [] };
    },
    async updateCandidateState(input) {
      updates.push(input);
      return { set: { ...currentSet, status: input.status, supersededById: input.supersededById ?? null }, operations: [] };
    },
    async updateCandidateOperationPayload() {
      throw new Error('unused');
    },
  };
}

describe('CandidateChangeService state transitions', () => {
  it('rejects a pending candidate without official writes', async () => {
    const updates: unknown[] = [];
    const service = new CandidateChangeService(repository(set, updates));

    const result = await service.rejectCandidateChangeSet('candidate-1');

    expect(result.set.status).toBe('rejected');
    expect(updates).toEqual([{ candidateChangeSetId: 'candidate-1', status: 'rejected' }]);
  });

  it('marks a pending candidate superseded by another candidate', async () => {
    const updates: unknown[] = [];
    const service = new CandidateChangeService(repository(set, updates));

    const result = await service.supersedeCandidateChangeSet('candidate-1', 'candidate-2');

    expect(result.set.status).toBe('superseded');
    expect(result.set.supersededById).toBe('candidate-2');
  });

  it('rejects terminal state transitions', async () => {
    const updates: unknown[] = [];
    const service = new CandidateChangeService(repository({ ...set, status: 'applied' }, updates));

    await expect(service.rejectCandidateChangeSet('candidate-1')).rejects.toMatchObject({ code: 'validation_error' });
    expect(updates).toEqual([]);
  });
});
