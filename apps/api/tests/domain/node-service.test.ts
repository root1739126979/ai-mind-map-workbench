import { describe, expect, it } from 'vitest';

import { createRootNode, editNode, type VersionedMutationCommitter } from '../../src/domain/index.js';

function createCommitter() {
  const calls: unknown[] = [];
  const committer: VersionedMutationCommitter = async (input) => {
    calls.push(input);
    return { changeLogId: 'change-log-1', newVersionId: 'version-2', idempotent: false };
  };

  return { calls, committer };
}

describe('node service', () => {
  it('creates a root node through a versioned mutation', async () => {
    const { calls, committer } = createCommitter();

    const result = await createRootNode(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-1',
        nodeId: 'node-1',
        title: 'Root',
        summary: 'Summary',
        createdBy: 'user-1',
      },
      committer,
    );

    expect(result).toEqual({
      nodeId: 'node-1',
      changeLogId: 'change-log-1',
      newVersionId: 'version-2',
      idempotent: false,
    });
    expect(calls).toEqual([
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-1',
        createdBy: 'user-1',
        operations: [
          {
            type: 'create_root_node',
            nodeId: 'node-1',
            title: 'Root',
            summary: 'Summary',
          },
        ],
      },
    ]);
  });

  it('rejects creating a root node with a blank title', async () => {
    const { committer } = createCommitter();

    await expect(
      createRootNode(
        {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-1',
          nodeId: 'node-1',
          title: '  ',
        },
        committer,
      ),
    ).rejects.toThrow(/title/i);
  });

  it('edits a node through a versioned mutation', async () => {
    const { calls, committer } = createCommitter();

    const result = await editNode(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-2',
        nodeId: 'node-1',
        patch: { title: 'Updated', tags: ['next'] },
        createdBy: 'user-1',
      },
      committer,
    );

    expect(result).toEqual({
      nodeId: 'node-1',
      changeLogId: 'change-log-1',
      newVersionId: 'version-2',
      idempotent: false,
    });
    expect(calls).toEqual([
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-2',
        createdBy: 'user-1',
        operations: [
          {
            type: 'edit_node',
            nodeId: 'node-1',
            patch: { title: 'Updated', tags: ['next'] },
          },
        ],
      },
    ]);
  });

  it('rejects editing a node with an empty patch', async () => {
    const { committer } = createCommitter();

    await expect(
      editNode(
        {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-2',
          nodeId: 'node-1',
          patch: {},
        },
        committer,
      ),
    ).rejects.toThrow(/patch/i);
  });
});
