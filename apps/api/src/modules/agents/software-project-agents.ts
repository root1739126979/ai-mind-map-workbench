import type { ManagedCliAgentDescriptor, ManagedCliOutputContract } from '../ai-runtime/managed-cli-runtime.js';

export type SoftwareProjectManagedCliAgentId =
  | 'agent-software-requirements-decomposer'
  | 'agent-software-code-reviewer'
  | 'agent-software-execution';

export interface SoftwareProjectManagedCliAgentDefinition extends ManagedCliAgentDescriptor {
  readonly id: SoftwareProjectManagedCliAgentId;
  readonly prompt: string;
  readonly outputContract: ManagedCliOutputContract;
}

export const SOFTWARE_PROJECT_REQUIREMENTS_DECOMPOSITION_AGENT: SoftwareProjectManagedCliAgentDefinition = {
  id: 'agent-software-requirements-decomposer',
  name: 'Requirements Decomposition Agent',
  provider: 'codex',
  prompt: 'Decompose product requirements into explicit scope, constraints, acceptance criteria, and implementation risks.',
  outputContract: {
    kind: 'report',
    schema: { type: 'object', required: ['summary', 'requirements', 'acceptanceCriteria'] },
  },
};

export const SOFTWARE_PROJECT_CODE_REVIEW_AGENT: SoftwareProjectManagedCliAgentDefinition = {
  id: 'agent-software-code-reviewer',
  name: 'Code Review Agent',
  provider: 'codex',
  prompt: 'Review candidate code changes for correctness, regressions, security risks, and test coverage gaps.',
  outputContract: {
    kind: 'report',
    schema: { type: 'object', required: ['summary', 'findings'] },
  },
};

export const SOFTWARE_PROJECT_EXECUTION_AGENT: SoftwareProjectManagedCliAgentDefinition = {
  id: 'agent-software-execution',
  name: 'Software Execution Agent',
  provider: 'codex',
  prompt: 'Produce a minimal implementation plan, candidate change set, or execution report for an authorized software task.',
  outputContract: {
    kind: 'candidate_change_set',
    schema: { type: 'object', required: ['summary', 'operations'] },
  },
};

export const SOFTWARE_PROJECT_MANAGED_CLI_AGENTS: readonly SoftwareProjectManagedCliAgentDefinition[] = [
  SOFTWARE_PROJECT_REQUIREMENTS_DECOMPOSITION_AGENT,
  SOFTWARE_PROJECT_CODE_REVIEW_AGENT,
  SOFTWARE_PROJECT_EXECUTION_AGENT,
];
