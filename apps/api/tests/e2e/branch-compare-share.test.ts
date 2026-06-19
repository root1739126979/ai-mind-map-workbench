import { describe, expect, it } from 'vitest';

import { createBranchFromVersion, compareVersionStates, createShareLinkForFixedVersion } from '../../src/modules/branches/branch-compare.js';
import type { VersionState } from '../../src/modules/versions/index.js';

const baseState: VersionState = {
  mindMapId: 'mind-map-1',
  versionId: 'version-main',
  snapshotHash: 'hash-main',
  nodes: [
    { id: 'root', title: 'Root' },
    { id: 'same', title: 'Same' },
    { id: 'updated', title: 'Old title', body: 'Old body' },
    { id: 'deleted', title: 'Deleted later' },
  ],
  treeEdges: [
    { parentNodeId: 'root', childNodeId: 'same', sortOrder: 0 },
    { parentNodeId: 'root', childNodeId: 'updated', sortOrder: 1 },
    { parentNodeId: 'root', childNodeId: 'deleted', sortOrder: 2 },
  ],
  contextEdges: [],
  sourceRefs: [],
};

const branchState: VersionState = {
  mindMapId: 'mind-map-1',
  versionId: 'version-branch',
  snapshotHash: 'hash-branch',
  nodes: [
    { id: 'root', title: 'Root' },
    { id: 'same', title: 'Same' },
    { id: 'updated', title: 'New title', body: 'New body' },
    { id: 'added', title: 'Added later' },
  ],
  treeEdges: [
    { parentNodeId: 'root', childNodeId: 'same', sortOrder: 0 },
    { parentNodeId: 'same', childNodeId: 'updated', sortOrder: 1 },
    { parentNodeId: 'root', childNodeId: 'added', sortOrder: 2 },
  ],
  contextEdges: [],
  sourceRefs: [],
};

describe('branch compare and fixed share', () => {
  it('creates a branch from a fixed version without changing the main branch cursor', async () => {
    const branch = await createBranchFromVersion(
      { mindMapId: 'mind-map-1', baseVersionId: 'version-main', name: 'Experiment' },
      {
        async createBranch(input) {
          return { id: 'branch-experiment', mindMapId: input.mindMapId, name: input.name, currentVersionId: input.baseVersionId };
        },
      },
    );

    expect(branch).toEqual({ id: 'branch-experiment', mindMapId: 'mind-map-1', name: 'Experiment', currentVersionId: 'version-main' });
  });

  it('keeps manual branch edits isolated from the main branch cursor', async () => {
    const cursorUpdates: string[] = [];
    await createBranchFromVersion(
      { mindMapId: 'mind-map-1', baseVersionId: 'version-main', name: 'Experiment' },
      {
        async createBranch(input) {
          cursorUpdates.push(`branch:${input.baseVersionId}`);
          return { id: 'branch-experiment', mindMapId: input.mindMapId, name: input.name, currentVersionId: input.baseVersionId };
        },
      },
    );

    expect(cursorUpdates).toEqual(['branch:version-main']);
  });

  it('summarizes added, updated, deleted nodes and edge changes between fixed versions', () => {
    expect(compareVersionStates(baseState, branchState)).toEqual({
      nodes: {
        added: [{ nodeId: 'added', title: 'Added later' }],
        updated: [{ nodeId: 'updated', beforeTitle: 'Old title', afterTitle: 'New title' }],
        deleted: [{ nodeId: 'deleted', title: 'Deleted later' }],
      },
      edges: {
        added: [
          { parentNodeId: 'same', childNodeId: 'updated' },
          { parentNodeId: 'root', childNodeId: 'added' },
        ],
        deleted: [
          { parentNodeId: 'root', childNodeId: 'updated' },
          { parentNodeId: 'root', childNodeId: 'deleted' },
        ],
      },
    });
  });

  it('creates a share link for a fixed branch version', async () => {
    const shareLink = await createShareLinkForFixedVersion(
      { tokenHash: 'token-hash-branch', mindMapId: 'mind-map-1', versionId: 'version-branch' },
      {
        async createShareLink(input) {
          return {
            id: 'share-link-branch',
            accessCount: 0,
            revokedAt: null,
            deletedAt: null,
            createdAt: new Date('2026-06-20T00:00:00.000Z'),
            expiresAt: null,
            passwordHash: null,
            exportRecordId: null,
            ...input,
          };
        },
      },
    );

    expect(shareLink).toMatchObject({ id: 'share-link-branch', versionId: 'version-branch', exportRecordId: null });
  });
});
