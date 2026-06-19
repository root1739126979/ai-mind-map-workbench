import { describe, expect, it, vi } from 'vitest';

import type { AgentProfile } from '../../../src/modules/agents/index.js';
import {
  authorizeManagedCliExecution,
  createManagedCliRuntime,
  type ManagedCliExecutionAuthorization,
  type ManagedCliRuntimeRequest,
} from '../../../src/modules/ai-runtime/managed-cli-runtime.js';
import type { ModePreset } from '../../../src/modules/modes/index.js';
import { PermissionGate } from '../../../src/modules/permissions/index.js';

describe('managed CLI permission integration', () => {
  const resource = { type: 'mind_map' as const, id: 'mind-map-1' };
  const subject = { type: 'agent' as const, agentId: 'agent-1', userId: 'user-1' };

  it('authorizes managed CLI execution only when mode, agent, and user grant all allow it', () => {
    const gate = new PermissionGate(createManagedCliGrants());

    expect(() => authorizeManagedCliExecution(gate, createAuthorization())).not.toThrow();
  });

  it('requires explicit authorization for high-risk managed CLI tool calls', () => {
    const gate = new PermissionGate([{ subject, action: 'managed_cli.execute', resource }]);

    expect(() => authorizeManagedCliExecution(gate, createAuthorization(), ['terminal'])).toThrow(
      'Permission denied: missing_grant',
    );
  });

  it('does not require high-risk authorization for read-only tool calls', () => {
    const gate = new PermissionGate([{ subject, action: 'managed_cli.execute', resource }]);

    expect(() => authorizeManagedCliExecution(gate, createAuthorization(), ['read_file', 'search_files'])).not.toThrow();
  });

  it('does not create a process when managed CLI permission is denied', async () => {
    const executor = { execute: vi.fn() };
    const runtime = createManagedCliRuntime({ permissionGate: new PermissionGate(), executor });

    await expect(runtime.invoke(createRequest())).rejects.toThrow('Permission denied: missing_grant');
    expect(executor.execute).not.toHaveBeenCalled();
  });

  it('does not create a process when the mode preset disallows managed CLI', async () => {
    const executor = { execute: vi.fn() };
    const runtime = createManagedCliRuntime({
      permissionGate: new PermissionGate(createManagedCliGrants()),
      executor,
    });

    await expect(
      runtime.invoke(
        createRequest({ authorization: createAuthorization({ modePreset: { ...modePreset, toolPermissions: { managedCli: false } } }) }),
      ),
    ).rejects.toThrow('Managed CLI execution is disabled for this mode preset.');
    expect(executor.execute).not.toHaveBeenCalled();
  });

  it('does not create a process when the agent profile disallows managed CLI', async () => {
    const executor = { execute: vi.fn() };
    const runtime = createManagedCliRuntime({
      permissionGate: new PermissionGate(createManagedCliGrants()),
      executor,
    });

    await expect(
      runtime.invoke(
        createRequest({ authorization: createAuthorization({ agentProfile: { ...agentProfile, permissionPolicy: { canUseManagedCli: false } } }) }),
      ),
    ).rejects.toThrow('Managed CLI execution is disabled for this agent profile.');
    expect(executor.execute).not.toHaveBeenCalled();
  });

  it('invokes the executor only after all permission checks pass', async () => {
    const response = { exitCode: 0, stdout: 'ok', stderr: '', logReference: 'logs/managed-cli/run-1.log' };
    const executor = { execute: vi.fn().mockResolvedValue(response) };
    const runtime = createManagedCliRuntime({
      permissionGate: new PermissionGate(createManagedCliGrants()),
      executor,
    });

    await expect(runtime.invoke(createRequest())).resolves.toEqual(response);
    expect(executor.execute).toHaveBeenCalledOnce();
  });

  function createManagedCliGrants() {
    return [
      { subject, action: 'managed_cli.execute' as const, resource },
      { subject, action: 'managed_cli.tool.high_risk' as const, resource },
    ];
  }

  function createRequest(overrides: Partial<ManagedCliRuntimeRequest> = {}): ManagedCliRuntimeRequest {
    return {
      agent: { id: 'agent-1', name: 'Implementer', provider: 'codex' },
      mode: { id: 'software-project', name: 'Software Project' },
      contextPackage: { items: [] },
      workingDirectory: '/tmp/controlled-workspace/run-1',
      allowedTools: ['terminal'],
      timeoutMs: 30_000,
      outputContract: { kind: 'report' },
      authorization: createAuthorization(),
      ...overrides,
    };
  }

  function createAuthorization(overrides: Partial<ManagedCliExecutionAuthorization> = {}): ManagedCliExecutionAuthorization {
    return {
      modePreset,
      agentProfile,
      subject,
      resource,
      ...overrides,
    };
  }

  const modePreset: ModePreset = {
    id: 'mode-software-project',
    slug: 'software-project',
    name: 'Software Project',
    systemPrompt: 'Use managed CLI safely.',
    defaultAgentAliases: ['Implementer'],
    nodeTemplate: {},
    contextEdgeRules: {},
    exportTemplate: '',
    toolPermissions: { managedCli: true },
    contextBudgetPolicy: {
      maxTokens: 8000,
      currentNodeTokens: 2500,
      parentChainTokens: 1200,
      childSummaryTokens: 1200,
      contextEdgeTokens: 1600,
      sourceRefTokens: 1500,
    },
  };

  const agentProfile: AgentProfile = {
    id: 'agent-1',
    modePresetId: 'mode-software-project',
    nickname: 'Implementer',
    avatar: '🛠️',
    aliases: ['Implementer'],
    responsibility: 'Implement safely.',
    runtimeType: 'managed_cli',
    outputContract: {},
    permissionPolicy: { canUseManagedCli: true },
    modelTierPreference: 'balanced',
    prompt: 'Implement safely.',
  };
});
