import { AppError } from '../../shared/index.js';

export type TaskStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'timed_out';

const TERMINAL_TASK_STATUSES = new Set<TaskStatus>(['succeeded', 'failed', 'cancelled', 'timed_out']);

const ALLOWED_TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  pending: ['running', 'cancelled', 'timed_out'],
  running: ['succeeded', 'failed', 'cancelled', 'timed_out'],
  succeeded: [],
  failed: [],
  cancelled: [],
  timed_out: [],
};

export function isTerminalTaskStatus(status: TaskStatus): boolean {
  return TERMINAL_TASK_STATUSES.has(status);
}

export function assertTaskTransition(from: TaskStatus, to: TaskStatus): void {
  if (from === to || ALLOWED_TASK_TRANSITIONS[from].includes(to)) {
    return;
  }

  throw new AppError({
    code: 'conflict_error',
    message: `Invalid task status transition from ${from} to ${to}.`,
    details: { from, to },
  });
}

export function nextTaskState(currentStatus: TaskStatus, nextStatus: TaskStatus): TaskStatus {
  assertTaskTransition(currentStatus, nextStatus);
  return nextStatus;
}
