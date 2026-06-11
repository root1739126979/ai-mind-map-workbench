export const storageBoundary = {
  name: 'storage',
  responsibility:
    'S3-compatible object storage adapter for source documents, attachments, and exports.',
} as const;

export interface ObjectStoragePortPlaceholder {
  putObject(bucket: string, key: string, body: Uint8Array): Promise<void>;
  getObject(bucket: string, key: string): Promise<Uint8Array>;
}
