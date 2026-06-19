import type { CliOutputIngestionPlan } from '../agent-runs/cli-output-ingestion.js';
import type { TaskStatus } from '../tasks/index.js';
import type { ManagedCliRuntime, ManagedCliRuntimeRequest } from './managed-cli-runtime.js';

export interface ManagedCliTaskRunnerInput {
  readonly request: ManagedCliRuntimeRequest;
  readonly taskType: string;
  readonly agentRunId?: string;
  readonly retainWorkspaceOnSuccess?: boolean;
}

export interface ManagedCliTaskRecord {
  readonly id: string;
  readonly status: TaskStatus;
}

export interface ManagedCliTaskWorkspace {
  readonly id: string;
  readonly rootPath: string;
}

export interface ManagedCliTaskRunnerDependencies {
  readonly createTask: (input: { readonly type: string; readonly status: 'pending'; readonly timeoutAt: Date }) => Promise<ManagedCliTaskRecord>;
  readonly transitionTask: (
    taskId: string,
    status: Extract<TaskStatus, 'running' | 'succeeded' | 'failed' | 'cancelled' | 'timed_out'>,
    patch?: { readonly logUri?: string; readonly errorSummary?: string },
  ) => Promise<void>;
  readonly createWorkspace: (taskId: string) => Promise<ManagedCliTaskWorkspace>;
  readonly runtime: ManagedCliRuntime;
  readonly ingestOutput: (input: {
    readonly agentRunId?: string;
    readonly stdout: string;
    readonly stderr: string;
    readonly logReference: string;
  }) => CliOutputIngestionPlan;
  readonly appendTraceEvent?: (event: {
    readonly type: string;
    readonly taskId: string;
    readonly agentRunId?: string;
    readonly metadata?: Record<string, unknown>;
  }) => void;
  readonly cleanupWorkspace?: (workspace: ManagedCliTaskWorkspace) => Promise<void>;
}

export interface ManagedCliTaskRunnerResult {
  readonly taskId: string;
  readonly status: Extract<TaskStatus, 'succeeded'>;
  readonly ingestion: CliOutputIngestionPlan;
}

export async function runManagedCliTask(
  input: ManagedCliTaskRunnerInput,
  dependencies: ManagedCliTaskRunnerDependencies,
): Promise<ManagedCliTaskRunnerResult> {
  const task = await dependencies.createTask({
    type: input.taskType,
    status: 'pending',
    timeoutAt: new Date(Date.now() + input.request.timeoutMs),
  });
  const workspace = await dependencies.createWorkspace(task.id);

  try {
    await dependencies.transitionTask(task.id, 'running');
    dependencies.appendTraceEvent?.({ type: 'managed_cli.started', taskId: task.id, agentRunId: input.agentRunId });

    const response = await dependencies.runtime.invoke({ ...input.request, workingDirectory: workspace.rootPath });
    const ingestion = dependencies.ingestOutput({
      agentRunId: input.agentRunId,
      stdout: response.stdout,
      stderr: response.stderr,
      logReference: response.logReference,
    });

    await dependencies.transitionTask(task.id, 'succeeded', { logUri: response.logReference });
    dependencies.appendTraceEvent?.({
      type: 'managed_cli.succeeded',
      taskId: task.id,
      agentRunId: input.agentRunId,
      metadata: { parseStatus: ingestion.parseStatus },
    });

    if (input.retainWorkspaceOnSuccess !== true) {
      await dependencies.cleanupWorkspace?.(workspace);
    }

    return { taskId: task.id, status: 'succeeded', ingestion };
  } catch (error) {
    const errorSummary = error instanceof Error ? error.message : String(error);
    await dependencies.transitionTask(task.id, 'failed', { errorSummary });
    dependencies.appendTraceEvent?.({
      type: 'managed_cli.failed',
      taskId: task.id,
      agentRunId: input.agentRunId,
      metadata: { errorSummary },
    });
    throw error;
  }
}
