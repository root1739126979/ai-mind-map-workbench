import type { MindMapCreationRepository } from './mind-map-service.js';
import { CANDIDATE_OPERATION_SOURCE, MANUAL_OPERATION_SOURCE, type ManualGraphOperation, type ManualOperationSource } from './operations.js';
import { AppError } from '../shared/index.js';
import type { GraphReadRepository } from './graph-service.js';
import type { SnapshotRepository } from './snapshot-service.js';
import type { VersionedMutationRepository, VersionedMutationTransaction } from './versioned-mutation-service.js';
import type {
  CandidateChangeRepository,
  CandidateChangeSetRecord,
  CandidateChangeSetWithOperations,
  CandidateOperationRecord,
  CreateCandidateChangeSetRecordInput,
  ApplyCandidateOperationsRecordInput,
  CandidateApplyResult,
  UpdateCandidateOperationPayloadInput,
  UpdateCandidateStateInput,
} from './candidate-repository.js';
import type { CandidateOperationPayload, CandidateOperationType } from './candidate-operation-schema.js';
import type { CandidateOperationStatus, CandidateSetStatus } from './candidate-state-machine.js';
import type { CandidatePreviewGraphRepository } from './candidate-preview-service.js';

interface PrismaModel {
  readonly create: (args: unknown) => Promise<Record<string, unknown>>;
  readonly update: (args: unknown) => Promise<Record<string, unknown>>;
  readonly updateMany: (args: unknown) => Promise<{ readonly count: number }>;
  readonly findUnique: (args: unknown) => Promise<Record<string, unknown> | null>;
  readonly findFirst: (args: unknown) => Promise<Record<string, unknown> | null>;
  readonly findMany: (args: unknown) => Promise<readonly Record<string, unknown>[]>;
}

export interface PrismaDomainClient {
  readonly mindMap: PrismaModel;
  readonly branch: PrismaModel;
  readonly version: PrismaModel;
  readonly node: PrismaModel;
  readonly treeEdge: PrismaModel;
  readonly changeLog: PrismaModel;
  readonly snapshot: PrismaModel;
  readonly candidateChangeSet: PrismaModel;
  readonly candidateOperation: PrismaModel;
  readonly $transaction: <T>(work: (client: PrismaDomainClient) => Promise<T>) => Promise<T>;
}

export class PrismaDomainRepository
  implements MindMapCreationRepository, VersionedMutationRepository, GraphReadRepository, SnapshotRepository, CandidateChangeRepository, CandidatePreviewGraphRepository
{
  constructor(private readonly client: PrismaDomainClient) {}

  async createMindMap(input: {
    readonly title: string;
    readonly defaultModeId?: string;
    readonly createdBy?: string;
  }): Promise<{ readonly mindMapId: string }> {
    const mindMap = await this.client.mindMap.create({
      data: {
        title: input.title,
        defaultModeId: input.defaultModeId,
        createdBy: input.createdBy,
      },
    });

    return { mindMapId: String(mindMap.id) };
  }

  async createBranch(input: {
    readonly mindMapId: string;
    readonly name: string;
    readonly createdBy?: string;
  }): Promise<{ readonly branchId: string }> {
    const branch = await this.client.branch.create({
      data: {
        mindMapId: input.mindMapId,
        name: input.name,
      },
    });

    return { branchId: String(branch.id) };
  }

  async createVersion(input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly sequence: number;
    readonly reason: string;
    readonly createdBy?: string;
  }): Promise<{ readonly versionId: string }> {
    const version = await this.client.version.create({
      data: {
        mindMapId: input.mindMapId,
        branchId: input.branchId,
        sequence: input.sequence,
        reason: input.reason,
        createdBy: input.createdBy,
      },
    });

    return { versionId: String(version.id) };
  }

  async setBranchCurrentVersion(input: { readonly branchId: string; readonly versionId: string }): Promise<void> {
    await this.client.branch.update({
      where: { id: input.branchId },
      data: { currentVersionId: input.versionId },
    });
  }

  async setMindMapCurrentMainBranch(input: {
    readonly mindMapId: string;
    readonly branchId: string;
  }): Promise<void> {
    await this.client.mindMap.update({
      where: { id: input.mindMapId },
      data: { currentMainBranchId: input.branchId },
    });
  }

  async transaction<T>(work: (transaction: VersionedMutationTransaction) => Promise<T>): Promise<T> {
    return this.client.$transaction((client) => work(new PrismaVersionedMutationTransaction(client)));
  }

  async getVersionGraph(input: { readonly mindMapId: string; readonly versionId: string }): Promise<{
    readonly nodes: readonly { readonly nodeId: string }[];
    readonly treeEdges: readonly {
      readonly versionId: string;
      readonly parentNodeId: string | null;
      readonly childNodeId: string;
      readonly sortOrder: number;
    }[];
  }> {
    const [nodes, treeEdges] = await Promise.all([
      this.client.node.findMany({
        where: { mindMapId: input.mindMapId, deletedAt: null },
      }),
      this.client.treeEdge.findMany({
        where: { mindMapId: input.mindMapId, versionId: input.versionId, deletedAt: null },
      }),
    ]);

    return {
      nodes: nodes.map((node) => ({ nodeId: String(node.id) })),
      treeEdges: treeEdges.map((edge) => ({
        versionId: String(edge.versionId),
        parentNodeId: edge.parentNodeId === null ? null : String(edge.parentNodeId),
        childNodeId: String(edge.childNodeId),
        sortOrder: Number(edge.sortOrder),
      })),
    };
  }

  async getCandidatePreviewGraph(input: { readonly mindMapId: string; readonly versionId: string }): Promise<{
    readonly nodes: readonly { readonly nodeId: string; readonly title: string; readonly summary: string | null; readonly body: string | null; readonly aiSummary: string | null; readonly tags: readonly string[] }[];
    readonly treeEdges: readonly { readonly versionId: string; readonly parentNodeId: string | null; readonly childNodeId: string; readonly sortOrder: number }[];
  }> {
    const [nodes, treeEdges] = await Promise.all([
      this.client.node.findMany({ where: { mindMapId: input.mindMapId, deletedAt: null } }),
      this.client.treeEdge.findMany({ where: { mindMapId: input.mindMapId, versionId: input.versionId, deletedAt: null } }),
    ]);

    return {
      nodes: nodes.map((node) => ({
        nodeId: String(node.id),
        title: String(node.title),
        summary: node.summary === null || node.summary === undefined ? null : String(node.summary),
        body: node.body === null || node.body === undefined ? null : String(node.body),
        aiSummary: node.aiSummary === null || node.aiSummary === undefined ? null : String(node.aiSummary),
        tags: Array.isArray(node.tags) ? node.tags.map(String) : [],
      })),
      treeEdges: treeEdges.map((edge) => ({
        versionId: String(edge.versionId),
        parentNodeId: edge.parentNodeId === null ? null : String(edge.parentNodeId),
        childNodeId: String(edge.childNodeId),
        sortOrder: Number(edge.sortOrder),
      })),
    };
  }

  async saveSnapshot(input: {
    readonly versionId: string;
    readonly contentHash: string;
    readonly serializedGraphState: string;
  }): Promise<{ readonly snapshotId: string }> {
    const snapshot = await this.client.snapshot.create({
      data: {
        versionId: input.versionId,
        contentHash: input.contentHash,
        graphState: JSON.parse(input.serializedGraphState),
      },
    });

    return { snapshotId: String(snapshot.id) };
  }

  async getSnapshot(input: { readonly versionId: string }): Promise<{
    readonly snapshotId: string;
    readonly versionId: string;
    readonly contentHash: string;
    readonly serializedGraphState: string;
  } | null> {
    const snapshot = await this.client.snapshot.findUnique({
      where: { versionId: input.versionId },
    });

    if (!snapshot) {
      return null;
    }

    return {
      snapshotId: String(snapshot.id),
      versionId: String(snapshot.versionId),
      contentHash: String(snapshot.contentHash),
      serializedGraphState: JSON.stringify(snapshot.graphState),
    };
  }

  async createChangeLog(input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly baseVersionId: string;
    readonly newVersionId: string;
    readonly idempotencyKey: string;
    readonly operations: readonly ManualGraphOperation[];
    readonly createdBy?: string;
    readonly source?: ManualOperationSource;
  }): Promise<{ readonly changeLogId: string }> {
    return new PrismaVersionedMutationTransaction(this.client).createChangeLog(input);
  }

  async createCandidateChangeSet(
    input: CreateCandidateChangeSetRecordInput,
  ): Promise<CandidateChangeSetWithOperations> {
    return this.client.$transaction(async (client) => {
      const set = await client.candidateChangeSet.create({
        data: {
          mindMapId: input.mindMapId,
          branchId: input.branchId,
          baseVersionId: input.baseVersionId,
          targetScope: input.targetScope,
          source: input.source,
          status: 'pending',
          createdBy: input.createdBy,
        },
      });
      const operations = [];
      for (const operation of input.operations) {
        operations.push(
          await client.candidateOperation.create({
            data: {
              candidateChangeSetId: String(set.id),
              operationType: operation.operationType,
              payload: operation.payload,
              sortOrder: operation.sortOrder,
              status: 'pending',
            },
          }),
        );
      }
      return { set: toCandidateChangeSetRecord(set), operations: operations.map(toCandidateOperationRecord) };
    });
  }

  async getCandidateChangeSet(id: string): Promise<CandidateChangeSetWithOperations | null> {
    const set = await this.client.candidateChangeSet.findUnique({ where: { id } });
    if (!set) {
      return null;
    }
    const operations = await this.client.candidateOperation.findMany({
      where: { candidateChangeSetId: id },
      orderBy: { sortOrder: 'asc' },
    });
    return { set: toCandidateChangeSetRecord(set), operations: operations.map(toCandidateOperationRecord) };
  }

  async updateCandidateState(input: UpdateCandidateStateInput): Promise<CandidateChangeSetWithOperations> {
    const set = await this.client.candidateChangeSet.update({
      where: { id: input.candidateChangeSetId },
      data: { status: input.status, supersededById: input.supersededById },
    });
    const operations = await this.client.candidateOperation.findMany({
      where: { candidateChangeSetId: input.candidateChangeSetId },
      orderBy: { sortOrder: 'asc' },
    });
    return { set: toCandidateChangeSetRecord(set), operations: operations.map(toCandidateOperationRecord) };
  }

  async applyCandidateOperations(input: ApplyCandidateOperationsRecordInput): Promise<CandidateApplyResult> {
    return this.client.$transaction(async (client) => {
      const set = await client.candidateChangeSet.findUnique({ where: { id: input.candidateChangeSetId } });
      if (!set) {
        throw new AppError({ code: 'validation_error', message: `Candidate change set does not exist: ${input.candidateChangeSetId}.` });
      }
      const allOperations = await client.candidateOperation.findMany({
        where: { candidateChangeSetId: input.candidateChangeSetId },
        orderBy: { sortOrder: 'asc' },
      });
      const selectedIds = new Set(input.operationIds);
      const selectedOperations = allOperations.filter((operation) => selectedIds.has(String(operation.id)));
      const transaction = new PrismaVersionedMutationTransaction(client);
      const existingChangeLog = await transaction.findChangeLogByIdempotencyKey({
        mindMapId: String(set.mindMapId),
        idempotencyKey: input.idempotencyKey,
      });
      if (existingChangeLog) {
        return { ...existingChangeLog, idempotent: true };
      }
      const branch = await transaction.getBranch({ branchId: String(set.branchId) });
      if (!branch || branch.currentVersionId !== String(set.baseVersionId)) {
        throw new AppError({
          code: 'conflict_error',
          message: 'Branch current version no longer matches the candidate base version.',
        });
      }
      const operations = selectedOperations.map((operation) => operation.payload as ManualGraphOperation);
      await transaction.applyOperations({
        mindMapId: String(set.mindMapId),
        branchId: String(set.branchId),
        baseVersionId: String(set.baseVersionId),
        operations,
        createdBy: input.appliedBy,
      });
      const version = await transaction.createVersion({
        mindMapId: String(set.mindMapId),
        branchId: String(set.branchId),
        parentVersionId: String(set.baseVersionId),
        sequence: 2,
        createdBy: input.appliedBy,
      });
      const changeLog = await transaction.createChangeLog({
        mindMapId: String(set.mindMapId),
        branchId: String(set.branchId),
        baseVersionId: String(set.baseVersionId),
        newVersionId: version.versionId,
        idempotencyKey: input.idempotencyKey,
        operations,
        createdBy: input.appliedBy,
        source: CANDIDATE_OPERATION_SOURCE,
      });
      const advanced = await transaction.compareAndSetBranchVersion({
        branchId: String(set.branchId),
        expectedCurrentVersionId: String(set.baseVersionId),
        nextVersionId: version.versionId,
      });
      if (!advanced) {
        throw new AppError({
          code: 'conflict_error',
          message: 'Branch current version no longer matches the candidate base version.',
        });
      }
      await client.candidateChangeSet.update({
        where: { id: input.candidateChangeSetId },
        data: { status: input.status },
      });
      for (const operationId of input.operationIds) {
        await client.candidateOperation.update({
          where: { id: operationId },
          data: { status: 'applied', appliedChangeLogId: changeLog.changeLogId },
        });
      }
      for (const operationId of input.skippedOperationIds) {
        await client.candidateOperation.update({
          where: { id: operationId },
          data: { status: 'skipped' },
        });
      }
      return { changeLogId: changeLog.changeLogId, newVersionId: version.versionId, idempotent: false };
    });
  }

  async updateCandidateOperationPayload(input: UpdateCandidateOperationPayloadInput): Promise<CandidateOperationRecord> {
    const operation = await this.client.candidateOperation.update({
      where: { id: input.candidateOperationId },
      data: { payload: input.payload, operationType: input.payload.type, editedBy: input.editedBy, editedAt: new Date() },
    });
    return toCandidateOperationRecord(operation);
  }
}

function toCandidateChangeSetRecord(record: Record<string, unknown>): CandidateChangeSetRecord {
  return {
    id: String(record.id),
    mindMapId: String(record.mindMapId),
    branchId: String(record.branchId),
    baseVersionId: String(record.baseVersionId),
    targetScope: record.targetScope as CandidateChangeSetRecord['targetScope'],
    source: record.source as CandidateChangeSetRecord['source'],
    status: record.status as CandidateSetStatus,
    supersededById: record.supersededById === null || record.supersededById === undefined ? null : String(record.supersededById),
    createdBy: record.createdBy === null || record.createdBy === undefined ? null : String(record.createdBy),
    createdAt: record.createdAt as Date,
    updatedAt: record.updatedAt as Date,
    deletedAt: (record.deletedAt as Date | null | undefined) ?? null,
  };
}

function toCandidateOperationRecord(record: Record<string, unknown>): CandidateOperationRecord {
  return {
    id: String(record.id),
    candidateChangeSetId: String(record.candidateChangeSetId),
    operationType: record.operationType as CandidateOperationType,
    payload: record.payload as CandidateOperationPayload,
    sortOrder: Number(record.sortOrder),
    status: record.status as CandidateOperationStatus,
    appliedChangeLogId:
      record.appliedChangeLogId === null || record.appliedChangeLogId === undefined ? null : String(record.appliedChangeLogId),
    errorCode: record.errorCode === null || record.errorCode === undefined ? null : String(record.errorCode),
    errorMessage: record.errorMessage === null || record.errorMessage === undefined ? null : String(record.errorMessage),
    editedBy: record.editedBy === null || record.editedBy === undefined ? null : String(record.editedBy),
    editedAt: (record.editedAt as Date | null | undefined) ?? null,
    createdAt: record.createdAt as Date,
    updatedAt: record.updatedAt as Date,
  };
}

class PrismaVersionedMutationTransaction implements VersionedMutationTransaction {
  constructor(private readonly client: PrismaDomainClient) {}

  async getBranch(input: { readonly branchId: string }): Promise<{
    readonly branchId: string;
    readonly currentVersionId: string;
  } | null> {
    const branch = await this.client.branch.findUnique({
      where: { id: input.branchId },
    });

    if (!branch) {
      return null;
    }

    return {
      branchId: String(branch.id),
      currentVersionId: String(branch.currentVersionId),
    };
  }

  async findChangeLogByIdempotencyKey(input: {
    readonly mindMapId: string;
    readonly idempotencyKey: string;
  }): Promise<{ readonly changeLogId: string; readonly newVersionId: string } | null> {
    const changeLog = await this.client.changeLog.findFirst({
      where: {
        mindMapId: input.mindMapId,
        idempotencyKey: input.idempotencyKey,
        deletedAt: null,
      },
    });

    if (!changeLog) {
      return null;
    }

    return {
      changeLogId: String(changeLog.id),
      newVersionId: String(changeLog.newVersionId),
    };
  }

  async applyOperations(input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly baseVersionId: string;
    readonly operations: readonly ManualGraphOperation[];
    readonly createdBy?: string;
  }): Promise<void> {
    for (const operation of input.operations) {
      switch (operation.type) {
        case 'create_root_node':
          await this.client.node.create({
            data: {
              id: operation.nodeId,
              mindMapId: input.mindMapId,
              title: operation.title,
              summary: operation.summary,
              body: operation.body,
              aiSummary: operation.aiSummary,
              tags: operation.tags ?? [],
            },
          });
          await this.client.treeEdge.create({
            data: {
              mindMapId: input.mindMapId,
              versionId: input.baseVersionId,
              parentNodeId: null,
              childNodeId: operation.nodeId,
              sortOrder: 0,
            },
          });
          break;
        case 'create_node':
          await this.client.node.create({
            data: {
              id: operation.nodeId,
              mindMapId: input.mindMapId,
              title: operation.title,
              summary: operation.summary,
              body: operation.body,
              aiSummary: operation.aiSummary,
              tags: operation.tags ?? [],
            },
          });
          await this.client.treeEdge.create({
            data: {
              mindMapId: input.mindMapId,
              versionId: input.baseVersionId,
              parentNodeId: operation.parentNodeId,
              childNodeId: operation.nodeId,
              sortOrder: operation.sortOrder,
            },
          });
          break;
        case 'edit_node':
          await this.client.node.update({
            where: { mindMapId_id: { mindMapId: input.mindMapId, id: operation.nodeId } },
            data: operation.patch,
          });
          break;
        case 'move_node':
          await this.copyTreeEdgesWithMove({
            mindMapId: input.mindMapId,
            baseVersionId: input.baseVersionId,
            operation,
          });
          break;
      }
    }
  }

  async createVersion(input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly parentVersionId: string;
    readonly sequence: number;
    readonly createdBy?: string;
  }): Promise<{ readonly versionId: string }> {
    const version = await this.client.version.create({
      data: {
        mindMapId: input.mindMapId,
        branchId: input.branchId,
        sequence: input.sequence,
        reason: 'manual_change',
        createdBy: input.createdBy,
      },
    });

    return { versionId: String(version.id) };
  }

  async createChangeLog(input: {
    readonly mindMapId: string;
    readonly branchId: string;
    readonly baseVersionId: string;
    readonly newVersionId: string;
    readonly idempotencyKey: string;
    readonly operations: readonly ManualGraphOperation[];
    readonly createdBy?: string;
    readonly source?: ManualOperationSource;
  }): Promise<{ readonly changeLogId: string }> {
    const changeLog = await this.client.changeLog.create({
      data: {
        mindMapId: input.mindMapId,
        branchId: input.branchId,
        baseVersionId: input.baseVersionId,
        newVersionId: input.newVersionId,
        idempotencyKey: input.idempotencyKey,
        source: input.source ?? MANUAL_OPERATION_SOURCE,
        operations: input.operations,
      },
    });

    return { changeLogId: String(changeLog.id) };
  }

  async compareAndSetBranchVersion(input: {
    readonly branchId: string;
    readonly expectedCurrentVersionId: string;
    readonly nextVersionId: string;
  }): Promise<boolean> {
    const result = await this.client.branch.updateMany({
      where: {
        id: input.branchId,
        currentVersionId: input.expectedCurrentVersionId,
        deletedAt: null,
      },
      data: { currentVersionId: input.nextVersionId },
    });

    return result.count === 1;
  }

  private async copyTreeEdgesWithMove(input: {
    readonly mindMapId: string;
    readonly baseVersionId: string;
    readonly operation: Extract<ManualGraphOperation, { readonly type: 'move_node' }>;
  }): Promise<void> {
    const existingEdges = await this.client.treeEdge.findMany({
      where: {
        mindMapId: input.mindMapId,
        versionId: input.baseVersionId,
        deletedAt: null,
      },
    });

    for (const edge of existingEdges) {
      if (String(edge.childNodeId) === input.operation.nodeId) {
        continue;
      }

      await this.client.treeEdge.create({
        data: {
          mindMapId: input.mindMapId,
          versionId: input.baseVersionId,
          parentNodeId: edge.parentNodeId === null ? null : String(edge.parentNodeId),
          childNodeId: String(edge.childNodeId),
          sortOrder: Number(edge.sortOrder),
        },
      });
    }

    await this.client.treeEdge.create({
      data: {
        mindMapId: input.mindMapId,
        versionId: input.baseVersionId,
        parentNodeId: input.operation.newParentNodeId,
        childNodeId: input.operation.nodeId,
        sortOrder: input.operation.sortOrder,
      },
    });
  }
}
