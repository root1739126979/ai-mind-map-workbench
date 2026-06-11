export const vectorBoundary = {
  name: 'vector',
  responsibility:
    'Vector index adapter. pgvector is the Phase 1 starting point and remains rebuildable from PostgreSQL facts.',
} as const;

export interface VectorIndexPortPlaceholder {
  upsertEmbedding(id: string, embedding: readonly number[]): Promise<void>;
  searchNearest(embedding: readonly number[], limit: number): Promise<readonly string[]>;
}
