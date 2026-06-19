import { AppError } from '../../shared/index.js';

export type PermissionAction =
  | 'agent.invoke'
  | 'tool.invoke'
  | 'managed_cli.execute'
  | 'managed_cli.tool.high_risk'
  | 'candidate.apply'
  | 'graph.edit'
  | 'export.markdown'
  | 'share.access'
  | 'source_ref.view'
  | 'document.view_original'
  | 'task_log.view';

export type PermissionSubject =
  | { readonly type: 'user'; readonly userId: string }
  | { readonly type: 'share_guest'; readonly shareLinkId: string }
  | { readonly type: 'system_task'; readonly taskId: string }
  | { readonly type: 'agent'; readonly agentId: string; readonly userId?: string };

export type PermissionResource = {
  readonly type: 'mind_map' | 'node' | 'version' | 'export_record' | 'share_link' | 'source_ref' | 'document';
  readonly id: string;
};

export interface PermissionGrant {
  readonly subject: PermissionSubject;
  readonly action: PermissionAction;
  readonly resource: PermissionResource;
}

export type PermissionDecision = { readonly allowed: true } | { readonly allowed: false; readonly reason: PermissionDenyReason };

export type PermissionDenyReason = 'missing_grant' | 'share_guest_readonly';

export class PermissionGate {
  private readonly grants: readonly PermissionGrant[];

  constructor(grants: readonly PermissionGrant[] = []) {
    this.grants = grants;
  }

  can(subject: PermissionSubject, action: PermissionAction, resource: PermissionResource): PermissionDecision {
    if (subject.type === 'share_guest') {
      return action === 'share.access' && resource.type === 'share_link' && resource.id === subject.shareLinkId
        ? { allowed: true }
        : { allowed: false, reason: 'share_guest_readonly' };
    }

    return this.grants.some((grant) => matchesGrant(grant, subject, action, resource))
      ? { allowed: true }
      : { allowed: false, reason: 'missing_grant' };
  }

  assert(subject: PermissionSubject, action: PermissionAction, resource: PermissionResource): void {
    const decision = this.can(subject, action, resource);
    if ('reason' in decision) {
      throw new AppError({ code: 'permission_error', message: `Permission denied: ${decision.reason}` });
    }
  }
}

function matchesGrant(
  grant: PermissionGrant,
  subject: PermissionSubject,
  action: PermissionAction,
  resource: PermissionResource,
): boolean {
  return grant.action === action && matchesSubject(grant.subject, subject) && matchesResource(grant.resource, resource);
}

function matchesSubject(grantSubject: PermissionSubject, requestedSubject: PermissionSubject): boolean {
  if (grantSubject.type !== requestedSubject.type) {
    return false;
  }

  switch (grantSubject.type) {
    case 'user':
      return grantSubject.userId === (requestedSubject as { readonly type: 'user'; readonly userId: string }).userId;
    case 'share_guest':
      return grantSubject.shareLinkId === (requestedSubject as { readonly type: 'share_guest'; readonly shareLinkId: string }).shareLinkId;
    case 'system_task':
      return grantSubject.taskId === (requestedSubject as { readonly type: 'system_task'; readonly taskId: string }).taskId;
    case 'agent': {
      const agentSubject = requestedSubject as { readonly type: 'agent'; readonly agentId: string; readonly userId?: string };
      return grantSubject.agentId === agentSubject.agentId && grantSubject.userId === agentSubject.userId;
    }
  }
}

function matchesResource(grantResource: PermissionResource, requestedResource: PermissionResource): boolean {
  return grantResource.type === requestedResource.type && grantResource.id === requestedResource.id;
}
