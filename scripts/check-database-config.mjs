#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const failures = [];

function requirePath(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required path: ${relativePath}`);
    return '';
  }
  return readFileSync(absolutePath, 'utf8');
}

function requireIncludes(label, content, expected) {
  if (!content.includes(expected)) {
    failures.push(`${label} must include: ${expected}`);
  }
}

function requireJsonScript(packagePath, scriptName) {
  const content = requirePath(packagePath);
  if (!content) return;

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    failures.push(`${packagePath} is not valid JSON: ${error.message}`);
    return;
  }

  if (!parsed.scripts?.[scriptName]) {
    failures.push(`${packagePath} is missing scripts.${scriptName}`);
  }
}

const compose = requirePath('infra/docker-compose.yml');
requireIncludes('infra/docker-compose.yml', compose, 'pgvector/pgvector:pg16');
requireIncludes('infra/docker-compose.yml', compose, 'POSTGRES_DB: ${POSTGRES_DB:-ai_mind_map}');

const schema = requirePath('apps/api/prisma/schema.prisma');
requireIncludes('apps/api/prisma/schema.prisma', schema, 'provider = "postgresql"');
requireIncludes('apps/api/prisma/schema.prisma', schema, 'url      = env("DATABASE_URL")');
requireIncludes('apps/api/prisma/schema.prisma', schema, 'model SchemaVersion');
requireIncludes('apps/api/prisma/schema.prisma', schema, '@@map("schema_versions")');

const migration = requirePath('apps/api/prisma/migrations/20260611000000_init/migration.sql');
requireIncludes('initial migration', migration, 'CREATE EXTENSION IF NOT EXISTS vector');
requireIncludes('initial migration', migration, 'CREATE TABLE IF NOT EXISTS "schema_versions"');
requireIncludes('initial migration', migration, "'phase-0-init'");

const envExample = requirePath('apps/api/.env.example');
requireIncludes('apps/api/.env.example', envExample, 'DATABASE_URL=');
requireIncludes('apps/api/.env.example', envExample, 'POSTGRES_DB="ai_mind_map"');
requireIncludes('apps/api/.env.example', envExample, 'REDIS_URL="redis://localhost:6379"');

for (const scriptName of ['db:generate', 'db:migrate', 'db:deploy', 'db:status', 'db:reset', 'db:studio']) {
  requireJsonScript('apps/api/package.json', scriptName);
}

for (const scriptName of ['db:generate', 'db:migrate', 'db:deploy', 'db:status', 'db:reset']) {
  requireJsonScript('package.json', scriptName);
}

if (failures.length > 0) {
  console.error('Database configuration check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('Database configuration check passed. Prisma schema, migration, env example, and db scripts are present.');
