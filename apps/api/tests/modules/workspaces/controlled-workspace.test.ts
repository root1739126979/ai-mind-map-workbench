import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

import { afterEach, describe, expect, it } from 'vitest';

import { AppError } from '../../../src/shared/index.js';
import { ControlledWorkspaceManager } from '../../../src/modules/workspaces/controlled-workspace.js';

describe('ControlledWorkspaceManager', () => {
  const tempRoots: string[] = [];

  afterEach(async () => {
    await Promise.all(tempRoots.map((tempRoot) => rm(tempRoot, { force: true, recursive: true })));
    tempRoots.length = 0;
  });

  async function createTempRoot(): Promise<string> {
    const tempRoot = await mkdtemp(join(tmpdir(), 'controlled-workspace-test-'));
    tempRoots.push(tempRoot);
    return tempRoot;
  }

  it('creates an isolated workspace for each CLI task', async () => {
    const tempRoot = await createTempRoot();
    const manager = new ControlledWorkspaceManager({ rootDirectory: tempRoot });

    const first = await manager.createWorkspace({ taskId: 'task-one' });
    const second = await manager.createWorkspace({ taskId: 'task-two' });

    expect(first.workspacePath).not.toBe(second.workspacePath);
    expect(first.workspacePath.startsWith(resolve(tempRoot))).toBe(true);
    expect(second.workspacePath.startsWith(resolve(tempRoot))).toBe(true);
    await expect(stat(first.workspacePath)).resolves.toMatchObject({});
    await expect(stat(second.workspacePath)).resolves.toMatchObject({});
  });

  it('writes input files only inside the controlled workspace', async () => {
    const manager = new ControlledWorkspaceManager({ rootDirectory: await createTempRoot() });
    const workspace = await manager.createWorkspace({ taskId: 'input-task' });

    const inputPath = await manager.writeInputFile(workspace, 'inputs/prompt.txt', 'hello cli');

    expect(inputPath).toBe(resolve(workspace.workspacePath, 'inputs/prompt.txt'));
    await expect(readFile(inputPath, 'utf8')).resolves.toBe('hello cli');
    await expect(manager.writeInputFile(workspace, '../escape.txt', 'blocked')).rejects.toBeInstanceOf(AppError);
  });

  it('rejects path traversal and arbitrary absolute paths', async () => {
    const tempRoot = await createTempRoot();
    const manager = new ControlledWorkspaceManager({ rootDirectory: tempRoot });
    const workspace = await manager.createWorkspace({ taskId: 'blocked-task' });

    expect(() => manager.resolveInsideWorkspace(workspace, '../outside.txt')).toThrow(AppError);
    expect(() => manager.resolveInsideWorkspace(workspace, resolve(tempRoot, 'outside.txt'))).toThrow(AppError);
    expect(() => manager.resolveInsideWorkspace(workspace, '/tmp/outside.txt')).toThrow(AppError);
  });

  it('collects output files without allowing writes outside the workspace', async () => {
    const tempRoot = await createTempRoot();
    const manager = new ControlledWorkspaceManager({ rootDirectory: tempRoot });
    const workspace = await manager.createWorkspace({ taskId: 'output-task' });

    const reportPath = manager.resolveInsideWorkspace(workspace, 'outputs/report.md');
    const nestedPath = manager.resolveInsideWorkspace(workspace, 'outputs/nested/result.json');
    await mkdir(manager.resolveInsideWorkspace(workspace, 'outputs/nested'), { recursive: true });
    await writeFile(reportPath, '# Report');
    await writeFile(nestedPath, '{"ok":true}');

    const outputs = await manager.collectOutputFiles(workspace, ['outputs/report.md', 'outputs/nested/result.json']);

    expect(outputs).toEqual([
      { relativePath: 'outputs/report.md', absolutePath: reportPath, contents: Buffer.from('# Report') },
      { relativePath: 'outputs/nested/result.json', absolutePath: nestedPath, contents: Buffer.from('{"ok":true}') },
    ]);
    await expect(manager.collectOutputFiles(workspace, ['../escape.txt'])).rejects.toBeInstanceOf(AppError);
  });

  it('retains or cleans workspace according to policy', async () => {
    const tempRoot = await createTempRoot();
    const manager = new ControlledWorkspaceManager({ rootDirectory: tempRoot });
    const retained = await manager.createWorkspace({ taskId: 'retained-task', retentionPolicy: 'retain' });
    const cleaned = await manager.createWorkspace({ taskId: 'cleaned-task', retentionPolicy: 'cleanup' });

    await manager.cleanupWorkspace(retained);
    await manager.cleanupWorkspace(cleaned);

    await expect(stat(retained.workspacePath)).resolves.toMatchObject({});
    await expect(stat(cleaned.workspacePath)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});