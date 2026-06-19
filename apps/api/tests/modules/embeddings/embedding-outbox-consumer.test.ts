import { describe, expect, it } from 'vitest';

import { consumeEmbeddingOutboxEvent } from '../../../src/modules/embeddings/index.js';

describe('embedding outbox consumer', () => {
  it('writes embeddings to vector index and marks event complete', async () => {
    const calls: string[] = [];
    await consumeEmbeddingOutboxEvent(
      { id: 'event-1', payload: { subjectType: 'document_chunk', subjectId: 'chunk-1', text: 'semantic text' } },
      {
        provider: { async embed(text) { calls.push(`embed:${text}`); return [0.1, 0.2]; } },
        vectorIndex: { async upsert(input) { calls.push(`upsert:${input.subjectType}:${input.subjectId}:${input.vector.join(',')}`); } },
        outbox: { async markCompleted(id) { calls.push(`complete:${id}`); }, async markFailed() { calls.push('failed'); } },
      },
    );

    expect(calls).toEqual(['embed:semantic text', 'upsert:document_chunk:chunk-1:0.1,0.2', 'complete:event-1']);
  });

  it('marks embedding failure retryable without blocking graph reads', async () => {
    const calls: string[] = [];
    await consumeEmbeddingOutboxEvent(
      { id: 'event-1', payload: { subjectType: 'node', subjectId: 'node-1', text: 'node text' } },
      {
        provider: { async embed() { throw new Error('provider down'); } },
        vectorIndex: { async upsert() { calls.push('upsert'); } },
        outbox: { async markCompleted() { calls.push('complete'); }, async markFailed(id, error) { calls.push(`failed:${id}:${error.retryable}`); } },
      },
    );

    expect(calls).toEqual(['failed:event-1:true']);
  });
});
