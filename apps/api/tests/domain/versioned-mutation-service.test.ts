import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/shared/index.js';
import { commitVersionedMutation, type VersionedMutationRepository } from '../../src/domain/index.js';

function createRepository(overrides: Partial<VersionedMutationRepository> = {}) {
  const calls: string[] = [];
  const transactionCalls: string[] = [];
  const repository: VersionedMutationRepository = {
    async transaction(work) {
      calls.push('transaction:start');
      const result = await work({
        async getBranch(input) {
          transactionCalls.push(`getBranch:${input.branchId}`);
          return { branchId: input.branchId, currentVersionId: 'version-1' };
        },
        async findChangeLogByIdempotencyKey(input) {
          transactionCalls.push(`findChangeLog:${input.mindMapId}:${input.idempotencyKey}`);
          return null;
        },
        async applyOperations(input) {
          transactionCalls.push(`applyOperations:${input.operations.length}`);
        },
        async createVersion(input) {
          transactionCalls.push(
            `createVersion:${input.mindMapId}:${input.branchId}:${input.parentVersionId}:${input.sequence}:${input.createdBy ?? ''}`,
          );
          return { versionId: 'version-2' };
        },
        async createChangeLog(input) {
          transactionCalls.push(
            `createChangeLog:${input.mindMapId}:${input.branchId}:${input.baseVersionId}:${input.newVersionId}:${input.idempotencyKey}:${input.operations.length}`,
          );
          return { changeLogId: 'change-log-1' };
        },
        async compareAndSetBranchVersion(input) {
          transactionCalls.push(
            `compareAndSet:${input.branchId}:${input.expectedCurrentVersionId}:${input.nextVersionId}`,
          );
          return true;
        },
        ...overrides,
      });
      calls.push('transaction:commit');
      return result;
    },
  };

  return { calls, transactionCalls, repository };
}

const mutationInput = {
  mindMapId: 'mind-map-1',
  branchId: 'branch-1',
  baseVersionId: 'version-1',
  idempotencyKey: 'idem-1',
  operations: [{ type: 'edit_node', nodeId: 'node-1', patch: { title: 'Updated' } }] as const,
  createdBy: 'user-1',
};

describe('commitVersionedMutation', () => {
  it('applies operations, creates a version and changelog, then advances the branch', async () => {
    const { calls, transactionCalls, repository } = createRepository();

    const result = await commitVersionedMutation(mutationInput, repository);

    expect(result).toEqual({
      changeLogId: 'change-log-1',
      newVersionId: 'version-2',
      idempotent: false,
    });
    expect(calls).toEqual(['transaction:start', 'transaction:commit']);
    expect(transactionCalls).toEqual([
      'findChangeLog:mind-map-1:idem-1',
      'getBranch:branch-1',
      'applyOperations:1',
      'createVersion:mind-map-1:branch-1:version-1:2:user-1',
      'createChangeLog:mind-map-1:branch-1:version-1:version-2:idem-1:1',
      'compareAndSet:branch-1:version-1:version-2',
    ]);
  });

  it('returns an existing changelog for a repeated idempotency key', async () => {
    const { transactionCalls, repository } = createRepository({
      async findChangeLogByIdempotencyKey(input) {
        transactionCalls.push(`findChangeLog:${input.mindMapId}:${input.idempotencyKey}`);
        return { changeLogId: 'change-log-existing', newVersionId: 'version-existing' };
      },
    });

    const result = await commitVersionedMutation(mutationInput, repository);

    expect(result).toEqual({
      changeLogId: 'change-log-existing',
      newVersionId: 'version-existing',
      idempotent: true,
    });
    expect(transactionCalls).toEqual(['findChangeLog:mind-map-1:idem-1']);
  });

  it('rejects when the branch current version differs from the base version', async () => {
    const { repository } = createRepository({
      async getBranch(input) {
        return { branchId: input.branchId, currentVersionId: 'version-newer' };
      },
    });

    await expect(commitVersionedMutation(mutationInput, repository)).rejects.toMatchObject({
      code: 'conflict_error',
    } satisfies Partial<AppError>);
  });

  it('rejects when compare-and-set branch advancement fails', async () => {
    const { repository } = createRepository({
      async compareAndSetBranchVersion() {
        return false;
      },
    });

    await expect(commitVersionedMutation(mutationInput, repository)).rejects.toMatchObject({
      code: 'conflict_error',
    } satisfies Partial<AppError>);
  });
});
