import { describe, expect, it } from 'vitest';

import { PrismaDomainRepository, type PrismaDomainClient } from '../../src/domain/index.js';

function createModel<TCreateResult = Record<string, unknown>>(createResult?: TCreateResult) {
  const calls: Array<{ method: string; args: unknown }> = [];
  return {
    calls,
    model: {
      async create(args: unknown) {
        calls.push({ method: 'create', args });
        return createResult ?? { id: 'created-id' };
      },
      async update(args: unknown) {
        calls.push({ method: 'update', args });
        return { id: 'updated-id' };
      },
      async updateMany(args: unknown) {
        calls.push({ method: 'updateMany', args });
        return { count: 1 };
      },
      async findUnique(args: unknown) {
        calls.push({ method: 'findUnique', args });
        return null;
      },
      async findFirst(args: unknown) {
        calls.push({ method: 'findFirst', args });
        return null;
      },
      async findMany(args: unknown) {
        calls.push({ method: 'findMany', args });
        return [];
      },
    },
  };
}

function candidateSetRecord() {
  return {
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
}

function candidateOperationRecord(sortOrder = 0) {
  return {
    id: `operation-${sortOrder + 1}`,
    candidateChangeSetId: 'candidate-1',
    operationType: 'edit_node',
    payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } },
    sortOrder,
    status: 'pending',
    appliedChangeLogId: null,
    errorCode: null,
    errorMessage: null,
    editedBy: null,
    editedAt: null,
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  };
}

function createClient(overrides: Partial<PrismaDomainClient> = {}) {
  const baseModel = createModel();
  const candidateChangeSet = createModel(candidateSetRecord());
  const candidateOperation = createModel(candidateOperationRecord());
  const client: PrismaDomainClient = {
    mindMap: baseModel.model,
    branch: baseModel.model,
    version: baseModel.model,
    node: baseModel.model,
    treeEdge: baseModel.model,
    changeLog: baseModel.model,
    snapshot: baseModel.model,
    candidateChangeSet: candidateChangeSet.model,
    candidateOperation: candidateOperation.model,
    async $transaction(work) {
      return work(client);
    },
    ...overrides,
  };
  return { client, candidateChangeSet, candidateOperation };
}

describe('Prisma candidate repository adapter', () => {
  it('creates a candidate change set with ordered operations in one transaction', async () => {
    const clientData = createClient();
    const repository = new PrismaDomainRepository(clientData.client);

    const result = await repository.createCandidateChangeSet({
      mindMapId: 'mind-map-1',
      branchId: 'branch-1',
      baseVersionId: 'version-1',
      targetScope: { kind: 'mind_map' },
      source: 'ai_runtime',
      createdBy: 'user-1',
      operations: [
        {
          operationType: 'edit_node',
          payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } },
          sortOrder: 0,
        },
      ],
    });

    expect(result.set.id).toBe('candidate-1');
    expect(result.operations).toHaveLength(1);
    expect(clientData.candidateChangeSet.calls[0]).toEqual({
      method: 'create',
      args: {
        data: {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          targetScope: { kind: 'mind_map' },
          source: 'ai_runtime',
          status: 'pending',
          createdBy: 'user-1',
        },
      },
    });
    expect(clientData.candidateOperation.calls[0]).toEqual({
      method: 'create',
      args: {
        data: {
          candidateChangeSetId: 'candidate-1',
          operationType: 'edit_node',
          payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } },
          sortOrder: 0,
          status: 'pending',
        },
      },
    });
  });

  it('reads candidate operations ordered by sortOrder', async () => {
    const setModel = createModel();
    const operationModel = createModel();
    const clientData = createClient({
      candidateChangeSet: {
        ...setModel.model,
        async findUnique(args: unknown) {
          setModel.calls.push({ method: 'findUnique', args });
          return candidateSetRecord();
        },
      },
      candidateOperation: {
        ...operationModel.model,
        async findMany(args: unknown) {
          operationModel.calls.push({ method: 'findMany', args });
          return [candidateOperationRecord(1), candidateOperationRecord(0)];
        },
      },
    });
    const repository = new PrismaDomainRepository(clientData.client);

    const result = await repository.getCandidateChangeSet('candidate-1');

    expect(result?.operations.map((operation) => operation.sortOrder)).toEqual([1, 0]);
    expect(operationModel.calls[0]).toEqual({
      method: 'findMany',
      args: { where: { candidateChangeSetId: 'candidate-1' }, orderBy: { sortOrder: 'asc' } },
    });
  });

  it('updates candidate state without touching official graph tables', async () => {
    const clientData = createClient({
      candidateChangeSet: {
        ...createModel().model,
        async update(args: unknown) {
          clientData.candidateChangeSet.calls.push({ method: 'update', args });
          return { ...candidateSetRecord(), status: 'rejected' };
        },
      },
    });
    const repository = new PrismaDomainRepository(clientData.client);

    await repository.updateCandidateState({ candidateChangeSetId: 'candidate-1', status: 'rejected' });

    expect(clientData.candidateChangeSet.calls[0]).toEqual({
      method: 'update',
      args: { where: { id: 'candidate-1' }, data: { status: 'rejected', supersededById: undefined } },
    });
  });
});
