import { describe, expect, it } from 'vitest';

import type { ManagedCliRuntimeRequest } from '../../src/modules/ai-runtime/managed-cli-runtime.js';
import {
  createSoftwareProjectManagedCliWorkflowService,
  SOFTWARE_PROJECT_MANAGED_CLI_WORKFLOWS,
} from '../../src/modules/modes/software-project-mode.js';

function createService() {
  const requests: ManagedCliRuntimeRequest[] = [];
  const service = createSoftwareProjectManagedCliWorkflowService({
    runtime: {
      async invoke(request) {
        requests.push(request);
        return {
          stdout: JSON.stringify({ workflowId: request.contextPackage.items[0]?.title, ok: true }),
          stderr: '',
          exitCode: 0,
          structuredOutput: { contractKind: request.outputContract.kind, ok: true },
          logReference: `logs/${requests.length}.log`,
        };
      },
    },
  });

  return { requests, service };
}

describe('software project managed CLI workflow', () => {
  it('runs only explicitly allowlisted software project managed CLI scenarios', async () => {
    const { requests, service } = createService();

    await expect(
      service.run({
        workflowId: 'requirements_decomposition',
        contextPackage: { items: [{ title: 'Feature request', content: 'Add billing exports' }] },
        workingDirectory: '/tmp/project',
      }),
    ).resolves.toMatchObject({ structuredOutput: { contractKind: 'report', ok: true } });

    await expect(
      service.run({
        workflowId: 'code_review',
        contextPackage: { items: [{ title: 'Diff', content: '+ safer parser' }] },
        workingDirectory: '/tmp/project',
      }),
    ).resolves.toMatchObject({ structuredOutput: { contractKind: 'report', ok: true } });

    await expect(
      service.run({
        workflowId: 'implementation_plan',
        contextPackage: { items: [{ title: 'Task', content: 'Plan migration steps' }] },
        workingDirectory: '/tmp/project',
      }),
    ).resolves.toMatchObject({ structuredOutput: { contractKind: 'candidate_change_set', ok: true } });

    expect(requests.map((request) => request.agent.id)).toEqual([
      'agent-software-requirements-decomposer',
      'agent-software-code-reviewer',
      'agent-software-execution',
    ]);
    expect(requests.map((request) => request.outputContract.kind)).toEqual(['report', 'report', 'candidate_change_set']);
    expect(SOFTWARE_PROJECT_MANAGED_CLI_WORKFLOWS.map((workflow) => workflow.id)).toEqual([
      'requirements_decomposition',
      'code_review',
      'implementation_plan',
      'execution_report',
    ]);
  });

  it('denies unknown workflow ids before invoking the runtime', async () => {
    const { requests, service } = createService();

    await expect(
      service.run({
        workflowId: 'shell_escape',
        contextPackage: { items: [{ title: 'Task', content: 'Run arbitrary shell command' }] },
        workingDirectory: '/tmp/project',
      }),
    ).rejects.toMatchObject({ code: 'validation_error' });

    expect(requests).toEqual([]);
  });

  it('passes execution agent output contract through as candidate change set or report', async () => {
    const { requests, service } = createService();

    await service.run({
      workflowId: 'execution_report',
      contextPackage: { items: [{ title: 'Execution notes', content: 'Tests could not run' }] },
      workingDirectory: '/tmp/project',
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      agent: { id: 'agent-software-execution', name: 'Software Execution Agent', provider: 'codex' },
      mode: { id: 'software-project', name: 'Software Project' },
      allowedTools: ['read_file', 'search_files', 'terminal', 'patch'],
      timeoutMs: 120_000,
      outputContract: {
        kind: 'report',
        schema: { type: 'object', required: ['summary', 'status'] },
      },
    });
  });
});
