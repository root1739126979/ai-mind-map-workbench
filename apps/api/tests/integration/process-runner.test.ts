import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

import { describe, expect, it } from 'vitest';

import { runProcess } from '../../src/modules/process-runner/index.js';

describe('process runner', () => {
  it('captures stdout and stderr for a successful controlled process', async () => {
    const result = await runProcess({
      command: process.execPath,
      args: ['-e', "console.log('hello'); console.error('warn');"],
      timeoutMs: 5_000,
      logUri: 'logs/process/success.log',
    });

    expect(result).toMatchObject({
      status: 'succeeded',
      stdout: 'hello\n',
      stderr: 'warn\n',
      exitCode: 0,
      logUri: 'logs/process/success.log',
    });
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('captures failure exit code and stderr', async () => {
    const result = await runProcess({
      command: process.execPath,
      args: ['-e', "console.error('boom'); process.exit(7);"],
      timeoutMs: 5_000,
      logUri: 'logs/process/failure.log',
    });

    expect(result).toMatchObject({
      status: 'failed',
      stdout: '',
      stderr: 'boom\n',
      exitCode: 7,
      logUri: 'logs/process/failure.log',
    });
  });

  it('terminates and marks the process timed_out when timeout elapses', async () => {
    const result = await runProcess({
      command: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 10_000);'],
      timeoutMs: 50,
      logUri: 'logs/process/timeout.log',
    });

    expect(result).toMatchObject({
      status: 'timed_out',
      stdout: '',
      stderr: '',
      exitCode: null,
      logUri: 'logs/process/timeout.log',
    });
  });

  it('terminates and marks the process cancelled when aborted by the user', async () => {
    const abortController = new AbortController();
    const resultPromise = runProcess({
      command: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 10_000);'],
      timeoutMs: 5_000,
      signal: abortController.signal,
      logUri: 'logs/process/cancelled.log',
    });

    setTimeout(() => abortController.abort(), 50);

    await expect(resultPromise).resolves.toMatchObject({
      status: 'cancelled',
      stdout: '',
      stderr: '',
      exitCode: null,
      logUri: 'logs/process/cancelled.log',
    });
  });

  it('rejects a cwd outside the controlled workspace root before spawning', async () => {
    const workspaceRoot = await mkdtemp(path.join(tmpdir(), 'managed-cli-workspace-'));

    expect(() =>
      runProcess({
        command: process.execPath,
        args: ['-e', "console.log('should-not-run');"],
        cwd: tmpdir(),
        workspaceRoot,
        timeoutMs: 5_000,
      }),
    ).toThrow('Process runner cwd must stay inside the controlled workspace.');
  });
});
