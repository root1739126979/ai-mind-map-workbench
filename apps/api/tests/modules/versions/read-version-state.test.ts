import { describe, expect, it } from 'vitest';

import { readVersionState, type VersionStateRepository } from '../../../src/modules/versions/index.js';

function createRepository(): VersionStateRepository & {
  readonly branchCurrentVersionUpdates: string[];
  readonly changeLogsCreated: string[];
  setBranchCurrentVersion: (versionId: string) => void;
} {
  let branchCurrentVersionId = 'version-2';
  const branchCurrentVersionUpdates: string[] = [];
  const changeLogsCreated: string[] = [];
  const repository: VersionStateRepository & {
    readonly branchCurrentVersionUpdates: string[];
    readonly changeLogsCreated: string[];
    setBranchCurrentVersion: (versionId: string) => void;
  } = {
    branchCurrentVersionUpdates,
    changeLogsCreated,
    setBranchCurrentVersion(versionId) {
      branchCurrentVersionId = versionId;
    },
    async getVersionSnapshot(input) {
      if (input.versionId !== 'version-1') {
        return null;
      }

      return {
        mindMapId: 'mind-map-1',
        versionId: 'version-1',
        snapshotHash: 'snapshot-hash-1',
        graphState: {
          nodes: [
            { id: 'node-root', title: 'Root', body: 'Root body', status: 'active' },
            { id: 'node-child', title: 'Child', summary: 'Child summary', status: 'active' },
          ],
          treeEdges: [{ id: 'edge-root-child', parentNodeId: 'node-root', childNodeId: 'node-child', sortOrder: 0 }],
          contextEdges: [
            { id: 'context-1', fromNodeId: 'node-root', toNodeId: 'node-child', relation: 'supports', weight: 0.8 },
          ],
          sourceRefs: [
            {
              id: 'source-ref-1',
              nodeId: 'node-child',
              documentChunkId: 'chunk-1',
              refType: 'evidence',
              confidence: 0.9,
              reason: 'Imported source',
            },
          ],
        },
      };
    },
    async rebuildVersionState(input) {
      return {
        mindMapId: 'mind-map-1',
        versionId: input.versionId,
        snapshotHash: null,
        nodes: [{ id: 'node-fallback', title: 'Fallback', status: 'active' }],
        treeEdges: [],
        contextEdges: [],
        sourceRefs: [],
      };
    },
    async getBranchCurrentVersion() {
      return branchCurrentVersionId;
    },
    async updateBranchCurrentVersion(input) {
      branchCurrentVersionUpdates.push(input.versionId);
    },
    async createChangeLog(input) {
      changeLogsCreated.push(input.versionId);
    },
  };

  return repository;
}

describe('read version state', () => {
  it('reads a fixed version snapshot with nodes, tree edges, context edges, and source refs', async () => {
    const repository = createRepository();

    const state = await readVersionState({ versionId: 'version-1' }, repository);

    expect(state).toEqual({
      mindMapId: 'mind-map-1',
      versionId: 'version-1',
      snapshotHash: 'snapshot-hash-1',
      nodes: [
        { id: 'node-root', title: 'Root', body: 'Root body', status: 'active' },
        { id: 'node-child', title: 'Child', summary: 'Child summary', status: 'active' },
      ],
      treeEdges: [{ id: 'edge-root-child', parentNodeId: 'node-root', childNodeId: 'node-child', sortOrder: 0 }],
      contextEdges: [{ id: 'context-1', fromNodeId: 'node-root', toNodeId: 'node-child', relation: 'supports', weight: 0.8 }],
      sourceRefs: [
        {
          id: 'source-ref-1',
          nodeId: 'node-child',
          documentChunkId: 'chunk-1',
          refType: 'evidence',
          confidence: 0.9,
          reason: 'Imported source',
        },
      ],
    });
  });

  it('keeps historical version reads stable when branch current version changes', async () => {
    const repository = createRepository();

    const before = await readVersionState({ versionId: 'version-1' }, repository);
    repository.setBranchCurrentVersion('version-3');
    const after = await readVersionState({ versionId: 'version-1' }, repository);

    expect(after).toEqual(before);
  });

  it('does not create change logs or update branch current version while reading', async () => {
    const repository = createRepository();

    await readVersionState({ versionId: 'version-1' }, repository);

    expect(repository.branchCurrentVersionUpdates).toEqual([]);
    expect(repository.changeLogsCreated).toEqual([]);
  });

  it('falls back to repository facts when the target version has no snapshot', async () => {
    const repository = createRepository();

    await expect(readVersionState({ versionId: 'version-without-snapshot' }, repository)).resolves.toEqual({
      mindMapId: 'mind-map-1',
      versionId: 'version-without-snapshot',
      snapshotHash: null,
      nodes: [{ id: 'node-fallback', title: 'Fallback', status: 'active' }],
      treeEdges: [],
      contextEdges: [],
      sourceRefs: [],
    });
  });
});
