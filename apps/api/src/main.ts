import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';

import { projectMetadata } from '@ai-mind-map/shared';
import { apiBoundary, createPhase1ApiHandler, type Phase1ApiServices } from './api/index.js';
import {
  CandidateChangeService,
  CandidatePreviewService,
  commitVersionedMutation,
  createMindMap,
  createRootNode,
  editNode,
  moveNode,
  PrismaDomainRepository,
  type PrismaDomainClient,
} from './domain/index.js';
import { runtimeBoundary } from './runtime/index.js';
import { storageBoundary } from './storage/index.js';
import { taskBoundary } from './tasks/index.js';
import { vectorBoundary } from './vector/index.js';

const boundaries = [
  apiBoundary,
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

export function createPhase1Services(repository: PrismaDomainRepository): Phase1ApiServices {
  const candidateChangeService = new CandidateChangeService(repository);
  const candidatePreviewService = new CandidatePreviewService(repository, repository);

  return {
    createMindMap: (input) => createMindMap(input, repository),
    createRootNode: (input) =>
      createRootNode(input, (mutationInput) => commitVersionedMutation(mutationInput, repository)),
    editNode: (input) =>
      editNode(input, (mutationInput) => commitVersionedMutation(mutationInput, repository)),
    moveNode: (input) =>
      moveNode(
        input,
        repository,
        (mutationInput) => commitVersionedMutation(mutationInput, repository),
      ),
    createCandidateChangeSet: (input) => candidateChangeService.createCandidateChangeSet(input),
    getCandidateChangeSet: (id) => repository.getCandidateChangeSet(id),
    previewCandidateChangeSet: (id) => candidatePreviewService.previewCandidateChangeSet(id),
    applyCandidateChangeSet: (input) => candidateChangeService.applyCandidateChangeSet(input),
    applyCandidateOperations: (input) => candidateChangeService.applyCandidateOperations(input),
    rejectCandidateChangeSet: (id) => candidateChangeService.rejectCandidateChangeSet(id),
    editCandidateOperation: (input) => candidateChangeService.editCandidateOperation(input),
  };
}

export function createHttpApiServer(services: Phase1ApiServices) {
  const handler = createPhase1ApiHandler(services);

  return createServer(async (request, response) => {
    const body = await readJsonBody(request);
    const apiResponse = await handler({
      method: request.method ?? 'GET',
      path: request.url ?? '/',
      body,
      requestId: request.headers['x-request-id']?.toString() ?? randomUUID(),
    });

    writeJsonResponse(response, apiResponse.status, apiResponse.body);
  });
}

export function createHttpApiServerFromPrisma(client: PrismaDomainClient) {
  return createHttpApiServer(createPhase1Services(new PrismaDomainRepository(client)));
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return {};
  }

  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function writeJsonResponse(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const shell = createApiShell();
  console.log(`${shell.service} API skeleton ready with ${shell.boundaries.length} boundaries.`);
}
