import { createHash } from 'node:crypto';

export interface SaveFileInput {
  readonly fileName: string;
  readonly bytes: Uint8Array;
}

export interface StoredFileDescriptor {
  readonly storageUri: string;
  readonly contentHash: string;
  readonly sizeBytes: number;
}

export interface FileStorageAdapter {
  readonly save: (input: SaveFileInput) => Promise<StoredFileDescriptor>;
  readonly read: (storageUri: string) => Promise<Uint8Array>;
  readonly exists: (storageUri: string) => Promise<boolean>;
  readonly delete: (storageUri: string) => Promise<void>;
}

export function createInMemoryFileStorage(): FileStorageAdapter {
  const files = new Map<string, Uint8Array>();

  return {
    async save(input) {
      const storageUri = `memory://${input.fileName}`;
      const bytes = new Uint8Array(input.bytes);
      files.set(storageUri, bytes);
      return { storageUri, contentHash: createContentHash(bytes), sizeBytes: bytes.byteLength };
    },
    async read(storageUri) {
      const bytes = files.get(storageUri);
      if (!bytes) {
        throw new Error(`File not found: ${storageUri}`);
      }
      return new Uint8Array(bytes);
    },
    async exists(storageUri) {
      return files.has(storageUri);
    },
    async delete(storageUri) {
      files.delete(storageUri);
    },
  };
}

export function createContentHash(bytes: Uint8Array | string): string {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}
