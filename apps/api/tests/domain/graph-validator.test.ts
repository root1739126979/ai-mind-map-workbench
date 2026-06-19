import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/shared/index.js';
import {
  validateNoCycle,
  validateNodeExists,
  validateSinglePrimaryParent,
  validateSingleRoot,
} from '../../src/domain/index.js';

const nodes = [{ nodeId: 'root' }, { nodeId: 'child' }, { nodeId: 'grandchild' }, { nodeId: 'other' }];
const edges = [
  { versionId: 'version-1', parentNodeId: null, childNodeId: 'root', sortOrder: 0 },
  { versionId: 'version-1', parentNodeId: 'root', childNodeId: 'child', sortOrder: 0 },
  { versionId: 'version-1', parentNodeId: 'child', childNodeId: 'grandchild', sortOrder: 0 },
];

describe('graph validator', () => {
  it('accepts existing nodes', () => {
    expect(() => validateNodeExists('child', nodes)).not.toThrow();
  });

  it('rejects a missing node', () => {
    expect(() => validateNodeExists('missing', nodes)).toThrow(AppError);
  });

  it('rejects a root node with a parent edge', () => {
    expect(() => validateSingleRoot('child', edges)).toThrow(/root/i);
  });

  it('rejects duplicate primary parents in one version', () => {
    expect(() =>
      validateSinglePrimaryParent('version-1', 'child', [
        ...edges,
        { versionId: 'version-1', parentNodeId: 'other', childNodeId: 'child', sortOrder: 1 },
      ]),
    ).toThrow(/primary parent/i);
  });

  it('rejects a direct cycle candidate edge', () => {
    expect(() =>
      validateNoCycle(edges, {
        versionId: 'version-1',
        parentNodeId: 'child',
        childNodeId: 'root',
        sortOrder: 1,
      }),
    ).toThrow(/cycle/i);
  });

  it('rejects an indirect cycle candidate edge', () => {
    expect(() =>
      validateNoCycle(edges, {
        versionId: 'version-1',
        parentNodeId: 'grandchild',
        childNodeId: 'root',
        sortOrder: 1,
      }),
    ).toThrow(/cycle/i);
  });

  it('accepts an acyclic candidate edge', () => {
    expect(() =>
      validateNoCycle(edges, {
        versionId: 'version-1',
        parentNodeId: 'root',
        childNodeId: 'other',
        sortOrder: 1,
      }),
    ).not.toThrow();
  });
});
