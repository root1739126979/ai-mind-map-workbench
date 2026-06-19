import type { DocumentRecord } from './index.js';
import { chunkPlainTextDocument, createDocumentChunks, type DocumentChunkRecord } from './chunks.js';

export interface ParseDocumentTaskDependencies {
  readonly documents: {
    readonly getById: (documentId: string) => Promise<DocumentRecord>;
    readonly markParsed: (input: { readonly documentId: string }) => Promise<void>;
    readonly markFailed: (input: { readonly documentId: string; readonly errorMessage: string }) => Promise<void>;
  };
  readonly storage: {
    readonly read: (storageUri: string) => Promise<Uint8Array>;
  };
  readonly chunks: {
    readonly replaceForDocument: (input: { readonly documentId: string; readonly chunks: readonly DocumentChunkRecord[] }) => Promise<void>;
  };
}

export async function parseDocumentTask(
  input: { readonly documentId: string },
  dependencies: ParseDocumentTaskDependencies,
): Promise<{ readonly status: 'parsed' | 'failed'; readonly chunks?: readonly DocumentChunkRecord[] }> {
  const document = await dependencies.documents.getById(input.documentId);

  try {
    const bytes = await dependencies.storage.read(document.storageUri);
    const text = new TextDecoder().decode(bytes);
    const parsedChunks = chunkPlainTextDocument({ documentId: document.id, text });
    const chunks = createDocumentChunks(parsedChunks);
    await dependencies.chunks.replaceForDocument({ documentId: document.id, chunks });
    await dependencies.documents.markParsed({ documentId: document.id });
    return { status: 'parsed', chunks };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown document parse error';
    await dependencies.documents.markFailed({ documentId: document.id, errorMessage });
    return { status: 'failed' };
  }
}
