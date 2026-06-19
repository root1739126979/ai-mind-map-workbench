import { AppError } from '../../shared/index.js';

export interface CreateShareLinkInput {
  readonly tokenHash: string;
  readonly mindMapId: string;
  readonly versionId?: string | null;
  readonly exportRecordId?: string | null;
  readonly expiresAt?: Date | null;
  readonly passwordHash?: string | null;
  readonly scopePayload: Record<string, unknown>;
  readonly branchId?: string | null;
}

export interface ShareLink extends Omit<CreateShareLinkInput, 'branchId'> {
  readonly id: string;
  readonly versionId: string | null;
  readonly exportRecordId: string | null;
  readonly expiresAt: Date | null;
  readonly passwordHash: string | null;
  readonly accessCount: number;
  readonly revokedAt: Date | null;
  readonly deletedAt: Date | null;
  readonly createdAt: Date;
}

export interface ShareLinkRepository {
  readonly createShareLink: (input: Omit<CreateShareLinkInput, 'branchId'>) => Promise<ShareLink>;
}

export type ShareLinkAccessStatus = 'active' | 'expired' | 'revoked' | 'password_required' | 'password_invalid';
export type ShareLinkAccessDecision =
  | { readonly allowed: true; readonly status: 'active' }
  | { readonly allowed: false; readonly status: Exclude<ShareLinkAccessStatus, 'active'> };

export async function createShareLink(input: CreateShareLinkInput, repository: ShareLinkRepository): Promise<ShareLink> {
  assertNonBlank(input.tokenHash, 'ShareLink tokenHash is required.');
  assertNonBlank(input.mindMapId, 'ShareLink mindMapId is required.');

  if (hasContent(input.branchId) || input.scopePayload.type === 'branch') {
    throwValidationError('ShareLink cannot target a live branch.');
  }

  if (!hasContent(input.versionId) && !hasContent(input.exportRecordId)) {
    throwValidationError('ShareLink requires versionId or exportRecordId.');
  }

  return repository.createShareLink({
    tokenHash: input.tokenHash,
    mindMapId: input.mindMapId,
    versionId: input.versionId ?? null,
    exportRecordId: input.exportRecordId ?? null,
    expiresAt: input.expiresAt ?? null,
    passwordHash: input.passwordHash ?? null,
    scopePayload: input.scopePayload,
  });
}

export function evaluateShareLinkAccess(
  shareLink: ShareLink,
  input: { readonly now: Date; readonly passwordHash?: string | null },
): ShareLinkAccessDecision {
  if (shareLink.revokedAt !== null) {
    return { allowed: false, status: 'revoked' };
  }

  if (shareLink.expiresAt !== null && shareLink.expiresAt.getTime() <= input.now.getTime()) {
    return { allowed: false, status: 'expired' };
  }

  if (shareLink.passwordHash !== null && !hasContent(input.passwordHash)) {
    return { allowed: false, status: 'password_required' };
  }

  if (shareLink.passwordHash !== null && input.passwordHash !== shareLink.passwordHash) {
    return { allowed: false, status: 'password_invalid' };
  }

  return { allowed: true, status: 'active' };
}

function assertNonBlank(value: string, message: string): void {
  if (!hasContent(value)) {
    throwValidationError(message);
  }
}

function hasContent(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function throwValidationError(message: string): never {
  throw new AppError({ code: 'validation_error', message });
}
