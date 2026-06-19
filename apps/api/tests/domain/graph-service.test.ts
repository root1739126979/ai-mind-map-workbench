import { describe, expect, it } from 'vitest';

import { moveNode, type GraphReadRepository, type VersionedMutationCommitter } from '../../src/domain/index.js';
import { AppError } from '../../src/shared/index.js';

const nodes = [{ nodeId: 'root' }, { nodeId: 'child' }, { nodeId: 'grandchild' }, { nodeId: 'other' }];
const edges = [
  { versionId: 'version-1', parentNodeId: null, childNodeId: 'root', sortOrder: 0 },
  { versionId: 'version-1', parentNodeId: 'root', childNodeId: 'child', sortOrder: 0 },
  { versionId: 'version-1', parentNodeId: 'child', childNodeId: 'grandchild', sortOrder: 0 },
];

function createGraphRepository(overrides: Partial<GraphReadRepository> = {}): GraphReadRepository {
  return {
    async getVersionGraph() {
      return { nodes, treeEdges: edges };
    },
    ...overrides,
  };
}

function createCommitter() {
  const calls: unknown[] = [];
  const committer: VersionedMutationCommitter = async (input) => {
    calls.push(input);
    return { changeLogId: 'change-log-1', newVersionId: 'version-2', idempotent: false };
  };

  return { calls, committer };
}

describe('moveNode', () => {
  it('moves a node through a versioned mutation after validating the graph', async () => {
    const { calls, committer } = createCommitter();

    const result = await moveNode(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-move',
        nodeId: 'other',
        newParentNodeId: 'root',
        sortOrder: 2,
        createdBy: 'user-1',
      },
      createGraphRepository(),
      committer,
    );

    expect(result).toEqual({
      nodeId: 'other',
      changeLogId: 'change-log-1',
      newVersionId: 'version-2',
      idempotent: false,
    });
    expect(calls).toEqual([
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-move',
        createdBy: 'user-1',
        operations: [
          {
            type: 'move_node',
            nodeId: 'other',
            newParentNodeId: 'root',
            sortOrder: 2,
          },
        ],
      },
    ]);
  });

  it('rejects a missing new parent node', async () => {
    const { committer } = createCommitter();

    await expect(
      moveNode(
        {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-move',
          nodeId: 'child',
          newParentNodeId: 'missing',
          sortOrder: 0,
        },
        createGraphRepository(),
        committer,
      ),
    ).rejects.toThrow(/missing/i);
  });

  it('rejects moving a node under its descendant', async () => {
    const { committer } = createCommitter();

    await expect(
      moveNode(
        {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-move',
          nodeId: 'root',
          newParentNodeId: 'grandchild',
          sortOrder: 0,
        },
        createGraphRepository(),
        committer,
      ),
    ).rejects.toThrow(/cycle/i);
  });

  it('propagates versioned mutation conflicts', async () => {
    const committer: VersionedMutationCommitter = async () => {
      throw new AppError({ code: 'conflict_error', message: 'Conflict.' });
    };

    await expect(
      moveNode(
        {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-move',
          nodeId: 'other',
          newParentNodeId: 'root',
          sortOrder: 0,
        },
        createGraphRepository(),
        committer,
      ),
    ).rejects.toMatchObject({ code: 'conflict_error' });
  });
});
