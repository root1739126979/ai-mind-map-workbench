import { describe, expect, it } from 'vitest';

import {
  createSnapshot,
  readSnapshot,
  stableStringifySnapshot,
  type SnapshotRepository,
} from '../../src/domain/index.js';

const graphState = {
  nodes: [
    { nodeId: 'node-2', title: 'B', tags: ['two', 'one'] },
    { title: 'A', nodeId: 'node-1' },
  ],
  treeEdges: [
    { versionId: 'version-1', parentNodeId: 'node-1', childNodeId: 'node-2', sortOrder: 0 },
    { childNodeId: 'node-1', parentNodeId: null, sortOrder: 0, versionId: 'version-1' },
  ],
  metadata: { createdBy: 'user-1', reason: 'checkpoint' },
};

function createRepository() {
  const saved: unknown[] = [];
  let storedPayload: { contentHash: string; serializedGraphState: string } | null = null;
  const repository: SnapshotRepository = {
    async saveSnapshot(input) {
      saved.push(input);
      storedPayload = {
        contentHash: input.contentHash,
        serializedGraphState: input.serializedGraphState,
      };
      return { snapshotId: 'snapshot-1' };
    },
    async getSnapshot(input) {
      if (!storedPayload) {
        return null;
      }

      return {
        snapshotId: 'snapshot-1',
        versionId: input.versionId,
        ...storedPayload,
      };
    },
  };

  return { saved, repository };
}

describe('snapshot service', () => {
  it('serializes equivalent graph states with stable key order', () => {
    const sameGraphDifferentKeyOrder = {
      metadata: { reason: 'checkpoint', createdBy: 'user-1' },
      treeEdges: graphState.treeEdges.map((edge) => ({ ...edge })).reverse().reverse(),
      nodes: graphState.nodes.map((node) => ({ ...node })),
    };

    expect(stableStringifySnapshot(graphState)).toEqual(stableStringifySnapshot(sameGraphDifferentKeyOrder));
  });

  it('saves a snapshot with a sha256 content hash and serialized graph state', async () => {
    const { saved, repository } = createRepository();

    const result = await createSnapshot('version-1', graphState, repository);

    expect(result).toEqual({ snapshotId: 'snapshot-1', contentHash: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(saved).toEqual([
      {
        versionId: 'version-1',
        contentHash: result.contentHash,
        serializedGraphState: stableStringifySnapshot(graphState),
      },
    ]);
  });

  it('reads and restores a stored snapshot', async () => {
    const { repository } = createRepository();
    const created = await createSnapshot('version-1', graphState, repository);

    const snapshot = await readSnapshot('version-1', repository);

    expect(snapshot).toEqual({
      snapshotId: 'snapshot-1',
      versionId: 'version-1',
      contentHash: created.contentHash,
      graphState,
    });
  });

  it('returns null when no snapshot exists', async () => {
    const { repository } = createRepository();

    await expect(readSnapshot('missing-version', repository)).resolves.toBeNull();
  });
});
