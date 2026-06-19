import { spawn } from 'node:child_process';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';

import { AppError } from '../../shared/index.js';
import type { TaskStatus } from '../tasks/index.js';

export type ProcessRunnerStatus = Extract<TaskStatus, 'succeeded' | 'failed' | 'timed_out' | 'cancelled'>;

export interface ProcessRunnerRequest {
  command: string;
  args?: readonly string[];
  cwd?: string;
  workspaceRoot?: string;
  timeoutMs: number;
  signal?: AbortSignal;
  logUri?: string;
}

export interface ProcessRunnerResult {
  status: ProcessRunnerStatus;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  logUri?: string;
  durationMs: number;
}

type TerminationReason = 'timed_out' | 'cancelled';

export function runProcess(request: ProcessRunnerRequest): Promise<ProcessRunnerResult> {
  assertControlledCwd(request);
  const startedAt = performance.now();
  const args = [...(request.args ?? [])];

  return new Promise<ProcessRunnerResult>((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    let terminationReason: TerminationReason | undefined;
    let settled = false;

    const child = spawn(request.command, args, {
      cwd: request.cwd,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const finish = (result: Omit<ProcessRunnerResult, 'durationMs' | 'logUri'>) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timeout);
      request.signal?.removeEventListener('abort', abortHandler);
      resolve({
        ...result,
        logUri: request.logUri,
        durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
      });
    };

    const terminate = (reason: TerminationReason) => {
      if (settled || terminationReason) {
        return;
      }

      terminationReason = reason;
      child.kill();
    };

    const abortHandler = () => terminate('cancelled');
    const timeout = setTimeout(() => terminate('timed_out'), request.timeoutMs);

    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr?.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.once('error', (error) => {
      if (settled) {
        return;
      }

      clearTimeout(timeout);
      request.signal?.removeEventListener('abort', abortHandler);
      settled = true;
      reject(error);
    });

    child.once('close', (exitCode) => {
      if (terminationReason) {
        finish({ status: terminationReason, stdout, stderr, exitCode: null });
        return;
      }

      finish({
        status: exitCode === 0 ? 'succeeded' : 'failed',
        stdout,
        stderr,
        exitCode,
      });
    });

    if (request.signal?.aborted) {
      terminate('cancelled');
      return;
    }

    request.signal?.addEventListener('abort', abortHandler, { once: true });
  });
}

function assertControlledCwd(request: ProcessRunnerRequest): void {
  if (!request.workspaceRoot) {
    return;
  }

  if (!request.cwd) {
    throw new AppError({ code: 'validation_error', message: 'Process runner requires cwd when workspaceRoot is provided.' });
  }

  const root = path.resolve(request.workspaceRoot);
  const cwd = path.resolve(request.cwd);
  const relative = path.relative(root, cwd);
  if (relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))) {
    return;
  }

  throw new AppError({
    code: 'validation_error',
    message: 'Process runner cwd must stay inside the controlled workspace.',
    details: { cwd: request.cwd, workspaceRoot: request.workspaceRoot },
  });
}
