import { describe, expect, it } from 'vitest';

import { createExportRecord, type ExportRecordRepository } from '../../../src/modules/exports/index.js';

function createRepository(): ExportRecordRepository & { readonly records: unknown[] } {
  const records: unknown[] = [];
  return {
    records,
    async createExportRecord(input) {
      const record = {
        id: `export-record-${records.length + 1}`,
        createdAt: new Date(`2026-06-20T00:00:0${records.length}.000Z`),
        deletedAt: null,
        ...input,
      };
      records.push(record);
      return record;
    },
  };
}

describe('export record', () => {
  it('requires a mind map id and fixed version id', async () => {
    const repository = createRepository();

    await expect(
      createExportRecord(
        {
          mindMapId: '',
          versionId: 'version-1',
          scopeType: 'version',
          scopePayload: { versionId: 'version-1' },
          template: 'general_ai',
          contentHash: 'hash-1',
          inlineContent: '# Export',
          createdByUserId: 'user-1',
        },
        repository,
      ),
    ).rejects.toThrow('ExportRecord mindMapId is required.');

    await expect(
      createExportRecord(
        {
          mindMapId: 'mind-map-1',
          versionId: '',
          scopeType: 'version',
          scopePayload: { versionId: 'version-1' },
          template: 'general_ai',
          contentHash: 'hash-1',
          inlineContent: '# Export',
          createdByUserId: 'user-1',
        },
        repository,
      ),
    ).rejects.toThrow('ExportRecord versionId is required.');
  });

  it('creates distinct records for different templates on the same fixed version', async () => {
    const repository = createRepository();

    const general = await createExportRecord(
      {
        mindMapId: 'mind-map-1',
        versionId: 'version-1',
        scopeType: 'version',
        scopePayload: { versionId: 'version-1' },
        template: 'general_ai',
        contentHash: 'hash-general',
        inlineContent: '# General export',
        createdByUserId: 'user-1',
      },
      repository,
    );
    const coding = await createExportRecord(
      {
        mindMapId: 'mind-map-1',
        versionId: 'version-1',
        scopeType: 'version',
        scopePayload: { versionId: 'version-1' },
        template: 'coding_agent',
        contentHash: 'hash-coding',
        inlineContent: '# Coding export',
        createdByUserId: 'user-1',
      },
      repository,
    );

    expect(general.id).not.toEqual(coding.id);
    expect(repository.records).toHaveLength(2);
  });

  it('appends a new record when exporting the same scope again', async () => {
    const repository = createRepository();
    const input = {
      mindMapId: 'mind-map-1',
      versionId: 'version-1',
      scopeType: 'node_subtree' as const,
      scopePayload: { rootNodeId: 'node-1' },
      template: 'general_ai' as const,
      contentHash: 'hash-1',
      inlineContent: '# Export',
      createdByUserId: 'user-1',
    };

    const first = await createExportRecord(input, repository);
    const second = await createExportRecord(input, repository);

    expect(first.id).toEqual('export-record-1');
    expect(second.id).toEqual('export-record-2');
    expect(repository.records).toHaveLength(2);
  });

  it('requires content hash and either storage uri or inline content', async () => {
    const repository = createRepository();

    await expect(
      createExportRecord(
        {
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          scopeType: 'version',
          scopePayload: { versionId: 'version-1' },
          template: 'general_ai',
          contentHash: ' ',
          inlineContent: '# Export',
          createdByUserId: 'user-1',
        },
        repository,
      ),
    ).rejects.toThrow('ExportRecord contentHash is required.');

    await expect(
      createExportRecord(
        {
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          scopeType: 'version',
          scopePayload: { versionId: 'version-1' },
          template: 'general_ai',
          contentHash: 'hash-1',
          createdByUserId: 'user-1',
        },
        repository,
      ),
    ).rejects.toThrow('ExportRecord requires storageUri or inlineContent.');
  });
});
