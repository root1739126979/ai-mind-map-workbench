import { AppError } from '../../shared/index.js';
import type { ExportRecord } from '../exports/index.js';
import type { PermissionGate } from '../permissions/index.js';
import { readVersionState, type VersionState, type VersionStateRepository } from '../versions/index.js';
import { evaluateShareLinkAccess, type ShareLink } from './share-link.js';

export interface AccessShareLinkInput {
  readonly tokenHash: string;
  readonly now: Date;
  readonly passwordHash?: string | null;
}

export interface ShareLinkAccessRepository {
  readonly findShareLinkByTokenHash: (tokenHash: string) => Promise<ShareLink | null>;
  readonly getExportRecord: (exportRecordId: string) => Promise<ExportRecord | null>;
}

export interface AccessShareLinkDependencies {
  readonly permissionGate: PermissionGate;
  readonly shareRepository: ShareLinkAccessRepository;
  readonly versionStateRepository: VersionStateRepository;
}

export type AccessShareLinkResult =
  | {
      readonly kind: 'version_state';
      readonly shareLinkId: string;
      readonly subject: { readonly type: 'share_guest'; readonly shareLinkId: string };
      readonly versionState: VersionState;
    }
  | {
      readonly kind: 'export_record';
      readonly shareLinkId: string;
      readonly subject: { readonly type: 'share_guest'; readonly shareLinkId: string };
      readonly exportRecord: ExportRecord;
    };

export async function accessShareLink(
  input: AccessShareLinkInput,
  dependencies: AccessShareLinkDependencies,
): Promise<AccessShareLinkResult> {
  const shareLink = await dependencies.shareRepository.findShareLinkByTokenHash(input.tokenHash);
  if (!shareLink) {
    throw new AppError({ code: 'permission_error', message: 'ShareLink not found.' });
  }

  const accessDecision = evaluateShareLinkAccess(shareLink, { now: input.now, passwordHash: input.passwordHash });
  if (!accessDecision.allowed) {
    throw new AppError({ code: 'permission_error', message: `ShareLink access denied: ${accessDecision.status}` });
  }

  const subject = { type: 'share_guest' as const, shareLinkId: shareLink.id };
  dependencies.permissionGate.assert(subject, 'share.access', { type: 'share_link', id: shareLink.id });

  if (shareLink.exportRecordId) {
    const exportRecord = await dependencies.shareRepository.getExportRecord(shareLink.exportRecordId);
    if (!exportRecord) {
      throw new AppError({ code: 'internal_error', message: 'ShareLink export record is missing.' });
    }
    return { kind: 'export_record', shareLinkId: shareLink.id, subject, exportRecord };
  }

  if (!shareLink.versionId) {
    throw new AppError({ code: 'internal_error', message: 'ShareLink fixed version is missing.' });
  }

  const versionState = await readVersionState({ versionId: shareLink.versionId }, dependencies.versionStateRepository);
  return { kind: 'version_state', shareLinkId: shareLink.id, subject, versionState };
}
