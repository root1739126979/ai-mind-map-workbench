import { describe, expect, it } from 'vitest';

import { AppError } from '../../../src/shared/index.js';
import { assertTaskTransition, isTerminalTaskStatus, nextTaskState } from '../../../src/modules/tasks/index.js';

describe('task state machine', () => {
  it('allows pending tasks to run and succeed', () => {
    expect(() => assertTaskTransition('pending', 'running')).not.toThrow();
    expect(nextTaskState('pending', 'running')).toBe('running');
    expect(nextTaskState('running', 'succeeded')).toBe('succeeded');
  });

  it('allows running tasks to fail, cancel, or time out', () => {
    expect(nextTaskState('running', 'failed')).toBe('failed');
    expect(nextTaskState('running', 'cancelled')).toBe('cancelled');
    expect(nextTaskState('running', 'timed_out')).toBe('timed_out');
  });

  it('rejects terminal task rollback or restart transitions', () => {
    expect(() => assertTaskTransition('succeeded', 'running')).toThrow(AppError);
    expect(() => assertTaskTransition('failed', 'succeeded')).toThrow(AppError);
    expect(() => assertTaskTransition('cancelled', 'running')).toThrow(AppError);
    expect(() => assertTaskTransition('timed_out', 'running')).toThrow(AppError);
  });

  it('allows pending tasks to be cancelled or time out before a worker starts', () => {
    expect(nextTaskState('pending', 'cancelled')).toBe('cancelled');
    expect(nextTaskState('pending', 'timed_out')).toBe('timed_out');
  });

  it('rejects invalid non-terminal transitions', () => {
    expect(() => assertTaskTransition('pending', 'failed')).toThrow(AppError);
    expect(() => assertTaskTransition('running', 'pending')).toThrow(AppError);
  });

  it('identifies terminal task statuses', () => {
    expect(isTerminalTaskStatus('pending')).toBe(false);
    expect(isTerminalTaskStatus('running')).toBe(false);
    expect(isTerminalTaskStatus('succeeded')).toBe(true);
    expect(isTerminalTaskStatus('failed')).toBe(true);
    expect(isTerminalTaskStatus('cancelled')).toBe(true);
    expect(isTerminalTaskStatus('timed_out')).toBe(true);
  });
});
