import { AppError } from '../../shared/index.js';

export type DocumentStatus = 'uploading' | 'stored' | 'parse_pending' | 'parsed' | 'failed' | 'missing_file';

export interface DocumentRecord {
  readonly id: string;
  readonly mindMapId: string;
  readonly originalFileName: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly storageUri: string;
  readonly contentHash: string;
  readonly status: DocumentStatus;
  readonly errorMessage?: string;
}

const allowedTransitions: Record<DocumentStatus, readonly DocumentStatus[]> = {
  uploading: ['stored', 'failed', 'missing_file'],
  stored: ['parse_pending', 'failed', 'missing_file'],
  parse_pending: ['parsed', 'failed', 'missing_file'],
  parsed: ['parse_pending', 'missing_file'],
  failed: ['parse_pending', 'missing_file'],
  missing_file: ['stored', 'failed'],
};

export function createDocumentRecord(input: Omit<DocumentRecord, 'status'> & { readonly status?: DocumentStatus }): DocumentRecord {
  assertPositiveSize(input.sizeBytes);
  assertNonBlank(input.storageUri, 'storageUri');
  assertNonBlank(input.contentHash, 'contentHash');

  return { ...input, status: input.status ?? 'uploading' };
}

export function assertDocumentStatusTransition(from: DocumentStatus, to: DocumentStatus): void {
  if (!allowedTransitions[from].includes(to)) {
    throw new AppError({ code: 'validation_error', message: `Invalid document status transition: ${from} -> ${to}` });
  }
}

export function markDocumentStored(document: DocumentRecord): DocumentRecord {
  assertDocumentStatusTransition(document.status, 'stored');
  assertDocumentStatusTransition('stored', 'parse_pending');
  return { ...document, status: 'parse_pending', errorMessage: undefined };
}

export function markDocumentFailed(document: DocumentRecord, errorMessage: string): DocumentRecord {
  assertDocumentStatusTransition(document.status, 'failed');
  return { ...document, status: 'failed', errorMessage };
}

function assertPositiveSize(sizeBytes: number): void {
  if (!Number.isInteger(sizeBytes) || sizeBytes < 0) {
    throw new AppError({ code: 'validation_error', message: 'Document size must be a non-negative integer.' });
  }
}

function assertNonBlank(value: string, fieldName: string): void {
  if (value.trim().length === 0) {
    throw new AppError({ code: 'validation_error', message: `${fieldName} must not be blank.` });
  }
}
