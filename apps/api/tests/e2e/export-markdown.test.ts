import { describe, expect, it } from 'vitest';

import { PermissionGate } from '../../src/modules/permissions/index.js';
import { createExportTask, type ExportTaskRepository, type ExportTaskStatus } from '../../src/modules/exports/index.js';
import type { ExportRecordRepository } from '../../src/modules/exports/index.js';
import type { VersionStateRepository } from '../../src/modules/versions/index.js';

function createTaskRepository(): ExportTaskRepository & {
  readonly tasks: { id: string; status: ExportTaskStatus; errorMessage?: string; exportRecordId?: string }[];
} {
  const tasks: { id: string; status: ExportTaskStatus; errorMessage?: string; exportRecordId?: string }[] = [];
  return {
    tasks,
    async createTask(input) {
      const task = { id: `task-${tasks.length + 1}`, status: input.status };
      tasks.push(task);
      return task;
    },
    async updateTask(input) {
      const task = tasks.find((candidate) => candidate.id === input.taskId);
      if (!task) {
        throw new Error('missing task');
      }
      Object.assign(task, input.patch);
      return task;
    },
  };
}

function createVersionRepository(options: { failRead?: boolean } = {}): VersionStateRepository & {
  readonly branchUpdates: string[];
  readonly changeLogs: string[];
} {
  const branchUpdates: string[] = [];
  const changeLogs: string[] = [];
  return {
    branchUpdates,
    changeLogs,
    async getVersionSnapshot() {
      if (options.failRead) {
        throw new Error('snapshot unavailable');
      }
      return {
        mindMapId: 'mind-map-1',
        versionId: 'version-1',
        snapshotHash: 'snapshot-hash-1',
        graphState: {
          nodes: [{ id: 'root', title: 'Root', summary: 'Stable export source' }],
          treeEdges: [],
          contextEdges: [],
          sourceRefs: [],
        },
      };
    },
    async rebuildVersionState() {
      throw new Error('unexpected fallback');
    },
  };
}

function createRecordRepository(): ExportRecordRepository & { readonly records: unknown[] } {
  const records: unknown[] = [];
  return {
    records,
    async createExportRecord(input) {
      const record = {
        id: `export-record-${records.length + 1}`,
        createdAt: new Date('2026-06-20T00:00:00.000Z'),
        deletedAt: null,
        ...input,
      };
      records.push(record);
      return record;
    },
  };
}

describe('export markdown task', () => {
  it('does not create an export task without export permission', async () => {
    const taskRepository = createTaskRepository();

    await expect(
      createExportTask(
        {
          subject: { type: 'user', userId: 'user-1' },
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          scope: { type: 'version', versionId: 'version-1' },
          template: 'general_ai',
          createdByUserId: 'user-1',
        },
        {
          permissionGate: new PermissionGate(),
          taskRepository,
          versionStateRepository: createVersionRepository(),
          exportRecordRepository: createRecordRepository(),
        },
      ),
    ).rejects.toThrow('Permission denied: missing_grant');

    expect(taskRepository.tasks).toEqual([]);
  });

  it('creates a task, reads fixed version state, renders markdown, and stores an export record', async () => {
    const taskRepository = createTaskRepository();
    const recordRepository = createRecordRepository();

    const result = await createExportTask(
      {
        subject: { type: 'user', userId: 'user-1' },
        mindMapId: 'mind-map-1',
        versionId: 'version-1',
        scope: { type: 'version', versionId: 'version-1' },
        template: 'general_ai',
        createdByUserId: 'user-1',
      },
      {
        permissionGate: new PermissionGate([
          {
            subject: { type: 'user', userId: 'user-1' },
            action: 'export.markdown',
            resource: { type: 'mind_map', id: 'mind-map-1' },
          },
        ]),
        taskRepository,
        versionStateRepository: createVersionRepository(),
        exportRecordRepository: recordRepository,
      },
    );

    expect(result.task.status).toEqual('succeeded');
    expect(result.exportRecord.id).toEqual('export-record-1');
    expect(recordRepository.records).toHaveLength(1);
    expect(recordRepository.records[0]).toMatchObject({
      mindMapId: 'mind-map-1',
      versionId: 'version-1',
      template: 'general_ai',
      inlineContent: expect.stringContaining('# Root'),
      contentHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(taskRepository.tasks).toEqual([{ id: 'task-1', status: 'succeeded', exportRecordId: 'export-record-1' }]);
  });

  it('marks the task failed and does not advance official graph state when export fails', async () => {
    const taskRepository = createTaskRepository();
    const versionRepository = createVersionRepository({ failRead: true });

    await expect(
      createExportTask(
        {
          subject: { type: 'user', userId: 'user-1' },
          mindMapId: 'mind-map-1',
          versionId: 'version-1',
          scope: { type: 'version', versionId: 'version-1' },
          template: 'general_ai',
          createdByUserId: 'user-1',
        },
        {
          permissionGate: new PermissionGate([
            {
              subject: { type: 'user', userId: 'user-1' },
              action: 'export.markdown',
              resource: { type: 'mind_map', id: 'mind-map-1' },
            },
          ]),
          taskRepository,
          versionStateRepository: versionRepository,
          exportRecordRepository: createRecordRepository(),
        },
      ),
    ).rejects.toThrow('snapshot unavailable');

    expect(taskRepository.tasks).toEqual([{ id: 'task-1', status: 'failed', errorMessage: 'snapshot unavailable' }]);
    expect(versionRepository.branchUpdates).toEqual([]);
    expect(versionRepository.changeLogs).toEqual([]);
  });
});
