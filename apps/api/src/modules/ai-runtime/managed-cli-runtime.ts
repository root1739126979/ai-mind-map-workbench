import { AppError, type AppErrorCode } from '../../shared/index.js';
import type { AgentProfile } from '../agents/index.js';
import type { ModePreset } from '../modes/index.js';
import type { PermissionGate, PermissionResource, PermissionSubject } from '../permissions/index.js';
import type { RuntimeContextPackage } from './direct-proxy-runtime.js';

const PROHIBITED_DATABASE_ENV_KEYS = new Set(['DATABASE_URL', 'DIRECT_URL', 'PGHOST', 'PGUSER', 'PGPASSWORD', 'PGDATABASE', 'PGPORT']);
const HIGH_RISK_MANAGED_CLI_TOOLS = new Set(['terminal', 'patch', 'write_file', 'browser_click', 'browser_type']);

export type ManagedCliAgentProvider = 'codex' | 'claude_code' | 'gemini';

export interface ManagedCliAgentDescriptor {
  readonly id: string;
  readonly name: string;
  readonly provider: ManagedCliAgentProvider;
}

export interface ManagedCliModeDescriptor {
  readonly id: string;
  readonly name: string;
}

export interface ManagedCliOutputContract {
  readonly kind: 'chat_message' | 'candidate_change_set' | 'report';
  readonly schema?: Record<string, unknown>;
}

export interface ManagedCliRuntimeRequest {
  readonly agent: ManagedCliAgentDescriptor;
  readonly mode: ManagedCliModeDescriptor;
  readonly contextPackage: RuntimeContextPackage;
  readonly workingDirectory: string;
  readonly allowedTools: readonly string[];
  readonly timeoutMs: number;
  readonly outputContract: ManagedCliOutputContract;
  readonly environment?: Readonly<Record<string, string>>;
  readonly authorization?: ManagedCliExecutionAuthorization;
  readonly databaseConnection?: never;
}

export interface ManagedCliExecutionAuthorization {
  readonly modePreset: ModePreset;
  readonly agentProfile: AgentProfile;
  readonly subject: PermissionSubject;
  readonly resource: PermissionResource;
}

export type ManagedCliRuntimeErrorType = 'timeout' | 'cancelled' | 'permission_denied' | 'parse_failed' | 'process_failed';

export interface ManagedCliRuntimeResponse {
  readonly stdout: string;
  readonly stderr: string;
  readonly exitCode: number | null;
  readonly structuredOutput?: unknown;
  readonly logReference: string;
  readonly errorType?: ManagedCliRuntimeErrorType;
}

export interface ManagedCliRuntimeExecutor {
  readonly execute: (request: ManagedCliRuntimeRequest) => Promise<ManagedCliRuntimeResponse>;
}

export interface ManagedCliRuntimeConfig {
  readonly permissionGate: PermissionGate;
  readonly executor: ManagedCliRuntimeExecutor;
}

export interface ManagedCliRuntime {
  readonly invoke: (request: ManagedCliRuntimeRequest) => Promise<ManagedCliRuntimeResponse>;
}

export function createManagedCliRuntime(config: ManagedCliRuntimeExecutor | ManagedCliRuntimeConfig): ManagedCliRuntime {
  const executor = 'executor' in config ? config.executor : config;
  const permissionGate = 'permissionGate' in config ? config.permissionGate : null;

  return {
    async invoke(request) {
      validateManagedCliRuntimeRequest(request);
      if (permissionGate) {
        authorizeManagedCliExecution(permissionGate, request.authorization, request.allowedTools);
      }

      try {
        const response = await executor.execute(request);
        throwIfManagedCliError(response);
        return response;
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        throw new AppError({ code: 'runtime_error', message: 'Managed CLI runtime request failed.', cause: error });
      }
    },
  };
}

export function authorizeManagedCliExecution(
  permissionGate: PermissionGate,
  authorization: ManagedCliExecutionAuthorization | undefined,
  allowedTools: readonly string[] = [],
): void {
  if (!authorization) {
    throw new AppError({ code: 'permission_error', message: 'Managed CLI execution requires authorization context.' });
  }

  if (authorization.modePreset.toolPermissions.managedCli !== true) {
    throw new AppError({ code: 'permission_error', message: 'Managed CLI execution is disabled for this mode preset.' });
  }

  if (
    authorization.agentProfile.runtimeType !== 'managed_cli' ||
    authorization.agentProfile.permissionPolicy.canUseManagedCli !== true
  ) {
    throw new AppError({ code: 'permission_error', message: 'Managed CLI execution is disabled for this agent profile.' });
  }

  permissionGate.assert(authorization.subject, 'managed_cli.execute', authorization.resource);
  if (allowedTools.some((tool) => HIGH_RISK_MANAGED_CLI_TOOLS.has(tool))) {
    permissionGate.assert(authorization.subject, 'managed_cli.tool.high_risk', authorization.resource);
  }
}

export function validateManagedCliRuntimeRequest(request: ManagedCliRuntimeRequest): void {
  const unsafeDatabaseKey = Object.keys(request.environment ?? {}).find((key) => PROHIBITED_DATABASE_ENV_KEYS.has(key));
  if (unsafeDatabaseKey) {
    throw new AppError({
      code: 'validation_error',
      message: `Managed CLI runtime cannot receive database environment key ${unsafeDatabaseKey}.`,
      details: { environmentKey: unsafeDatabaseKey },
    });
  }

  if (Object.prototype.hasOwnProperty.call(request, 'databaseConnection')) {
    throw new AppError({
      code: 'validation_error',
      message: 'Managed CLI runtime cannot receive a project database connection object.',
      details: { field: 'databaseConnection' },
    });
  }
}

function throwIfManagedCliError(response: ManagedCliRuntimeResponse): void {
  if (!response.errorType) {
    return;
  }

  const code = mapManagedCliErrorType(response.errorType);
  throw new AppError({
    code,
    message: `Managed CLI runtime failed with ${response.errorType}.`,
    details: {
      exitCode: response.exitCode,
      logReference: response.logReference,
      stderr: response.stderr,
    },
  });
}

function mapManagedCliErrorType(errorType: ManagedCliRuntimeErrorType): AppErrorCode {
  switch (errorType) {
    case 'timeout':
      return 'timeout_error';
    case 'cancelled':
      return 'cancelled_error';
    case 'permission_denied':
      return 'permission_error';
    case 'parse_failed':
      return 'parse_error';
    case 'process_failed':
      return 'runtime_error';
  }
}
