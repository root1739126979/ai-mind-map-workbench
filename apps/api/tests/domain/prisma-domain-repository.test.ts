import { describe, expect, it } from 'vitest';

import {
  MANUAL_OPERATION_SOURCE,
  PrismaDomainRepository,
  type PrismaDomainClient,
} from '../../src/domain/index.js';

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

function createClient(overrides: Partial<PrismaDomainClient> = {}) {
  const mindMap = createModel({ id: 'mind-map-1' });
  const branch = createModel({ id: 'branch-1', currentVersionId: 'version-1' });
  const version = createModel({ id: 'version-2' });
  const node = createModel({ id: 'node-1' });
  const treeEdge = createModel({ id: 'edge-1' });
  const changeLog = createModel({ id: 'change-log-1', newVersionId: 'version-2' });
  const snapshot = createModel({ id: 'snapshot-1' });
  const transactions: unknown[] = [];

  const client: PrismaDomainClient = {
    mindMap: mindMap.model,
    branch: branch.model,
    version: version.model,
    node: node.model,
    treeEdge: treeEdge.model,
    changeLog: changeLog.model,
    snapshot: snapshot.model,
    async $transaction(work) {
      transactions.push('transaction');
      return work(client);
    },
    ...overrides,
  };

  return { client, calls: { mindMap, branch, version, node, treeEdge, changeLog, snapshot }, transactions };
}

describe('PrismaDomainRepository', () => {
  it('creates mind map, branch, version, and pointer updates with Prisma arguments', async () => {
    const { client, calls } = createClient();
    const repository = new PrismaDomainRepository(client);

    await expect(
      repository.createMindMap({ title: 'Map', defaultModeId: 'mode-1', createdBy: 'user-1' }),
    ).resolves.toEqual({ mindMapId: 'mind-map-1' });
    await expect(
      repository.createBranch({ mindMapId: 'mind-map-1', name: 'main', createdBy: 'user-1' }),
    ).resolves.toEqual({ branchId: 'branch-1' });
    await expect(
      repository.createVersion({
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        sequence: 1,
        reason: 'initial',
        createdBy: 'user-1',
      }),
    ).resolves.toEqual({ versionId: 'version-2' });
    await repository.setBranchCurrentVersion({ branchId: 'branch-1', versionId: 'version-2' });
    await repository.setMindMapCurrentMainBranch({ mindMapId: 'mind-map-1', branchId: 'branch-1' });

    expect(calls.mindMap.calls[0]).toEqual({
      method: 'create',
      args: { data: { title: 'Map', defaultModeId: 'mode-1', createdBy: 'user-1' } },
    });
    expect(calls.branch.calls[0]).toEqual({
      method: 'create',
      args: { data: { mindMapId: 'mind-map-1', name: 'main' } },
    });
    expect(calls.version.calls[0]).toEqual({
      method: 'create',
      args: {
        data: {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          sequence: 1,
          reason: 'initial',
          createdBy: 'user-1',
        },
      },
    });
    expect(calls.branch.calls[1]).toEqual({
      method: 'update',
      args: { where: { id: 'branch-1' }, data: { currentVersionId: 'version-2' } },
    });
    expect(calls.mindMap.calls[1]).toEqual({
      method: 'update',
      args: { where: { id: 'mind-map-1' }, data: { currentMainBranchId: 'branch-1' } },
    });
  });

  it('wraps versioned mutation work in a Prisma transaction and maps lookup/CAS calls', async () => {
    const branch = createModel();
    const changeLog = createModel();
    const clientData = createClient({
      branch: {
        ...branch.model,
        async findUnique(args: unknown) {
          branch.calls.push({ method: 'findUnique', args });
          return { id: 'branch-1', currentVersionId: 'version-1' };
        },
        async updateMany(args: unknown) {
          branch.calls.push({ method: 'updateMany', args });
          return { count: 1 };
        },
      },
      changeLog: {
        ...changeLog.model,
        async findFirst(args: unknown) {
          changeLog.calls.push({ method: 'findFirst', args });
          return { id: 'change-log-1', newVersionId: 'version-2' };
        },
      },
    });
    const repository = new PrismaDomainRepository(clientData.client);

    const result = await repository.transaction(async (tx) => {
      const existing = await tx.findChangeLogByIdempotencyKey({
        mindMapId: 'mind-map-1',
        idempotencyKey: 'idem-1',
      });
      const foundBranch = await tx.getBranch({ branchId: 'branch-1' });
      const advanced = await tx.compareAndSetBranchVersion({
        branchId: 'branch-1',
        expectedCurrentVersionId: 'version-1',
        nextVersionId: 'version-2',
      });
      return { existing, foundBranch, advanced };
    });

    expect(clientData.transactions).toEqual(['transaction']);
    expect(result).toEqual({
      existing: { changeLogId: 'change-log-1', newVersionId: 'version-2' },
      foundBranch: { branchId: 'branch-1', currentVersionId: 'version-1' },
      advanced: true,
    });
    expect(changeLog.calls[0]).toEqual({
      method: 'findFirst',
      args: {
        where: { mindMapId: 'mind-map-1', idempotencyKey: 'idem-1', deletedAt: null },
      },
    });
    expect(branch.calls[1]).toEqual({
      method: 'updateMany',
      args: {
        where: { id: 'branch-1', currentVersionId: 'version-1', deletedAt: null },
        data: { currentVersionId: 'version-2' },
      },
    });
  });

  it('applies create, edit, and move operations to nodes and tree edges', async () => {
    const treeEdge = createModel();
    const clientData = createClient({
      treeEdge: {
        ...treeEdge.model,
        async findMany(args: unknown) {
          treeEdge.calls.push({ method: 'findMany', args });
          return [
            { parentNodeId: null, childNodeId: 'node-root', sortOrder: 0 },
            { parentNodeId: 'node-root', childNodeId: 'node-1', sortOrder: 0 },
          ];
        },
      },
    });
    const repository = new PrismaDomainRepository(clientData.client);

    await repository.transaction(async (tx) => {
      await tx.applyOperations({
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        createdBy: 'user-1',
        operations: [
          { type: 'create_root_node', nodeId: 'node-root', title: 'Root', tags: ['a'] },
          { type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited', status: 'archived' } },
          { type: 'move_node', nodeId: 'node-1', newParentNodeId: 'node-root', sortOrder: 2 },
        ],
      });
    });

    expect(clientData.calls.node.calls).toContainEqual({
      method: 'create',
      args: {
        data: {
          id: 'node-root',
          mindMapId: 'mind-map-1',
          title: 'Root',
          summary: undefined,
          body: undefined,
          aiSummary: undefined,
          tags: ['a'],
        },
      },
    });
    expect(clientData.calls.node.calls).toContainEqual({
      method: 'update',
      args: {
        where: { mindMapId_id: { mindMapId: 'mind-map-1', id: 'node-1' } },
        data: { title: 'Edited', status: 'archived' },
      },
    });
    expect(treeEdge.calls).toContainEqual({
      method: 'create',
      args: {
        data: {
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          parentNodeId: null,
          childNodeId: 'node-root',
          sortOrder: 0,
        },
      },
    });
    expect(treeEdge.calls).toContainEqual({
      method: 'create',
      args: {
        data: {
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          parentNodeId: 'node-root',
          childNodeId: 'node-1',
          sortOrder: 2,
        },
      },
    });
  });

  it('creates changelogs and snapshots with the expected JSON payloads', async () => {
    const { client, calls } = createClient();
    const repository = new PrismaDomainRepository(client);

    await expect(
      repository.createChangeLog({
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        newVersionId: 'version-2',
        idempotencyKey: 'idem-1',
        operations: [{ type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } }],
      }),
    ).resolves.toEqual({ changeLogId: 'change-log-1' });
    await expect(
      repository.saveSnapshot({
        versionId: 'version-2',
        contentHash: 'hash-1',
        serializedGraphState: '{"nodes":[]}',
      }),
    ).resolves.toEqual({ snapshotId: 'snapshot-1' });

    expect(calls.changeLog.calls[0]).toEqual({
      method: 'create',
      args: {
        data: {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          newVersionId: 'version-2',
          idempotencyKey: 'idem-1',
          source: MANUAL_OPERATION_SOURCE,
          operations: [{ type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } }],
        },
      },
    });
    expect(calls.snapshot.calls[0]).toEqual({
      method: 'create',
      args: {
        data: {
          versionId: 'version-2',
          contentHash: 'hash-1',
          graphState: { nodes: [] },
        },
      },
    });
  });
});
