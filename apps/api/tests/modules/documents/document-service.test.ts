import { describe, expect, it } from 'vitest';

import {
  assertDocumentStatusTransition,
  createDocumentRecord,
  markDocumentFailed,
  markDocumentStored,
  type DocumentStatus,
} from '../../../src/modules/documents/index.js';

describe('document service', () => {
  it('tracks upload metadata and moves stored documents to parse pending', () => {
    const created = createDocumentRecord({
      id: 'document-1',
      mindMapId: 'mind-map-1',
      originalFileName: 'spec.md',
      mimeType: 'text/markdown',
      sizeBytes: 42,
      contentHash: 'sha256:abc',
      storageUri: 'local://documents/spec.md',
    });

    expect(created.status).toBe('uploading');

    const stored = markDocumentStored(created);

    expect(stored.status).toBe('parse_pending');
    expect(stored.errorMessage).toBeUndefined();
  });

  it('allows parse failure without deleting file metadata', () => {
    const failed = markDocumentFailed(
      {
        id: 'document-1',
        mindMapId: 'mind-map-1',
        originalFileName: 'broken.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 100,
        storageUri: 'local://documents/broken.pdf',
        contentHash: 'sha256:def',
        status: 'parse_pending',
      },
      'pdf parser unavailable',
    );

    expect(failed).toMatchObject({
      status: 'failed',
      storageUri: 'local://documents/broken.pdf',
      errorMessage: 'pdf parser unavailable',
    });
  });

  it('rejects invalid document status transitions', () => {
    expect(() => assertDocumentStatusTransition('parsed' satisfies DocumentStatus, 'uploading')).toThrow(/invalid/i);
    expect(() => assertDocumentStatusTransition('stored', 'parse_pending')).not.toThrow();
  });
});
