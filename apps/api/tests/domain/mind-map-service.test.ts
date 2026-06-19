import { describe, expect, it } from 'vitest';

import { createMindMap } from '../../src/domain/index.js';

function createRepository() {
  const calls: string[] = [];

  return {
    calls,
    repository: {
      async createMindMap(input: { title: string; defaultModeId?: string; createdBy?: string }) {
        calls.push(`createMindMap:${input.title}:${input.defaultModeId ?? ''}:${input.createdBy ?? ''}`);
        return { mindMapId: 'mind-map-1' };
      },
      async createBranch(input: { mindMapId: string; name: string; createdBy?: string }) {
        calls.push(`createBranch:${input.mindMapId}:${input.name}:${input.createdBy ?? ''}`);
        return { branchId: 'branch-1' };
      },
      async createVersion(input: {
        mindMapId: string;
        branchId: string;
        sequence: number;
        reason: string;
        createdBy?: string;
      }) {
        calls.push(
          `createVersion:${input.mindMapId}:${input.branchId}:${input.sequence}:${input.reason}:${input.createdBy ?? ''}`,
        );
        return { versionId: 'version-1' };
      },
      async setBranchCurrentVersion(input: { branchId: string; versionId: string }) {
        calls.push(`setBranchCurrentVersion:${input.branchId}:${input.versionId}`);
      },
      async setMindMapCurrentMainBranch(input: { mindMapId: string; branchId: string }) {
        calls.push(`setMindMapCurrentMainBranch:${input.mindMapId}:${input.branchId}`);
      },
    },
  };
}

describe('createMindMap', () => {
  it('creates a mind map with a main branch and initial version in order', async () => {
    const { calls, repository } = createRepository();

    const result = await createMindMap(
      { title: 'Product Strategy', defaultModeId: 'mode-default', createdBy: 'user-1' },
      repository,
    );

    expect(result).toEqual({
      mindMapId: 'mind-map-1',
      branchId: 'branch-1',
      initialVersionId: 'version-1',
    });
    expect(calls).toEqual([
      'createMindMap:Product Strategy:mode-default:user-1',
      'createBranch:mind-map-1:main:user-1',
      'createVersion:mind-map-1:branch-1:1:initial:user-1',
      'setBranchCurrentVersion:branch-1:version-1',
      'setMindMapCurrentMainBranch:mind-map-1:branch-1',
    ]);
  });

  it('rejects a blank title', async () => {
    const { repository } = createRepository();

    await expect(createMindMap({ title: '   ' }, repository)).rejects.toThrow(/title/i);
  });
});
