import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/shared/index.js';
import { assertManualOperation } from '../../src/domain/index.js';

describe('assertManualOperation', () => {
  it('accepts a valid create root node operation', () => {
    const operation = {
      type: 'create_root_node',
      nodeId: 'node-1',
      title: 'Root topic',
      summary: 'A summary',
      body: 'Body text',
      aiSummary: 'AI summary',
      tags: ['strategy', 'phase-1'],
    };

    expect(() => assertManualOperation(operation)).not.toThrow();
  });

  it('rejects an unknown operation type', () => {
    expect(() =>
      assertManualOperation({
        type: 'delete_node',
        nodeId: 'node-1',
      }),
    ).toThrow(AppError);
  });

  it('rejects a create root node operation with a blank title', () => {
    expect(() =>
      assertManualOperation({
        type: 'create_root_node',
        nodeId: 'node-1',
        title: '   ',
      }),
    ).toThrow(/title/i);
  });

  it('rejects an edit node operation with an empty patch', () => {
    expect(() =>
      assertManualOperation({
        type: 'edit_node',
        nodeId: 'node-1',
        patch: {},
      }),
    ).toThrow(/patch/i);
  });

  it('rejects invalid tags', () => {
    expect(() =>
      assertManualOperation({
        type: 'edit_node',
        nodeId: 'node-1',
        patch: {
          tags: ['valid', '   '],
        },
      }),
    ).toThrow(/tags/i);
  });
});
