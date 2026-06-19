import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/shared/index.js';
import { createPhase1ApiHandler, type Phase1ApiServices } from '../../src/api/index.js';

function createServices(overrides: Partial<Phase1ApiServices> = {}) {
  const calls: Array<{ service: string; input: unknown }> = [];
  const candidate = {
    set: {
      id: 'candidate-1',
      mindMapId: 'mind-map-1',
      branchId: 'branch-1',
      baseVersionId: 'version-1',
      targetScope: { kind: 'mind_map' },
      source: 'ai_runtime',
      status: 'pending',
      supersededById: null,
      createdBy: 'user-1',
      createdAt: new Date('2026-06-12T00:00:00.000Z'),
      updatedAt: new Date('2026-06-12T00:00:00.000Z'),
      deletedAt: null,
    },
    operations: [],
  };
  const services: Phase1ApiServices = {
    async createMindMap() {
      throw new Error('unused');
    },
    async createRootNode() {
      throw new Error('unused');
    },
    async editNode() {
      throw new Error('unused');
    },
    async moveNode() {
      throw new Error('unused');
    },
    async createCandidateChangeSet(input) {
      calls.push({ service: 'createCandidateChangeSet', input });
      return candidate;
    },
    async getCandidateChangeSet(id) {
      calls.push({ service: 'getCandidateChangeSet', input: id });
      return candidate;
    },
    async previewCandidateChangeSet(id) {
      calls.push({ service: 'previewCandidateChangeSet', input: id });
      return { summary: { createdNodes: 0, editedNodes: 0, movedNodes: 0, errors: 0 }, nodeDiffs: [], treeDiffs: [], errors: [] };
    },
    async applyCandidateChangeSet(input) {
      calls.push({ service: 'applyCandidateChangeSet', input });
      return { changeLogId: 'change-log-1', newVersionId: 'version-2', idempotent: false };
    },
    async applyCandidateOperations(input) {
      calls.push({ service: 'applyCandidateOperations', input });
      return { changeLogId: 'change-log-2', newVersionId: 'version-3', idempotent: false };
    },
    async rejectCandidateChangeSet(id) {
      calls.push({ service: 'rejectCandidateChangeSet', input: id });
      return { ...candidate, set: { ...candidate.set, status: 'rejected' } };
    },
    async editCandidateOperation(input) {
      calls.push({ service: 'editCandidateOperation', input });
      return {
        id: input.candidateOperationId,
        candidateChangeSetId: 'candidate-1',
        operationType: input.payload.type,
        payload: input.payload,
        sortOrder: 0,
        status: 'pending',
        appliedChangeLogId: null,
        errorCode: null,
        errorMessage: null,
        editedBy: input.editedBy ?? null,
        editedAt: null,
        createdAt: new Date('2026-06-12T00:00:00.000Z'),
        updatedAt: new Date('2026-06-12T00:00:00.000Z'),
      };
    },
    ...overrides,
  };
  return { calls, services };
}

describe('Phase 2 candidate API routes', () => {
  it('creates, reads, previews, applies, partially applies, rejects, and edits candidates', async () => {
    const { calls, services } = createServices();
    const handler = createPhase1ApiHandler(services);

    await expect(
      handler({
        method: 'POST',
        path: '/candidate-change-sets',
        body: {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          targetScope: { kind: 'mind_map' },
          source: 'ai_runtime',
          operations: [{ type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited' } }],
        },
        requestId: 'request-create',
      }),
    ).resolves.toMatchObject({ status: 201 });
    await handler({ method: 'GET', path: '/candidate-change-sets/candidate-1', body: {}, requestId: 'request-get' });
    await handler({ method: 'POST', path: '/candidate-change-sets/candidate-1/preview', body: {}, requestId: 'request-preview' });
    await handler({
      method: 'POST',
      path: '/candidate-change-sets/candidate-1/apply',
      body: { idempotencyKey: 'apply', appliedBy: 'user-1' },
      requestId: 'request-apply',
    });
    await handler({
      method: 'POST',
      path: '/candidate-change-sets/candidate-1/apply-operations',
      body: { operationIds: ['operation-1'], idempotencyKey: 'partial', appliedBy: 'user-1' },
      requestId: 'request-partial',
    });
    await handler({ method: 'POST', path: '/candidate-change-sets/candidate-1/reject', body: {}, requestId: 'request-reject' });
    await handler({
      method: 'PATCH',
      path: '/candidate-operations/operation-1',
      body: {
        candidateChangeSetId: 'candidate-1',
        payload: { type: 'edit_node', nodeId: 'node-1', patch: { title: 'Edited again' } },
        editedBy: 'user-1',
      },
      requestId: 'request-edit',
    });

    expect(calls.map((call) => call.service)).toEqual([
      'createCandidateChangeSet',
      'getCandidateChangeSet',
      'previewCandidateChangeSet',
      'applyCandidateChangeSet',
      'applyCandidateOperations',
      'rejectCandidateChangeSet',
      'editCandidateOperation',
    ]);
  });

  it('maps candidate base-version conflicts to 409', async () => {
    const { services } = createServices({
      async applyCandidateChangeSet() {
        throw new AppError({ code: 'conflict_error', message: 'Branch current version changed.' });
      },
    });
    const handler = createPhase1ApiHandler(services);

    const response = await handler({
      method: 'POST',
      path: '/candidate-change-sets/candidate-1/apply',
      body: { idempotencyKey: 'apply' },
      requestId: 'request-conflict',
    });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ error: { code: 'conflict_error', request_id: 'request-conflict' } });
  });
});
