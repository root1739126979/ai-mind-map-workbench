import { describe, expect, it } from 'vitest';

import { createSemanticSearchService } from '../../../src/modules/semantic-search/index.js';

describe('semantic search', () => {
  it('returns only vector hits that resolve back to PostgreSQL facts', async () => {
    const service = createSemanticSearchService({
      embeddingProvider: { async embed() { return [0.3, 0.4]; } },
      vectorIndex: {
        async query() {
          return [
            { subjectType: 'node' as const, subjectId: 'node-1', score: 0.91 },
            { subjectType: 'document_chunk' as const, subjectId: 'missing-chunk', score: 0.88 },
          ];
        },
      },
      facts: {
        async nodeExists(id) { return id === 'node-1'; },
        async documentChunkExists(id) { return id === 'chunk-1'; },
      },
    });

    await expect(service.search({ queryText: 'architecture', limit: 5 })).resolves.toEqual([
      { subjectType: 'node', subjectId: 'node-1', score: 0.91 },
    ]);
  });
});
