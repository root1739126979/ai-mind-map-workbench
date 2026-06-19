export type EmbeddingSubjectType = 'node' | 'document_chunk';

export interface EmbeddingOutboxEvent {
  readonly id: string;
  readonly payload: {
    readonly subjectType: EmbeddingSubjectType;
    readonly subjectId: string;
    readonly text: string;
  };
}

export async function consumeEmbeddingOutboxEvent(
  event: EmbeddingOutboxEvent,
  dependencies: {
    readonly provider: { readonly embed: (text: string) => Promise<readonly number[]> };
    readonly vectorIndex: {
      readonly upsert: (input: { readonly subjectType: EmbeddingSubjectType; readonly subjectId: string; readonly vector: readonly number[] }) => Promise<void>;
    };
    readonly outbox: {
      readonly markCompleted: (eventId: string) => Promise<void>;
      readonly markFailed: (eventId: string, error: { readonly message: string; readonly retryable: boolean }) => Promise<void>;
    };
  },
): Promise<void> {
  try {
    const vector = await dependencies.provider.embed(event.payload.text);
    await dependencies.vectorIndex.upsert({ subjectType: event.payload.subjectType, subjectId: event.payload.subjectId, vector });
    await dependencies.outbox.markCompleted(event.id);
  } catch (error) {
    await dependencies.outbox.markFailed(event.id, {
      message: error instanceof Error ? error.message : 'Unknown embedding failure',
      retryable: true,
    });
  }
}
