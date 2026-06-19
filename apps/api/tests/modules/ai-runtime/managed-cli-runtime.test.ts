import { describe, expect, it } from 'vitest';

import { AppError } from '../../../src/shared/index.js';
import {
  createManagedCliRuntime,
  validateManagedCliRuntimeRequest,
} from '../../../src/modules/ai-runtime/managed-cli-runtime.js';

describe('managed CLI runtime', () => {
  it('passes controlled request structure to the executor without project database ownership', async () => {
    const runtime = createManagedCliRuntime({
      execute: async (request) => {
        expect(request).toEqual({
          agent: { id: 'agent-reviewer', name: 'Code reviewer', provider: 'codex' },
          mode: { id: 'software-project', name: 'Software Project' },
          contextPackage: { items: [{ title: 'Task', content: 'Review candidate changes' }] },
          workingDirectory: '/tmp/controlled-workspace/run-1',
          allowedTools: ['read_file', 'search_files'],
          timeoutMs: 30_000,
          outputContract: {
            kind: 'candidate_change_set',
            schema: { type: 'object', required: ['summary', 'operations'] },
          },
          environment: { NODE_ENV: 'test' },
        });

        return {
          stdout: '{"summary":"safe"}',
          stderr: '',
          exitCode: 0,
          structuredOutput: { summary: 'safe' },
          logReference: 'logs/managed-cli/run-1.log',
        };
      },
    });

    await expect(
      runtime.invoke({
        agent: { id: 'agent-reviewer', name: 'Code reviewer', provider: 'codex' },
        mode: { id: 'software-project', name: 'Software Project' },
        contextPackage: { items: [{ title: 'Task', content: 'Review candidate changes' }] },
        workingDirectory: '/tmp/controlled-workspace/run-1',
        allowedTools: ['read_file', 'search_files'],
        timeoutMs: 30_000,
        outputContract: {
          kind: 'candidate_change_set',
          schema: { type: 'object', required: ['summary', 'operations'] },
        },
        environment: { NODE_ENV: 'test' },
      }),
    ).resolves.toEqual({
      stdout: '{"summary":"safe"}',
      stderr: '',
      exitCode: 0,
      structuredOutput: { summary: 'safe' },
      logReference: 'logs/managed-cli/run-1.log',
    });
  });

  it('maps timeout responses to timeout_error', async () => {
    const runtime = createManagedCliRuntime({
      execute: async () => ({
        stdout: '',
        stderr: 'timed out',
        exitCode: null,
        structuredOutput: undefined,
        logReference: 'logs/managed-cli/run-2.log',
        errorType: 'timeout',
      }),
    });

    await expect(
      runtime.invoke({
        agent: { id: 'agent-runner', name: 'Runner', provider: 'claude_code' },
        mode: { id: 'software-project', name: 'Software Project' },
        contextPackage: { items: [] },
        workingDirectory: '/tmp/controlled-workspace/run-2',
        allowedTools: [],
        timeoutMs: 1,
        outputContract: { kind: 'report' },
      }),
    ).rejects.toMatchObject({ code: 'timeout_error', retryable: true } satisfies Partial<AppError>);
  });

  it('rejects database access through environment or connection objects', () => {
    expect(() =>
      validateManagedCliRuntimeRequest({
        agent: { id: 'agent-runner', name: 'Runner', provider: 'gemini' },
        mode: { id: 'software-project', name: 'Software Project' },
        contextPackage: { items: [] },
        workingDirectory: '/tmp/controlled-workspace/run-3',
        allowedTools: ['terminal'],
        timeoutMs: 10_000,
        outputContract: { kind: 'report' },
        environment: { DATABASE_URL: 'postgresql://app:test@localhost/app' },
      }),
    ).toThrowError(/DATABASE_URL/);

    expect(() =>
      validateManagedCliRuntimeRequest({
        agent: { id: 'agent-runner', name: 'Runner', provider: 'gemini' },
        mode: { id: 'software-project', name: 'Software Project' },
        contextPackage: { items: [] },
        workingDirectory: '/tmp/controlled-workspace/run-4',
        allowedTools: ['terminal'],
        timeoutMs: 10_000,
        outputContract: { kind: 'report' },
        databaseConnection: {},
      }),
    ).toThrowError(/database connection/i);
  });
});
