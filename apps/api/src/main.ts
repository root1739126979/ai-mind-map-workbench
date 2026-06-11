import { projectMetadata } from '@ai-mind-map/shared';
import { apiBoundary } from './api/index.js';
import { domainBoundary } from './domain/index.js';
import { runtimeBoundary } from './runtime/index.js';
import { storageBoundary } from './storage/index.js';
import { taskBoundary } from './tasks/index.js';
import { vectorBoundary } from './vector/index.js';

const boundaries = [
  apiBoundary,
  domainBoundary,
  taskBoundary,
  runtimeBoundary,
  storageBoundary,
  vectorBoundary,
];

export function createApiShell() {
  return {
    service: projectMetadata.name,
    status: 'ok' as const,
    boundaries,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const shell = createApiShell();
  console.log(`${shell.service} API skeleton ready with ${shell.boundaries.length} boundaries.`);
}
