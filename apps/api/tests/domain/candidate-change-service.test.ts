import { describe, expect, it } from 'vitest';

import {
  CandidateChangeService,
  type CandidateChangeRepository,
  type CandidateChangeSetRecord,
  type CandidateOperationRecord,
} from '../../src/domain/index.js';

function createRepository() {
  const created: unknown[] = [];
  const operations: CandidateOperationRecord[] = [];
  const set: CandidateChangeSetRecord = {
    id: 'candidate-1',
    mindMapId: 'mind-map-1',
    branchId: 'branch-1',
    baseVersionId: 'version-1',
    targetScope: { kind: 'mind_map' },
    source: 'ai_runtime',
    status: 'pending',
    supersededById: null,
    createdBy: 'user-1',
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z'),
    deletedAt: null,
  };
  const repository: CandidateChangeRepository = {
    async createCandidateChangeSet(input) {
      created.push(input);
      operations.push(
        ...input.operations.map((operation, index) => ({
          id: `operation-${index + 1}`,
          candidateChangeSetId: set.id,
          operationType: operation.operationType,
          payload: operation.payload,
          sortOrder: operation.sortOrder,
          status: 'pending' as const,
          appliedChangeLogId: null,
          errorCode: null,
          errorMessage: null,
          editedBy: null,
          editedAt: null,
          createdAt: set.createdAt,
          updatedAt: set.updatedAt,
        })),
      );
      return { set, operations };
    },
    async getCandidateChangeSet() {
      return { set, operations };
    },
    async updateCandidateState() {
      return { set: { ...set, status: 'rejected' }, operations };
    },
    async updateCandidateOperationPayload() {
      return operations[0];
    },
  };
  return { created, repository };
}

describe('CandidateChangeService', () => {
  it('creates a pending candidate change set with ordered validated operations', async () => {
    const { created, repository } = createRepository();
    const service = new CandidateChangeService(repository);

    const result = await service.createCandidateChangeSet({
      mindMapId: 'mind-map-1',
      branchId: 'branch-1',
      baseVersionId: 'version-1',
      targetScope: { kind: 'mind_map' },
      source: 'ai_runtime',
      createdBy: 'user-1',
      operations: [
        { type: 'create_node', nodeId: 'node-new', parentNodeId: 'node-root', sortOrder: 0, title: 'New' },
        { type: 'edit_node', nodeId: 'node-root', patch: { summary: 'Updated' } },
      ],
    });

    expect(result.set.status).toBe('pending');
    expect(result.operations.map((operation) => operation.sortOrder)).toEqual([0, 1]);
    expect(created).toHaveLength(1);
  });

  it('does not persist invalid candidate operations', async () => {
    const { created, repository } = createRepository();
    const service = new CandidateChangeService(repository);

    await expect(
      service.createCandidateChangeSet({
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        targetScope: { kind: 'mind_map' },
        source: 'ai_runtime',
        operations: [{ type: 'edit_node', nodeId: 'node-root', patch: {} }],
      }),
    ).rejects.toMatchObject({ code: 'validation_error' });
    expect(created).toHaveLength(0);
  });
});
