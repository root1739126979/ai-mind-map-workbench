import { describe, expect, it, vi } from 'vitest';

import { runManagedCliTask } from '../../../src/modules/ai-runtime/managed-cli-task-runner.js';
import type { ManagedCliRuntimeRequest } from '../../../src/modules/ai-runtime/managed-cli-runtime.js';

describe('managed CLI task runner', () => {
  const request: ManagedCliRuntimeRequest = {
    agent: { id: 'agent-1', name: 'Implementer', provider: 'codex' },
    mode: { id: 'software-project', name: 'Software Project' },
    contextPackage: { items: [] },
    workingDirectory: '/workspace/task-1',
    allowedTools: ['read_file'],
    timeoutMs: 30_000,
    outputContract: { kind: 'report' },
  };

  it('creates a controlled task workspace, invokes runtime, ingests output, and marks task succeeded', async () => {
    const dependencies = {
      createTask: vi.fn().mockResolvedValue({ id: 'task-1', status: 'pending' }),
      transitionTask: vi.fn().mockResolvedValue(undefined),
      createWorkspace: vi.fn().mockResolvedValue({ id: 'workspace-1', rootPath: '/workspace/task-1' }),
      runtime: {
        invoke: vi.fn().mockResolvedValue({ stdout: '{"type":"report","title":"Done","body":"ok"}', stderr: '', exitCode: 0, logReference: 'logs/task-1.log' }),
      },
      ingestOutput: vi.fn().mockReturnValue({ parseStatus: 'parsed', rawOutputLogRef: 'logs/task-1.log', reportMessageDraft: { title: 'Done', body: 'ok' }, schemaErrors: [] }),
      appendTraceEvent: vi.fn(),
      cleanupWorkspace: vi.fn().mockResolvedValue(undefined),
    };

    const result = await runManagedCliTask({ request, taskType: 'managed_cli.software_project' }, dependencies);

    expect(dependencies.createTask).toHaveBeenCalledWith({ type: 'managed_cli.software_project', status: 'pending', timeoutAt: expect.any(Date) });
    expect(dependencies.transitionTask).toHaveBeenNthCalledWith(1, 'task-1', 'running');
    expect(dependencies.runtime.invoke).toHaveBeenCalledWith({ ...request, workingDirectory: '/workspace/task-1' });
    expect(dependencies.ingestOutput).toHaveBeenCalledWith({ agentRunId: undefined, stdout: '{"type":"report","title":"Done","body":"ok"}', stderr: '', logReference: 'logs/task-1.log' });
    expect(dependencies.transitionTask).toHaveBeenLastCalledWith('task-1', 'succeeded', { logUri: 'logs/task-1.log' });
    expect(result.status).toBe('succeeded');
  });

  it('marks the task failed and preserves workspace when runtime fails', async () => {
    const dependencies = {
      createTask: vi.fn().mockResolvedValue({ id: 'task-1', status: 'pending' }),
      transitionTask: vi.fn().mockResolvedValue(undefined),
      createWorkspace: vi.fn().mockResolvedValue({ id: 'workspace-1', rootPath: '/workspace/task-1' }),
      runtime: { invoke: vi.fn().mockRejectedValue(new Error('boom')) },
      ingestOutput: vi.fn(),
      appendTraceEvent: vi.fn(),
      cleanupWorkspace: vi.fn().mockResolvedValue(undefined),
    };

    await expect(runManagedCliTask({ request, taskType: 'managed_cli.software_project' }, dependencies)).rejects.toThrow('boom');

    expect(dependencies.transitionTask).toHaveBeenLastCalledWith('task-1', 'failed', { errorSummary: 'boom' });
    expect(dependencies.cleanupWorkspace).not.toHaveBeenCalled();
  });
});
