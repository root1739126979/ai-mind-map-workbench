import { describe, expect, it } from 'vitest';

import { PermissionGate } from '../../src/modules/permissions/index.js';
import { accessShareLink, type ShareLinkAccessRepository } from '../../src/modules/share-links/index.js';
import type { VersionStateRepository } from '../../src/modules/versions/index.js';

describe('readonly share link access', () => {
  const now = new Date('2026-06-20T12:00:00.000Z');

  function createShareRepository(target: 'version' | 'export'): ShareLinkAccessRepository {
    return {
      async findShareLinkByTokenHash(tokenHash) {
        if (tokenHash !== 'token-hash-1') {
          return null;
        }
        return {
          id: 'share-link-1',
          tokenHash,
          mindMapId: 'mind-map-1',
          versionId: target === 'version' ? 'version-1' : null,
          exportRecordId: target === 'export' ? 'export-record-1' : null,
          expiresAt: null,
          passwordHash: null,
          scopePayload: {},
          accessCount: 0,
          revokedAt: null,
          deletedAt: null,
          createdAt: now,
        };
      },
      async getExportRecord(exportRecordId) {
        if (exportRecordId !== 'export-record-1') {
          return null;
        }
        return {
          id: 'export-record-1',
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          template: 'general_ai',
          scopeType: 'version',
          scopePayload: { versionId: 'version-1' },
          contentHash: 'hash-1',
          inlineContent: '# Fixed export',
          storageUri: undefined,
          createdByUserId: 'user-1',
          createdAt: now,
          deletedAt: null,
        };
      },
    };
  }

  function createVersionRepository(): VersionStateRepository {
    return {
      async getVersionSnapshot() {
        return {
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          snapshotHash: 'snapshot-hash-1',
          graphState: {
            nodes: [{ id: 'root', title: 'Shared Root' }],
            treeEdges: [],
            contextEdges: [],
            sourceRefs: [],
          },
        };
      },
      async rebuildVersionState() {
        throw new Error('unexpected fallback');
      },
    };
  }

  it('returns fixed version state for a valid version share link', async () => {
    const result = await accessShareLink(
      { tokenHash: 'token-hash-1', now },
      {
        permissionGate: new PermissionGate(),
        shareRepository: createShareRepository('version'),
        versionStateRepository: createVersionRepository(),
      },
    );

    expect(result).toEqual({
      subject: { type: 'share_guest', shareLinkId: 'share-link-1' },
      kind: 'version_state',
      shareLinkId: 'share-link-1',
      versionState: {
        mindMapId: 'mind-map-1',
        versionId: 'version-1',
        snapshotHash: 'snapshot-hash-1',
        nodes: [{ id: 'root', title: 'Shared Root' }],
        treeEdges: [],
        contextEdges: [],
        sourceRefs: [],
      },
    });
  });

  it('returns fixed export content for an export record share link', async () => {
    const result = await accessShareLink(
      { tokenHash: 'token-hash-1', now },
      {
        permissionGate: new PermissionGate(),
        shareRepository: createShareRepository('export'),
        versionStateRepository: createVersionRepository(),
      },
    );

    expect(result).toMatchObject({
      kind: 'export_record',
      shareLinkId: 'share-link-1',
      exportRecord: { id: 'export-record-1', contentHash: 'hash-1', inlineContent: '# Fixed export' },
    });
  });

  it('keeps share guests from invoking AI, export, task logs, or original file access', async () => {
    const result = await accessShareLink(
      { tokenHash: 'token-hash-1', now },
      {
        permissionGate: new PermissionGate(),
        shareRepository: createShareRepository('version'),
        versionStateRepository: createVersionRepository(),
      },
    );

    const gate = new PermissionGate();
    expect(gate.can(result.subject, 'agent.invoke', { type: 'mind_map', id: 'mind-map-1' })).toEqual({
      allowed: false,
      reason: 'share_guest_readonly',
    });
    expect(gate.can(result.subject, 'export.markdown', { type: 'mind_map', id: 'mind-map-1' })).toEqual({
      allowed: false,
      reason: 'share_guest_readonly',
    });
    expect(gate.can(result.subject, 'task_log.view', { type: 'mind_map', id: 'mind-map-1' })).toEqual({
      allowed: false,
      reason: 'share_guest_readonly',
    });
    expect(gate.can(result.subject, 'document.view_original', { type: 'document', id: 'document-1' })).toEqual({
      allowed: false,
      reason: 'share_guest_readonly',
    });
  });
});
