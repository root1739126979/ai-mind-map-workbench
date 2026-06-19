import { createHash } from 'node:crypto';

import { createExportRecord, type ExportRecord, type ExportRecordRepository, type ExportTemplate } from './export-record.js';
import { createMarkdownExport, type ExportScope } from './markdown-exporter.js';
import type { PermissionGate, PermissionSubject } from '../permissions/index.js';
import { readVersionState, type VersionStateRepository } from '../versions/index.js';

export type ExportTaskStatus = 'pending' | 'running' | 'succeeded' | 'failed';

export interface ExportTask {
  readonly id: string;
  readonly status: ExportTaskStatus;
  readonly errorMessage?: string;
  readonly exportRecordId?: string;
}

export interface ExportTaskRepository {
  readonly createTask: (input: { readonly status: ExportTaskStatus }) => Promise<ExportTask>;
  readonly updateTask: (input: {
    readonly taskId: string;
    readonly patch: { readonly status: ExportTaskStatus; readonly errorMessage?: string; readonly exportRecordId?: string };
  }) => Promise<ExportTask>;
}

export interface CreateExportTaskInput {
  readonly subject: PermissionSubject;
  readonly mindMapId: string;
  readonly versionId: string;
  readonly scope: ExportScope;
  readonly template: ExportTemplate;
  readonly createdByUserId?: string | null;
}

export interface CreateExportTaskDependencies {
  readonly permissionGate: PermissionGate;
  readonly taskRepository: ExportTaskRepository;
  readonly versionStateRepository: VersionStateRepository;
  readonly exportRecordRepository: ExportRecordRepository;
}

export interface CreateExportTaskResult {
  readonly task: ExportTask;
  readonly exportRecord: ExportRecord;
}

export async function createExportTask(
  input: CreateExportTaskInput,
  dependencies: CreateExportTaskDependencies,
): Promise<CreateExportTaskResult> {
  dependencies.permissionGate.assert(input.subject, 'export.markdown', { type: 'mind_map', id: input.mindMapId });

  const task = await dependencies.taskRepository.createTask({ status: 'pending' });
  await dependencies.taskRepository.updateTask({ taskId: task.id, patch: { status: 'running' } });

  try {
    const versionState = await readVersionState({ versionId: input.versionId }, dependencies.versionStateRepository);
    const markdown = createMarkdownExport(versionState, { scope: input.scope, template: input.template });
    const exportRecord = await createExportRecord(
      {
        mindMapId: input.mindMapId,
        versionId: input.versionId,
        scopeType: input.scope.type,
        scopePayload: scopePayload(input.scope),
        template: input.template,
        contentHash: createHash('sha256').update(markdown).digest('hex'),
        inlineContent: markdown,
        createdByUserId: input.createdByUserId ?? null,
      },
      dependencies.exportRecordRepository,
    );
    const succeededTask = await dependencies.taskRepository.updateTask({
      taskId: task.id,
      patch: { status: 'succeeded', exportRecordId: exportRecord.id },
    });

    return { task: succeededTask, exportRecord };
  } catch (error) {
    await dependencies.taskRepository.updateTask({
      taskId: task.id,
      patch: { status: 'failed', errorMessage: error instanceof Error ? error.message : 'Unknown export error' },
    });
    throw error;
  }
}

function scopePayload(scope: ExportScope): Record<string, unknown> {
  switch (scope.type) {
    case 'mind_map':
      return {};
    case 'version':
      return { versionId: scope.versionId };
    case 'node_subtree':
      return { rootNodeId: scope.rootNodeId };
  }
}
