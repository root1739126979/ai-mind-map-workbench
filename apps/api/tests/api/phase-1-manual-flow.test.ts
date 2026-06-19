import { describe, expect, it } from 'vitest';

import { AppError } from '../../src/shared/index.js';
import { createPhase1ApiHandler, type Phase1ApiServices } from '../../src/api/index.js';

function createServices(overrides: Partial<Phase1ApiServices> = {}) {
  const calls: Array<{ service: string; input: unknown }> = [];
  const services: Phase1ApiServices = {
    async createMindMap(input) {
      calls.push({ service: 'createMindMap', input });
      return { mindMapId: 'mind-map-1', branchId: 'branch-1', initialVersionId: 'version-1' };
    },
    async createRootNode(input) {
      calls.push({ service: 'createRootNode', input });
      return { nodeId: 'node-1', changeLogId: 'change-log-1', newVersionId: 'version-2', idempotent: false };
    },
    async editNode(input) {
      calls.push({ service: 'editNode', input });
      return { nodeId: input.nodeId, changeLogId: 'change-log-2', newVersionId: 'version-3', idempotent: false };
    },
    async moveNode(input) {
      calls.push({ service: 'moveNode', input });
      return { nodeId: input.nodeId, changeLogId: 'change-log-3', newVersionId: 'version-4', idempotent: false };
    },
    ...overrides,
  };

  return { calls, services };
}

describe('Phase 1 manual API routes', () => {
  it('creates a mind map from POST /mind-maps', async () => {
    const { calls, services } = createServices();
    const handler = createPhase1ApiHandler(services);

    const response = await handler({
      method: 'POST',
      path: '/mind-maps',
      body: { title: 'Map', defaultModeId: 'mode-1', createdBy: 'user-1' },
      requestId: 'request-1',
    });

    expect(response).toEqual({
      status: 201,
      body: { mindMapId: 'mind-map-1', branchId: 'branch-1', initialVersionId: 'version-1' },
    });
    expect(calls).toEqual([
      {
        service: 'createMindMap',
        input: { title: 'Map', defaultModeId: 'mode-1', createdBy: 'user-1' },
      },
    ]);
  });

  it('creates a root node from the branch route', async () => {
    const { calls, services } = createServices();
    const handler = createPhase1ApiHandler(services);

    const response = await handler({
      method: 'POST',
      path: '/mind-maps/mind-map-1/branches/branch-1/root-node',
      body: {
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-root',
        nodeId: 'node-1',
        title: 'Root',
        tags: ['a'],
        createdBy: 'user-1',
      },
      requestId: 'request-2',
    });

    expect(response.status).toBe(201);
    expect(calls).toEqual([
      {
        service: 'createRootNode',
        input: {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-root',
          nodeId: 'node-1',
          title: 'Root',
          tags: ['a'],
          createdBy: 'user-1',
        },
      },
    ]);
  });

  it('edits a node from PATCH /nodes/:nodeId', async () => {
    const { calls, services } = createServices();
    const handler = createPhase1ApiHandler(services);

    const response = await handler({
      method: 'PATCH',
      path: '/mind-maps/mind-map-1/branches/branch-1/nodes/node-1',
      body: {
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-edit',
        patch: { title: 'Edited' },
        createdBy: 'user-1',
      },
      requestId: 'request-3',
    });

    expect(response.status).toBe(200);
    expect(calls).toEqual([
      {
        service: 'editNode',
        input: {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          nodeId: 'node-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-edit',
          patch: { title: 'Edited' },
          createdBy: 'user-1',
        },
      },
    ]);
  });

  it('moves a node from POST /nodes/:nodeId/move', async () => {
    const { calls, services } = createServices();
    const handler = createPhase1ApiHandler(services);

    const response = await handler({
      method: 'POST',
      path: '/mind-maps/mind-map-1/branches/branch-1/nodes/node-1/move',
      body: {
        baseVersionId: 'version-1',
        idempotencyKey: 'idem-move',
        newParentNodeId: 'node-root',
        sortOrder: 2,
        createdBy: 'user-1',
      },
      requestId: 'request-4',
    });

    expect(response.status).toBe(200);
    expect(calls).toEqual([
      {
        service: 'moveNode',
        input: {
          mindMapId: 'mind-map-1',
          branchId: 'branch-1',
          nodeId: 'node-1',
          baseVersionId: 'version-1',
          idempotencyKey: 'idem-move',
          newParentNodeId: 'node-root',
          sortOrder: 2,
          createdBy: 'user-1',
        },
      },
    ]);
  });

  it('maps domain AppError responses with request id', async () => {
    const { services } = createServices({
      async editNode() {
        throw new AppError({ code: 'conflict_error', message: 'Version conflict.' });
      },
    });
    const handler = createPhase1ApiHandler(services);

    const response = await handler({
      method: 'PATCH',
      path: '/mind-maps/mind-map-1/branches/branch-1/nodes/node-1',
      body: { baseVersionId: 'version-1', idempotencyKey: 'idem-edit', patch: { title: 'Edited' } },
      requestId: 'request-conflict',
    });

    expect(response).toEqual({
      status: 409,
      body: {
        error: {
          code: 'conflict_error',
          message: 'Version conflict.',
          request_id: 'request-conflict',
          retryable: false,
          user_fixable: true,
          affects_official_data: false,
        },
      },
    });
  });

  it('returns 404 for unknown routes', async () => {
    const { services } = createServices();
    const handler = createPhase1ApiHandler(services);

    await expect(handler({ method: 'GET', path: '/missing', body: null, requestId: 'request-404' })).resolves.toMatchObject({
      status: 404,
      body: { error: { code: 'validation_error', request_id: 'request-404' } },
    });
  });
});
