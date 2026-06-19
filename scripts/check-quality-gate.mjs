#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const mode = process.argv[2] ?? 'check';
const failures = [];

function toPosix(path) {
  return path.split('\\').join('/');
}

function requirePath(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required path: ${relativePath}`);
    return '';
  }
  return statSync(absolutePath).isFile() ? readFileSync(absolutePath, 'utf8') : '';
}

function parseJson(relativePath) {
  const content = requirePath(relativePath);
  if (!content) return undefined;
  try {
    return JSON.parse(content);
  } catch (error) {
    failures.push(`${relativePath} is not valid JSON: ${error.message}`);
    return undefined;
  }
}

function requireIncludes(label, content, expected) {
  if (!content.includes(expected)) {
    failures.push(`${label} must include: ${expected}`);
  }
}

function requireScript(packagePath, scriptName, expectedFragment) {
  const parsed = parseJson(packagePath);
  const script = parsed?.scripts?.[scriptName];
  if (!script) {
    failures.push(`${packagePath} is missing scripts.${scriptName}`);
    return;
  }
  if (expectedFragment && !script.includes(expectedFragment)) {
    failures.push(`${packagePath} scripts.${scriptName} must include: ${expectedFragment}`);
  }
}

function walkFiles(relativeDir) {
  const absoluteDir = resolve(root, relativeDir);
  if (!existsSync(absoluteDir)) return [];
  const files = [];
  for (const entry of readdirSync(absoluteDir)) {
    const absoluteEntry = join(absoluteDir, entry);
    const stats = statSync(absoluteEntry);
    if (stats.isDirectory()) {
      files.push(...walkFiles(toPosix(relative(root, absoluteEntry))));
    } else {
      files.push(toPosix(relative(root, absoluteEntry)));
    }
  }
  return files;
}

function requireNoTrailingWhitespace(relativePath) {
  const content = requirePath(relativePath);
  if (!content) return;
  const lines = content.split(/\r?\n/);
  lines.forEach((line, index) => {
    if (/[ \t]+$/.test(line)) {
      failures.push(`${relativePath}:${index + 1} has trailing whitespace`);
    }
  });
}

const rootPackage = parseJson('package.json');
parseJson('apps/api/package.json');
parseJson('apps/web/package.json');
parseJson('packages/shared/package.json');
parseJson('tsconfig.base.json');
parseJson('apps/api/tsconfig.json');
parseJson('apps/web/tsconfig.json');
parseJson('packages/shared/tsconfig.json');

for (const scriptName of [
  'test',
  'test:integration',
  'test:e2e',
  'test:contract',
  'lint',
  'format',
  'format:check',
  'check',
]) {
  requireScript('package.json', scriptName);
}

requireScript('package.json', 'check', 'scripts/check-quality-gate.mjs');
requireScript('apps/api/package.json', 'test', 'vitest');
requireScript('apps/api/package.json', 'lint', 'eslint');
requireScript('apps/api/package.json', 'format:check', 'prettier');
requireScript('apps/web/package.json', 'test', 'vitest');
requireScript('apps/web/package.json', 'test:e2e', 'playwright');
requireScript('apps/web/package.json', 'lint', 'eslint');
requireScript('apps/web/package.json', 'format:check', 'prettier');
requireScript('packages/shared/package.json', 'test', 'vitest');

for (const relativePath of [
  'eslint.config.js',
  'prettier.config.js',
  '.prettierignore',
  'vitest.workspace.ts',
  'apps/api/vitest.config.ts',
  'apps/web/vitest.config.ts',
  'packages/shared/vitest.config.ts',
  'apps/api/tests/unit/smoke.test.ts',
  'apps/api/src/shared/errors.ts',
  'apps/api/src/shared/request-context.ts',
  'apps/api/tests/shared/errors.test.ts',
  'apps/api/tests/shared/request-context.test.ts',
  'apps/web/tests/unit/App.test.tsx',
  'packages/shared/tests/unit/metadata.test.ts',
  'apps/api/prisma/schema.prisma',
  'apps/api/prisma/migrations/20260612000000_phase_1_domain_versioning/migration.sql',
  'apps/api/prisma/migrations/20260612010000_phase_2_candidate_change_gate/migration.sql',
  'apps/api/src/domain/operations.ts',
  'apps/api/src/domain/graph-validator.ts',
  'apps/api/src/domain/mind-map-service.ts',
  'apps/api/src/domain/versioned-mutation-service.ts',
  'apps/api/src/domain/node-service.ts',
  'apps/api/src/domain/graph-service.ts',
  'apps/api/src/domain/snapshot-service.ts',
  'apps/api/src/domain/prisma-domain-repository.ts',
  'apps/api/src/domain/candidate-operation-schema.ts',
  'apps/api/src/domain/candidate-state-machine.ts',
  'apps/api/src/domain/candidate-repository.ts',
  'apps/api/src/domain/candidate-change-service.ts',
  'apps/api/src/domain/candidate-preview-service.ts',
  'apps/api/src/api/index.ts',
  'apps/api/src/main.ts',
  'apps/api/tests/domain/operations.test.ts',
  'apps/api/tests/domain/graph-validator.test.ts',
  'apps/api/tests/domain/mind-map-service.test.ts',
  'apps/api/tests/domain/versioned-mutation-service.test.ts',
  'apps/api/tests/domain/node-service.test.ts',
  'apps/api/tests/domain/graph-service.test.ts',
  'apps/api/tests/domain/snapshot-service.test.ts',
  'apps/api/tests/domain/prisma-domain-repository.test.ts',
  'apps/api/tests/domain/candidate-operation-schema.test.ts',
  'apps/api/tests/domain/candidate-state-machine.test.ts',
  'apps/api/tests/domain/candidate-change-service.test.ts',
  'apps/api/tests/domain/candidate-repository.test.ts',
  'apps/api/tests/domain/candidate-preview-service.test.ts',
  'apps/api/tests/domain/candidate-apply-service.test.ts',
  'apps/api/tests/domain/candidate-state-transition-service.test.ts',
  'apps/api/tests/domain/candidate-edit-operation-service.test.ts',
  'apps/api/tests/api/phase-1-manual-flow.test.ts',
  'apps/api/tests/api/phase-2-candidate-flow.test.ts',
  'apps/api/prisma/migrations/20260620050000_phase_5_export_records/migration.sql',
  'apps/api/prisma/migrations/20260620051000_phase_5_share_links/migration.sql',
  'apps/api/src/modules/permissions/permission-gate.ts',
  'apps/api/src/modules/versions/read-version-state.ts',
  'apps/api/src/modules/exports/export-record.ts',
  'apps/api/src/modules/exports/markdown-exporter.ts',
  'apps/api/src/modules/exports/create-export-task.ts',
  'apps/api/src/modules/share-links/share-link.ts',
  'apps/api/src/modules/share-links/access-share-link.ts',
  'apps/api/src/modules/consistency-check/consistency-check-task.ts',
  'apps/api/src/modules/branches/branch-compare.ts',
  'apps/api/tests/modules/permissions/permission-gate.test.ts',
  'apps/api/tests/modules/versions/read-version-state.test.ts',
  'apps/api/tests/modules/exports/export-record.test.ts',
  'apps/api/tests/modules/exports/markdown-exporter.test.ts',
  'apps/api/tests/modules/share-links/share-link.test.ts',
  'apps/api/tests/e2e/export-markdown.test.ts',
  'apps/api/tests/e2e/share-link-readonly.test.ts',
  'apps/api/tests/e2e/branch-compare-share.test.ts',
  'apps/api/tests/integration/consistency-check.test.ts',
  'docs/superpowers/operations/backup-and-restore.md',
  'scripts/check-backup-boundary.mjs',
]) {
  requirePath(relativePath);
}

const eslintConfig = requirePath('eslint.config.js');
requireIncludes('eslint.config.js', eslintConfig, 'typescript-eslint');
requireIncludes('eslint.config.js', eslintConfig, 'react-hooks');

const prettierConfig = requirePath('prettier.config.js');
requireIncludes('prettier.config.js', prettierConfig, 'singleQuote');

const vitestWorkspace = requirePath('vitest.workspace.ts');
requireIncludes('vitest.workspace.ts', vitestWorkspace, 'apps/api/vitest.config.ts');
requireIncludes('vitest.workspace.ts', vitestWorkspace, 'apps/web/vitest.config.ts');
requireIncludes('vitest.workspace.ts', vitestWorkspace, 'packages/shared/vitest.config.ts');

const apiTest = requirePath('apps/api/tests/unit/smoke.test.ts');
requireIncludes('API smoke test', apiTest, "describe('api domain boundary smoke'");
requireIncludes('API smoke test', apiTest, 'domainBoundary');

const webTest = requirePath('apps/web/tests/unit/App.test.tsx');
requireIncludes('web smoke test', webTest, "describe('App shell smoke'");
requireIncludes('web smoke test', webTest, 'renderToStaticMarkup');

const sharedTest = requirePath('packages/shared/tests/unit/metadata.test.ts');
requireIncludes('shared smoke test', sharedTest, "describe('project metadata contract'");

const prismaSchema = requirePath('apps/api/prisma/schema.prisma');
for (const modelName of ['MindMap', 'Branch', 'Version', 'Node', 'TreeEdge', 'ChangeLog', 'Snapshot', 'CandidateChangeSet', 'CandidateOperation']) {
  requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, `model ${modelName}`);
}
for (const modelName of ['Document', 'DocumentChunk', 'SourceRef', 'ExportRecord', 'ShareLink', 'VectorIndexEntry']) {
  requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, `model ${modelName}`);
}
requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, 'exportRecords');
requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, 'shareLinks');
requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, 'idempotencyKey');

requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, 'currentVersionId');
requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, 'contentHash');
requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, 'supersededById');
requireIncludes('apps/api/prisma/schema.prisma', prismaSchema, 'appliedChangeLogId');

const permissionGate = requirePath('apps/api/src/modules/permissions/permission-gate.ts');
for (const action of ['agent.invoke', 'managed_cli.execute', 'candidate.apply', 'graph.edit', 'export.markdown', 'share.access', 'source_ref.view', 'document.view_original', 'task_log.view']) {
  requireIncludes('apps/api/src/modules/permissions/permission-gate.ts', permissionGate, action);
}

for (const phase5Fragment of [
  ['apps/api/src/modules/versions/read-version-state.ts', 'readVersionState'],
  ['apps/api/src/modules/exports/export-record.ts', 'createExportRecord'],
  ['apps/api/src/modules/exports/markdown-exporter.ts', 'createMarkdownExport'],
  ['apps/api/src/modules/share-links/access-share-link.ts', 'accessShareLink'],
  ['apps/api/src/modules/consistency-check/consistency-check-task.ts', 'runConsistencyCheck'],
  ['docs/superpowers/operations/backup-and-restore.md', 'Restore Sequence'],
]) {
  const [relativePath, expectedFragment] = phase5Fragment;
  requireIncludes(relativePath, requirePath(relativePath), expectedFragment);
}

const phase1Api = requirePath('apps/api/src/api/index.ts');
for (const routeFragment of ['createPhase1ApiHandler', 'createRootNode', 'editNode', 'moveNode', 'createCandidateChangeSet', 'previewCandidateChangeSet', 'applyCandidateChangeSet']) {
  requireIncludes('apps/api/src/api/index.ts', phase1Api, routeFragment);
}

const phase1Repository = requirePath('apps/api/src/domain/prisma-domain-repository.ts');
for (const repositoryFragment of ['PrismaDomainRepository', 'compareAndSetBranchVersion', 'MANUAL_OPERATION_SOURCE', 'CANDIDATE_OPERATION_SOURCE', 'applyCandidateOperations']) {
  requireIncludes('apps/api/src/domain/prisma-domain-repository.ts', phase1Repository, repositoryFragment);
}

const readme = requirePath('README.md');
for (const command of [
  'pnpm test',
  'pnpm test:integration',
  'pnpm test:e2e',
  'pnpm test:contract',
  'pnpm lint',
  'pnpm format',
  'pnpm format:check',
  'pnpm check',
  'scripts/check-quality-gate.mjs',
  'Phase 0 quality gate',
  'Phase 1 domain versioning',
  'Phase 2 candidate change gate',
  'CandidateChangeSet',
  'AI Runtime',
  'document import',
]) {
  requireIncludes('README.md', readme, command);
}

const packageDevDeps = rootPackage?.devDependencies ?? {};
for (const dependency of [
  'vitest',
  'eslint',
  'prettier',
  'typescript-eslint',
  '@playwright/test',
  '@vitejs/plugin-react',
]) {
  if (!packageDevDeps[dependency]) {
    failures.push(`package.json devDependencies is missing ${dependency}`);
  }
}

const sourceFiles = [
  ...walkFiles('apps/api/src/shared'),
  ...walkFiles('apps/api/src/domain'),
  ...walkFiles('apps/api/src/api'),
  ...walkFiles('apps/api/tests'),
  ...walkFiles('apps/web/tests'),
  ...walkFiles('packages/shared/tests'),
  'eslint.config.js',
  'prettier.config.js',
  'vitest.workspace.ts',
  'apps/api/vitest.config.ts',
  'apps/web/vitest.config.ts',
  'packages/shared/vitest.config.ts',
].filter((file) => ['.ts', '.tsx', '.js'].includes(extname(file)));

for (const file of sourceFiles) {
  requireNoTrailingWhitespace(file);
}

if (failures.length > 0) {
  console.error(`Quality gate failed in mode "${mode}":`);
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

const checkedFiles = sourceFiles.length;
console.log(`Phase 0 through Phase 5 quality gate passed in mode "${mode}" (${checkedFiles} source/config files checked).`);
console.log('Tool-backed scripts are configured; run pnpm install before invoking Vitest, ESLint, Prettier, or Playwright directly.');
