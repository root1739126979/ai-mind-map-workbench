import { AppError } from '../../shared/index.js';

export type ExportScopeType = 'mind_map' | 'version' | 'node_subtree';
export type ExportTemplate = 'general_ai' | 'coding_agent';

export interface CreateExportRecordInput {
  readonly mindMapId: string;
  readonly versionId: string;
  readonly scopeType: ExportScopeType;
  readonly scopePayload: Record<string, unknown>;
  readonly template: ExportTemplate;
  readonly contentHash: string;
  readonly storageUri?: string;
  readonly inlineContent?: string;
  readonly createdByUserId?: string | null;
}

export interface ExportRecord extends CreateExportRecordInput {
  readonly id: string;
  readonly createdAt: Date;
  readonly deletedAt: Date | null;
}

export interface ExportRecordRepository {
  readonly createExportRecord: (input: CreateExportRecordInput) => Promise<ExportRecord>;
}

export async function createExportRecord(
  input: CreateExportRecordInput,
  repository: ExportRecordRepository,
): Promise<ExportRecord> {
  assertNonBlank(input.mindMapId, 'ExportRecord mindMapId is required.');
  assertNonBlank(input.versionId, 'ExportRecord versionId is required.');
  assertNonBlank(input.contentHash, 'ExportRecord contentHash is required.');

  if (!hasContent(input.storageUri) && !hasContent(input.inlineContent)) {
    throwValidationError('ExportRecord requires storageUri or inlineContent.');
  }

  return repository.createExportRecord({
    ...input,
    storageUri: hasContent(input.storageUri) ? input.storageUri : undefined,
    inlineContent: hasContent(input.inlineContent) ? input.inlineContent : undefined,
    createdByUserId: input.createdByUserId ?? null,
  });
}

function assertNonBlank(value: string, message: string): void {
  if (!hasContent(value)) {
    throwValidationError(message);
  }
}

function hasContent(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function throwValidationError(message: string): never {
  throw new AppError({ code: 'validation_error', message });
}
