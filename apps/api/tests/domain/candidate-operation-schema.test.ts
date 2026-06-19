import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/shared/index.js';
import { assertCandidateOperationPayload } from '../../src/domain/index.js';

describe('assertCandidateOperationPayload', () => {
  it('accepts create, edit, and move candidate operations', () => {
    expect(() =>
      assertCandidateOperationPayload({
        type: 'create_node',
        nodeId: 'node-new',
        parentNodeId: 'node-root',
        sortOrder: 1,
        title: 'New node',
        tags: ['ai'],
      }),
    ).not.toThrow();
    expect(() =>
      assertCandidateOperationPayload({ type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } }),
    ).not.toThrow();
    expect(() =>
      assertCandidateOperationPayload({ type: 'move_node', nodeId: 'node-1', newParentNodeId: 'node-root', sortOrder: 2 }),
    ).not.toThrow();
  });

  it('rejects unknown operation types and extra fields', () => {
    expect(() => assertCandidateOperationPayload({ type: 'delete_node', nodeId: 'node-1' })).toThrow(AppError);
    expect(() =>
      assertCandidateOperationPayload({
        type: 'create_node',
        nodeId: 'node-new',
        parentNodeId: 'node-root',
        sortOrder: 1,
        title: 'New node',
        unexpected: true,
      }),
    ).toThrow(AppError);
  });

  it('rejects invalid candidate payload details', () => {
    expect(() =>
      assertCandidateOperationPayload({ type: 'create_node', nodeId: 'node-new', parentNodeId: '', sortOrder: 0, title: '' }),
    ).toThrow(AppError);
    expect(() => assertCandidateOperationPayload({ type: 'edit_node', nodeId: 'node-1', patch: {} })).toThrow(AppError);
    expect(() =>
      assertCandidateOperationPayload({ type: 'move_node', nodeId: 'node-1', newParentNodeId: 'node-root', sortOrder: -1 }),
    ).toThrow(AppError);
  });
});
