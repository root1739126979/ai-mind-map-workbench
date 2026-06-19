import { AppError } from '../../shared/index.js';
import type {
  ManagedCliOutputContract,
  ManagedCliRuntime,
  ManagedCliRuntimeRequest,
  ManagedCliRuntimeResponse,
} from '../ai-runtime/managed-cli-runtime.js';
import {
  SOFTWARE_PROJECT_CODE_REVIEW_AGENT,
  SOFTWARE_PROJECT_EXECUTION_AGENT,
  SOFTWARE_PROJECT_REQUIREMENTS_DECOMPOSITION_AGENT,
  type SoftwareProjectManagedCliAgentDefinition,
} from '../agents/software-project-agents.js';

export type SoftwareProjectManagedCliWorkflowId =
  | 'requirements_decomposition'
  | 'code_review'
  | 'implementation_plan'
  | 'execution_report';

export interface SoftwareProjectManagedCliWorkflowDefinition {
  readonly id: SoftwareProjectManagedCliWorkflowId;
  readonly agent: SoftwareProjectManagedCliAgentDefinition;
  readonly allowedTools: readonly string[];
  readonly timeoutMs: number;
  readonly outputContract: ManagedCliOutputContract;
}

export interface SoftwareProjectManagedCliWorkflowInput {
  readonly workflowId: string;
  readonly contextPackage: ManagedCliRuntimeRequest['contextPackage'];
  readonly workingDirectory: string;
  readonly environment?: Readonly<Record<string, string>>;
  readonly authorization?: ManagedCliRuntimeRequest['authorization'];
}

export interface SoftwareProjectManagedCliWorkflowService {
  readonly run: (input: SoftwareProjectManagedCliWorkflowInput) => Promise<ManagedCliRuntimeResponse>;
}

const READ_ONLY_TOOLS = ['read_file', 'search_files'] as const;
const EXECUTION_TOOLS = ['read_file', 'search_files', 'terminal', 'patch'] as const;

const IMPLEMENTATION_PLAN_CONTRACT: ManagedCliOutputContract = {
  kind: 'candidate_change_set',
  schema: { type: 'object', required: ['summary', 'operations'] },
};

const EXECUTION_REPORT_CONTRACT: ManagedCliOutputContract = {
  kind: 'report',
  schema: { type: 'object', required: ['summary', 'status'] },
};

export const SOFTWARE_PROJECT_MANAGED_CLI_WORKFLOWS: readonly SoftwareProjectManagedCliWorkflowDefinition[] = [
  {
    id: 'requirements_decomposition',
    agent: SOFTWARE_PROJECT_REQUIREMENTS_DECOMPOSITION_AGENT,
    allowedTools: READ_ONLY_TOOLS,
    timeoutMs: 60_000,
    outputContract: SOFTWARE_PROJECT_REQUIREMENTS_DECOMPOSITION_AGENT.outputContract,
  },
  {
    id: 'code_review',
    agent: SOFTWARE_PROJECT_CODE_REVIEW_AGENT,
    allowedTools: READ_ONLY_TOOLS,
    timeoutMs: 60_000,
    outputContract: SOFTWARE_PROJECT_CODE_REVIEW_AGENT.outputContract,
  },
  {
    id: 'implementation_plan',
    agent: SOFTWARE_PROJECT_EXECUTION_AGENT,
    allowedTools: EXECUTION_TOOLS,
    timeoutMs: 120_000,
    outputContract: IMPLEMENTATION_PLAN_CONTRACT,
  },
  {
    id: 'execution_report',
    agent: SOFTWARE_PROJECT_EXECUTION_AGENT,
    allowedTools: EXECUTION_TOOLS,
    timeoutMs: 120_000,
    outputContract: EXECUTION_REPORT_CONTRACT,
  },
];

export function createSoftwareProjectManagedCliWorkflowService(dependencies: {
  readonly runtime: ManagedCliRuntime;
}): SoftwareProjectManagedCliWorkflowService {
  const workflowById = new Map(SOFTWARE_PROJECT_MANAGED_CLI_WORKFLOWS.map((workflow) => [workflow.id, workflow]));

  return {
    async run(input) {
      const workflow = workflowById.get(input.workflowId as SoftwareProjectManagedCliWorkflowId);
      if (!workflow) {
        throw new AppError({
          code: 'validation_error',
          message: `Unsupported software project managed CLI workflow: ${input.workflowId}`,
          details: { workflowId: input.workflowId },
        });
      }

      return dependencies.runtime.invoke({
        agent: {
          id: workflow.agent.id,
          name: workflow.agent.name,
          provider: workflow.agent.provider,
        },
        mode: { id: 'software-project', name: 'Software Project' },
        contextPackage: input.contextPackage,
        workingDirectory: input.workingDirectory,
        allowedTools: workflow.allowedTools,
        timeoutMs: workflow.timeoutMs,
        outputContract: workflow.outputContract,
        environment: input.environment,
        authorization: input.authorization,
      });
    },
  };
}
