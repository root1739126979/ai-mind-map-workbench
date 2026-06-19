import { describe, expect, it } from 'vitest';

import { chunkPlainTextDocument, createDocumentChunks } from '../../../src/modules/documents/chunks.js';

describe('document chunks', () => {
  it('preserves chunk order, title path, location, and content hash', () => {
    const parsed = chunkPlainTextDocument({
      documentId: 'document-1',
      text: '# Intro\nFirst paragraph.\n\n## Details\nSecond paragraph.',
      targetChunkChars: 24,
      overlapChars: 4,
    });
    const chunks = createDocumentChunks(parsed);

    expect(chunks.map((chunk) => chunk.sequence)).toEqual([0, 1, 2]);
    expect(chunks[0]).toMatchObject({ documentId: 'document-1', titlePath: ['Intro'], location: { startOffset: 0 } });
    expect(chunks[2].titlePath).toContain('Details');
    expect(chunks.every((chunk) => chunk.contentHash.startsWith('sha256:'))).toBe(true);
  });
});
