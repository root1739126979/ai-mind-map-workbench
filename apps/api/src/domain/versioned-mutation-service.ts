import { AppError } from '../shared/index.js';
import { MANUAL_OPERATION_SOURCE, type ManualGraphOperation, type ManualOperationSource } from './operations.js';

export interface VersionedMutationInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly baseVersionId: string;
  readonly idempotencyKey: string;
  readonly operations: readonly ManualGraphOperation[];
  readonly createdBy?: string;
  readonly source?: ManualOperationSource;
}

export interface VersionedMutationResult {
  readonly changeLogId: string;
  readonly newVersionId: string;
  readonly idempotent: boolean;
}

export interface VersionedMutationBranch {
  readonly branchId: string;
  readonly currentVersionId: string;
}

export interface ExistingChangeLog {
  readonly changeLogId: string;
  readonly newVersionId: string;
}

export interface VersionedMutationTransaction {
  readonly getBranch: (input: { readonly branchId: string }) => Promise<VersionedMutationBranch | null>;
  readonly findChangeLogByIdempotencyKey: (input: {
    readonly mindMapId: string;
    readonly idempotencyKey: string;
  }) => Promise<ExistingChangeLog | null>;
  readonly applyOperations: (input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly baseVersionId: string;
    readonly operations: readonly ManualGraphOperation[];
    readonly createdBy?: string;
  }) => Promise<void>;
  readonly createVersion: (input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly parentVersionId: string;
    readonly sequence: number;
    readonly createdBy?: string;
  }) => Promise<{ readonly versionId: string }>;
  readonly createChangeLog: (input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly baseVersionId: string;
    readonly newVersionId: string;
    readonly idempotencyKey: string;
    readonly operations: readonly ManualGraphOperation[];
    readonly createdBy?: string;
    readonly source?: ManualOperationSource;
  }) => Promise<{ readonly changeLogId: string }>;
  readonly compareAndSetBranchVersion: (input: {
    readonly branchId: string;
    readonly expectedCurrentVersionId: string;
    readonly nextVersionId: string;
  }) => Promise<boolean>;
}

export interface VersionedMutationRepository {
  readonly transaction: <T>(work: (transaction: VersionedMutationTransaction) => Promise<T>) => Promise<T>;
}

export async function commitVersionedMutation(
  input: VersionedMutationInput,
  repository: VersionedMutationRepository,
): Promise<VersionedMutationResult> {
  assertMutationInput(input);

  return repository.transaction(async (transaction) => {
    const existingChangeLog = await transaction.findChangeLogByIdempotencyKey({
      mindMapId: input.mindMapId,
      idempotencyKey: input.idempotencyKey,
    });

    if (existingChangeLog) {
      return {
        changeLogId: existingChangeLog.changeLogId,
        newVersionId: existingChangeLog.newVersionId,
        idempotent: true,
      };
    }

    const branch = await transaction.getBranch({ branchId: input.branchId });
    if (!branch) {
      throw new AppError({
        code: 'validation_error',
        message: `Branch does not exist: ${input.branchId}.`,
      });
    }

    if (branch.currentVersionId !== input.baseVersionId) {
      throwVersionConflict();
    }

    await transaction.applyOperations({
      mindMapId: input.mindMapId,
      branchId: input.branchId,
      baseVersionId: input.baseVersionId,
      operations: input.operations,
      createdBy: input.createdBy,
    });

    const version = await transaction.createVersion({
      mindMapId: input.mindMapId,
      branchId: input.branchId,
      parentVersionId: input.baseVersionId,
      sequence: 2,
      createdBy: input.createdBy,
    });

    const changeLog = await transaction.createChangeLog({
      mindMapId: input.mindMapId,
      branchId: input.branchId,
      baseVersionId: input.baseVersionId,
      newVersionId: version.versionId,
      idempotencyKey: input.idempotencyKey,
      operations: input.operations,
      createdBy: input.createdBy,
    });

    const advanced = await transaction.compareAndSetBranchVersion({
      branchId: input.branchId,
      expectedCurrentVersionId: input.baseVersionId,
      nextVersionId: version.versionId,
    });

    if (!advanced) {
      throwVersionConflict();
    }

    return {
      changeLogId: changeLog.changeLogId,
      newVersionId: version.versionId,
      idempotent: false,
    };
  });
}

function assertMutationInput(input: VersionedMutationInput): void {
  assertNonBlank(input.mindMapId, 'mindMapId');
  assertNonBlank(input.branchId, 'branchId');
  assertNonBlank(input.baseVersionId, 'baseVersionId');
  assertNonBlank(input.idempotencyKey, 'idempotencyKey');

  if (input.operations.length === 0) {
    throw new AppError({
      code: 'validation_error',
      message: 'Versioned mutation must include at least one operation.',
    });
  }
}

function assertNonBlank(value: string, fieldName: string): void {
  if (value.trim().length === 0) {
    throw new AppError({
      code: 'validation_error',
      message: `${fieldName} must be a non-empty string.`,
    });
  }
}

function throwVersionConflict(): never {
  throw new AppError({
    code: 'conflict_error',
    message: 'Branch current version no longer matches the requested base version.',
  });
}
