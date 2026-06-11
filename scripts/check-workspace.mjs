#!/usr/bin/env node

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const requiredPaths = [
  'README.md',
  'package.json',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
  'apps/web/package.json',
  'apps/web/index.html',
  'apps/web/src/main.tsx',
  'apps/web/src/App.tsx',
  'apps/web/src/styles.css',
  'apps/web/src/vite-env.d.ts',
  'apps/web/vite.config.ts',
  'apps/api/package.json',
  'apps/api/src/main.ts',
  'apps/api/src/api/index.ts',
  'apps/api/src/domain/index.ts',
  'apps/api/src/tasks/index.ts',
  'apps/api/src/tasks/worker.ts',
  'apps/api/src/runtime/index.ts',
  'apps/api/src/storage/index.ts',
  'apps/api/src/vector/index.ts',
  'apps/api/src/shared/index.ts',
  'packages/shared/package.json',
  'packages/shared/src/index.ts',
  'infra/docker-compose.yml',
  'docs/superpowers/decisions/0001-tech-stack.md',
];

const missing = requiredPaths.filter((relativePath) => !existsSync(resolve(root, relativePath)));

if (missing.length > 0) {
  console.error('Phase 0 skeleton check failed. Missing paths:');
  for (const path of missing) {
    console.error(`- ${path}`);
  }
  process.exit(1);
}

console.log(`Phase 0 skeleton check passed (${requiredPaths.length} paths verified).`);
