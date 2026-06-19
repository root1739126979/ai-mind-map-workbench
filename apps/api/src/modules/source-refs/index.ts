import { AppError } from '../../shared/index.js';

export interface SourceRefInput {
  readonly id: string;
  readonly mindMapId: string;
  readonly nodeId: string;
  readonly documentChunkId: string;
  readonly chatMessageId?: string;
  readonly sourceNodeId?: string;
  readonly quoteRange?: { readonly startOffset: number; readonly endOffset: number };
  readonly refType: 'evidence' | 'quote' | 'summary' | 'derivation';
  readonly confidence: number;
  readonly reason: string;
}

export interface SourceRefRecord extends SourceRefInput {}

export async function createSourceRef(
  input: SourceRefInput,
  dependencies: { readonly documentChunkExists: (documentChunkId: string) => Promise<boolean> },
): Promise<SourceRefRecord> {
  if (!(await dependencies.documentChunkExists(input.documentChunkId))) {
    throw new AppError({ code: 'validation_error', message: `SourceRef document chunk does not exist: ${input.documentChunkId}` });
  }
  if (input.confidence < 0 || input.confidence > 1) {
    throw new AppError({ code: 'validation_error', message: 'SourceRef confidence must be between 0 and 1.' });
  }
  return { ...input };
}
