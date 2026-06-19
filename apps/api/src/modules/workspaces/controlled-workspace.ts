import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

import { AppError } from '../../shared/index.js';

export type WorkspaceRetentionPolicy = 'cleanup' | 'retain';

export interface ControlledWorkspaceManagerOptions {
  readonly rootDirectory: string;
  readonly defaultRetentionPolicy?: WorkspaceRetentionPolicy;
}

export interface CreateWorkspaceOptions {
  readonly taskId: string;
  readonly retentionPolicy?: WorkspaceRetentionPolicy;
}

export interface ControlledWorkspace {
  readonly taskId: string;
  readonly workspacePath: string;
  readonly retentionPolicy: WorkspaceRetentionPolicy;
}

export interface CollectedOutputFile {
  readonly relativePath: string;
  readonly absolutePath: string;
  readonly contents: Buffer;
}

export class ControlledWorkspaceManager {
  private readonly rootDirectory: string;
  private readonly defaultRetentionPolicy: WorkspaceRetentionPolicy;

  constructor(options: ControlledWorkspaceManagerOptions) {
    this.rootDirectory = resolve(options.rootDirectory);
    this.defaultRetentionPolicy = options.defaultRetentionPolicy ?? 'cleanup';
  }

  async createWorkspace(options: CreateWorkspaceOptions): Promise<ControlledWorkspace> {
    const workspacePath = resolve(this.rootDirectory, sanitizeTaskId(options.taskId), `${Date.now()}-${randomUUID()}`);
    await mkdir(workspacePath, { recursive: true });

    return {
      taskId: options.taskId,
      workspacePath,
      retentionPolicy: options.retentionPolicy ?? this.defaultRetentionPolicy,
    };
  }

  async writeInputFile(workspace: ControlledWorkspace, relativePath: string, contents: string | Uint8Array): Promise<string> {
    const absolutePath = this.resolveInsideWorkspace(workspace, relativePath);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, contents);
    return absolutePath;
  }

  resolveInsideWorkspace(workspace: ControlledWorkspace, requestedPath: string): string {
    if (isAbsolute(requestedPath)) {
      throw workspacePathError(requestedPath);
    }

    const workspacePath = resolve(workspace.workspacePath);
    const absolutePath = resolve(workspacePath, requestedPath);
    const pathFromWorkspace = relative(workspacePath, absolutePath);

    if (pathFromWorkspace === '..' || pathFromWorkspace.startsWith(`..${sep}`) || isAbsolute(pathFromWorkspace)) {
      throw workspacePathError(requestedPath);
    }

    return absolutePath;
  }

  async collectOutputFiles(workspace: ControlledWorkspace, relativePaths: readonly string[]): Promise<CollectedOutputFile[]> {
    const outputs: CollectedOutputFile[] = [];

    for (const relativePath of relativePaths) {
      const absolutePath = this.resolveInsideWorkspace(workspace, relativePath);
      outputs.push({
        relativePath,
        absolutePath,
        contents: await readFile(absolutePath),
      });
    }

    return outputs;
  }

  async cleanupWorkspace(workspace: ControlledWorkspace): Promise<void> {
    if (workspace.retentionPolicy === 'retain') {
      return;
    }

    await rm(workspace.workspacePath, { force: true, recursive: true });
  }
}

function sanitizeTaskId(taskId: string): string {
  const sanitized = taskId.replace(/[^a-zA-Z0-9_-]/g, '-');
  return sanitized.length > 0 ? sanitized : 'task';
}

function workspacePathError(requestedPath: string): AppError {
  return new AppError({
    code: 'permission_error',
    message: 'Path must stay inside the controlled workspace.',
    details: { requestedPath },
  });
}