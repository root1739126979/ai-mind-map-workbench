export const taskBoundary = {
  name: 'tasks',
  responsibility:
    'Async jobs for document import, embeddings, export, AI runtime orchestration, retries, and cancellation.',
} as const;

export interface TaskDefinitionPlaceholder {
  queueName: string;
  idempotencyKeyRequired: true;
}
