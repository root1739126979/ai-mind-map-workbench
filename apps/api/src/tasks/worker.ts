import { taskBoundary } from './index.js';

export function createWorkerShell() {
  return {
    worker: 'phase-0-placeholder-worker',
    boundary: taskBoundary.name,
    acceptsJobs: false,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const worker = createWorkerShell();
  console.log(`${worker.worker} ready; job processing will be implemented later.`);
}
