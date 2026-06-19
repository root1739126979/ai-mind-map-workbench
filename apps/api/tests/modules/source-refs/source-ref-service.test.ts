import { describe, expect, it } from 'vitest';

import { createSourceRef } from '../../../src/modules/source-refs/index.js';

describe('source refs', () => {
  it('links node content to document chunks without embedding source text in node body', async () => {
    const sourceRef = await createSourceRef(
      {
        id: 'source-ref-1',
        mindMapId: 'mind-map-1',
        nodeId: 'node-1',
        documentChunkId: 'chunk-1',
        quoteRange: { startOffset: 0, endOffset: 12 },
        refType: 'evidence',
        confidence: 0.9,
        reason: 'imported from guide',
      },
      {
        async documentChunkExists(chunkId) {
          return chunkId === 'chunk-1';
        },
      },
    );

    expect(sourceRef).toMatchObject({ nodeId: 'node-1', documentChunkId: 'chunk-1', refType: 'evidence' });
    expect(sourceRef).not.toHaveProperty('nodeBody');
  });

  it('rejects refs to missing document chunks', async () => {
    await expect(
      createSourceRef(
        {
          id: 'source-ref-1',
          mindMapId: 'mind-map-1',
          nodeId: 'node-1',
          documentChunkId: 'missing',
          refType: 'evidence',
          confidence: 0.5,
          reason: 'bad link',
        },
        { async documentChunkExists() { return false; } },
      ),
    ).rejects.toThrow(/document chunk/i);
  });
});
