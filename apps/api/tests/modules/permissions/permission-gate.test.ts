import { describe, expect, it } from 'vitest';

import { PermissionGate } from '../../../src/modules/permissions/index.js';

describe('permission gate', () => {
  const mindMapResource = { type: 'mind_map' as const, id: 'mind-map-1' };

  it('allows a user when an explicit grant matches the requested action and resource', () => {
    const gate = new PermissionGate([
      {
        subject: { type: 'user', userId: 'user-1' },
        action: 'export.markdown',
        resource: mindMapResource,
      },
    ]);

    const decision = gate.can({ type: 'user', userId: 'user-1' }, 'export.markdown', mindMapResource);

    expect(decision).toEqual({ allowed: true });
  });

  it('denies high-risk actions when a user has no matching grant', () => {
    const gate = new PermissionGate([
      {
        subject: { type: 'user', userId: 'user-1' },
        action: 'export.markdown',
        resource: mindMapResource,
      },
    ]);

    expect(gate.can({ type: 'user', userId: 'user-1' }, 'candidate.apply', mindMapResource)).toEqual({
      allowed: false,
      reason: 'missing_grant',
    });
    expect(gate.can({ type: 'user', userId: 'user-1' }, 'managed_cli.execute', mindMapResource)).toEqual({
      allowed: false,
      reason: 'missing_grant',
    });
  });

  it('keeps share guests readonly to share access only', () => {
    const gate = new PermissionGate();
    const subject = { type: 'share_guest' as const, shareLinkId: 'share-link-1' };
    const shareResource = { type: 'share_link' as const, id: 'share-link-1' };

    expect(gate.can(subject, 'share.access', shareResource)).toEqual({ allowed: true });
    expect(gate.can(subject, 'agent.invoke', mindMapResource)).toEqual({ allowed: false, reason: 'share_guest_readonly' });
    expect(gate.can(subject, 'export.markdown', mindMapResource)).toEqual({ allowed: false, reason: 'share_guest_readonly' });
    expect(gate.can(subject, 'document.view_original', { type: 'document', id: 'document-1' })).toEqual({
      allowed: false,
      reason: 'share_guest_readonly',
    });
  });

  it('allows a system task to export markdown for a granted mind map', () => {
    const gate = new PermissionGate([
      {
        subject: { type: 'system_task', taskId: 'export-task-1' },
        action: 'export.markdown',
        resource: mindMapResource,
      },
    ]);

    expect(gate.can({ type: 'system_task', taskId: 'export-task-1' }, 'export.markdown', mindMapResource)).toEqual({
      allowed: true,
    });
  });

  it('denies managed CLI execution for an agent without an explicit grant', () => {
    const gate = new PermissionGate([
      {
        subject: { type: 'agent', agentId: 'agent-1', userId: 'user-1' },
        action: 'agent.invoke',
        resource: mindMapResource,
      },
    ]);

    expect(
      gate.can({ type: 'agent', agentId: 'agent-1', userId: 'user-1' }, 'managed_cli.execute', mindMapResource),
    ).toEqual({ allowed: false, reason: 'missing_grant' });
  });

  it('allows a share guest to access only its own share link', () => {
    const gate = new PermissionGate();
    const subject = { type: 'share_guest' as const, shareLinkId: 'share-link-1' };

    expect(gate.can(subject, 'share.access', { type: 'share_link', id: 'share-link-1' })).toEqual({ allowed: true });
    expect(gate.can(subject, 'share.access', { type: 'share_link', id: 'share-link-2' })).toEqual({
      allowed: false,
      reason: 'share_guest_readonly',
    });
  });

  it('throws when assert is called for a denied action', () => {
    const gate = new PermissionGate();

    expect(() => gate.assert({ type: 'agent', agentId: 'agent-1' }, 'graph.edit', mindMapResource)).toThrow(
      'Permission denied: missing_grant',
    );
  });
});
