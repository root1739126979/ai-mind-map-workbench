import { describe, expect, it } from 'vitest';

import { parseDocumentTask } from '../../../src/modules/documents/parse-document-task.js';

describe('parse document task', () => {
  it('parses markdown into chunks and marks the document parsed', async () => {
    const calls: string[] = [];
    const result = await parseDocumentTask(
      { documentId: 'document-1' },
      {
        documents: {
          async getById() {
            return {
              id: 'document-1',
              mindMapId: 'mind-map-1',
              originalFileName: 'guide.md',
              mimeType: 'text/markdown',
              sizeBytes: 20,
              storageUri: 'memory://guide.md',
              contentHash: 'sha256:source',
              status: 'parse_pending' as const,
            };
          },
          async markParsed(input) {
            calls.push(`markParsed:${input.documentId}`);
          },
          async markFailed(input) {
            calls.push(`markFailed:${input.documentId}:${input.errorMessage}`);
          },
        },
        storage: {
          async read() {
            return new TextEncoder().encode('# Heading\nBody text');
          },
        },
        chunks: {
          async replaceForDocument(input) {
            calls.push(`replaceChunks:${input.documentId}:${input.chunks.length}`);
          },
        },
      },
    );

    expect(result.status).toBe('parsed');
    expect(calls).toEqual(['replaceChunks:document-1:1', 'markParsed:document-1']);
  });

  it('keeps original file state traceable when parsing fails', async () => {
    const calls: string[] = [];
    const result = await parseDocumentTask(
      { documentId: 'document-1' },
      {
        documents: {
          async getById() {
            return {
              id: 'document-1',
              mindMapId: 'mind-map-1',
              originalFileName: 'bad.pdf',
              mimeType: 'application/pdf',
              sizeBytes: 20,
              storageUri: 'memory://bad.pdf',
              contentHash: 'sha256:source',
              status: 'parse_pending' as const,
            };
          },
          async markParsed() {
            calls.push('markParsed');
          },
          async markFailed(input) {
            calls.push(`markFailed:${input.errorMessage}`);
          },
        },
        storage: {
          async read() {
            throw new Error('missing external file');
          },
        },
        chunks: {
          async replaceForDocument() {
            calls.push('replaceChunks');
          },
        },
      },
    );

    expect(result.status).toBe('failed');
    expect(calls).toEqual(['markFailed:missing external file']);
  });
});
