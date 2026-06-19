import { describe, expect, it } from 'vitest';

import { createInMemoryFileStorage } from '../../../src/modules/file-storage/index.js';

describe('file storage adapter', () => {
  it('saves bytes outside Document records and reads them back by storage uri', async () => {
    const storage = createInMemoryFileStorage();

    const stored = await storage.save({ fileName: 'notes.txt', bytes: new TextEncoder().encode('hello source') });

    expect(stored.storageUri).toBe('memory://notes.txt');
    expect(stored.contentHash).toMatch(/^sha256:/);
    expect(await storage.exists(stored.storageUri)).toBe(true);
    await expect(storage.read(stored.storageUri)).resolves.toEqual(new TextEncoder().encode('hello source'));
  });
});
