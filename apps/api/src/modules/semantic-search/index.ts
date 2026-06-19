import type { EmbeddingSubjectType } from '../embeddings/index.js';

export interface SemanticSearchHit {
  readonly subjectType: EmbeddingSubjectType;
  readonly subjectId: string;
  readonly score: number;
}

export function createSemanticSearchService(dependencies: {
  readonly embeddingProvider: { readonly embed: (text: string) => Promise<readonly number[]> };
  readonly vectorIndex: { readonly query: (input: { readonly vector: readonly number[]; readonly limit: number }) => Promise<readonly SemanticSearchHit[]> };
  readonly facts: {
    readonly nodeExists: (nodeId: string) => Promise<boolean>;
    readonly documentChunkExists: (documentChunkId: string) => Promise<boolean>;
  };
}) {
  return {
    async search(input: { readonly queryText: string; readonly limit: number }): Promise<readonly SemanticSearchHit[]> {
      const vector = await dependencies.embeddingProvider.embed(input.queryText);
      const hits = await dependencies.vectorIndex.query({ vector, limit: input.limit });
      const verifiedHits: SemanticSearchHit[] = [];
      for (const hit of hits) {
        if (hit.subjectType === 'node' && (await dependencies.facts.nodeExists(hit.subjectId))) {
          verifiedHits.push(hit);
        }
        if (hit.subjectType === 'document_chunk' && (await dependencies.facts.documentChunkExists(hit.subjectId))) {
          verifiedHits.push(hit);
        }
      }
      return verifiedHits;
    },
  };
}
