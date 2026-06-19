import { describe, expect, it } from 'vitest';

import { createShareLink, evaluateShareLinkAccess, type ShareLinkRepository } from '../../../src/modules/share-links/index.js';

function createRepository(): ShareLinkRepository & { readonly links: unknown[] } {
  const links: unknown[] = [];
  return {
    links,
    async createShareLink(input) {
      const link = {
        id: `share-link-${links.length + 1}`,
        accessCount: 0,
        revokedAt: null,
        deletedAt: null,
        createdAt: new Date('2026-06-20T00:00:00.000Z'),
        ...input,
      };
      links.push(link);
      return link;
    },
  };
}

describe('share link domain rules', () => {
  it('requires a fixed version id or export record id', async () => {
    await expect(
      createShareLink(
        {
          tokenHash: 'token-hash-1',
          mindMapId: 'mind-map-1',
          scopePayload: {},
        },
        createRepository(),
      ),
    ).rejects.toThrow('ShareLink requires versionId or exportRecordId.');
  });

  it('rejects realtime branch sharing in the first version', async () => {
    await expect(
      createShareLink(
        {
          tokenHash: 'token-hash-1',
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          branchId: 'branch-1',
          scopePayload: { type: 'branch' },
        },
        createRepository(),
      ),
    ).rejects.toThrow('ShareLink cannot target a live branch.');
  });

  it('creates a fixed version share link', async () => {
    const repository = createRepository();

    const link = await createShareLink(
      {
        tokenHash: 'token-hash-1',
        mindMapId: 'mind-map-1',
        versionId: 'version-1',
        scopePayload: { type: 'version' },
      },
      repository,
    );

    expect(link).toMatchObject({ id: 'share-link-1', mindMapId: 'mind-map-1', versionId: 'version-1' });
    expect(repository.links).toHaveLength(1);
  });

  it('evaluates expired, revoked, password-required, and invalid-password access', () => {
    const now = new Date('2026-06-20T12:00:00.000Z');
    const baseLink = {
      id: 'share-link-1',
      tokenHash: 'token-hash-1',
      mindMapId: 'mind-map-1',
      versionId: 'version-1',
      exportRecordId: null,
      expiresAt: null,
      passwordHash: null,
      scopePayload: {},
      accessCount: 0,
      revokedAt: null,
      deletedAt: null,
      createdAt: now,
    };

    expect(evaluateShareLinkAccess({ ...baseLink, expiresAt: new Date('2026-06-20T11:59:59.000Z') }, { now })).toEqual({
      allowed: false,
      status: 'expired',
    });
    expect(evaluateShareLinkAccess({ ...baseLink, revokedAt: now }, { now })).toEqual({ allowed: false, status: 'revoked' });
    expect(evaluateShareLinkAccess({ ...baseLink, passwordHash: 'hash-1' }, { now })).toEqual({
      allowed: false,
      status: 'password_required',
    });
    expect(
      evaluateShareLinkAccess({ ...baseLink, passwordHash: 'hash-1' }, { now, passwordHash: 'wrong-hash' }),
    ).toEqual({ allowed: false, status: 'password_invalid' });
    expect(
      evaluateShareLinkAccess({ ...baseLink, passwordHash: 'hash-1' }, { now, passwordHash: 'hash-1' }),
    ).toEqual({ allowed: true, status: 'active' });
  });
});
