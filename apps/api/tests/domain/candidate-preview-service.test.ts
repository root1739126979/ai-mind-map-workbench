import { describe, expect, it } from 'vitest';

import {
  CandidatePreviewService,
  type CandidateChangeRepository,
  type CandidateChangeSetRecord,
  type CandidateOperationRecord,
  type CandidatePreviewGraphRepository,
} from '../../src/domain/index.js';

const set: CandidateChangeSetRecord = {
  id: 'candidate-1',
  mindMapId: 'mind-map-1',
  branchId: 'branch-1',
  baseVersionId: 'version-1',
  targetScope: { kind: 'mind_map' },
  source: 'ai_runtime',
  status: 'pending',
  supersededById: null,
  createdBy: null,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  deletedAt: null,
};

function operation(payload: CandidateOperationRecord['payload'], sortOrder: number): CandidateOperationRecord {
  return {
    id: `operation-${sortOrder}`,
    candidateChangeSetId: set.id,
    operationType: payload.type,
    payload,
    sortOrder,
    status: 'pending',
    appliedChangeLogId: null,
    errorCode: null,
    errorMessage: null,
    editedBy: null,
    editedAt: null,
    createdAt: set.createdAt,
    updatedAt: set.updatedAt,
  };
}

describe('CandidatePreviewService', () => {
  it('computes in-memory node and tree diffs without official writes', async () => {
    const forbiddenCalls: string[] = [];
    const candidateRepository: CandidateChangeRepository = {
      async createCandidateChangeSet() {
        throw new Error('unused');
      },
      async getCandidateChangeSet() {
        return {
          set,
          operations: [
            operation({ type: 'create_node', nodeId: 'node-new', parentNodeId: 'node-root', sortOrder: 1, title: 'New' }, 0),
            operation({ type: 'edit_node', nodeId: 'node-root', patch: { title: 'Edited root' } }, 1),
            operation({ type: 'move_node', nodeId: 'node-new', newParentNodeId: 'node-root', sortOrder: 2 }, 2),
          ],
        };
      },
      async updateCandidateState() {
        forbiddenCalls.push('updateCandidateState');
        throw new Error('must not write');
      },
      async updateCandidateOperationPayload() {
        throw new Error('unused');
      },
    };
    const graphRepository: CandidatePreviewGraphRepository = {
      async getCandidatePreviewGraph() {
        return {
          nodes: [{ nodeId: 'node-root', title: 'Root', summary: null, body: null, aiSummary: null, tags: [] }],
          treeEdges: [{ versionId: 'version-1', parentNodeId: null, childNodeId: 'node-root', sortOrder: 0 }],
        };
      },
    };
    const service = new CandidatePreviewService(candidateRepository, graphRepository);

    const result = await service.previewCandidateChangeSet('candidate-1');

    expect(result.summary).toEqual({ createdNodes: 1, editedNodes: 1, movedNodes: 1, errors: 0 });
    expect(result.nodeDiffs.map((diff) => diff.kind)).toEqual(['created', 'edited']);
    expect(result.treeDiffs).toContainEqual({ kind: 'moved', nodeId: 'node-new', parentNodeId: 'node-root', sortOrder: 2 });
    expect(forbiddenCalls).toEqual([]);
  });

  it('returns preview errors for missing parent nodes without throwing', async () => {
    const candidateRepository: CandidateChangeRepository = {
      async createCandidateChangeSet() {
        throw new Error('unused');
      },
      async getCandidateChangeSet() {
        return {
          set,
          operations: [operation({ type: 'create_node', nodeId: 'node-new', parentNodeId: 'missing', sortOrder: 0, title: 'New' }, 0)],
        };
      },
      async updateCandidateState() {
        throw new Error('must not write');
      },
      async updateCandidateOperationPayload() {
        throw new Error('unused');
      },
    };
    const graphRepository: CandidatePreviewGraphRepository = {
      async getCandidatePreviewGraph() {
        return { nodes: [], treeEdges: [] };
      },
    };
    const service = new CandidatePreviewService(candidateRepository, graphRepository);

    const result = await service.previewCandidateChangeSet('candidate-1');

    expect(result.errors).toEqual([{ operationId: 'operation-0', code: 'validation_error', message: 'Parent node does not exist: missing.' }]);
    expect(result.summary.errors).toBe(1);
  });
});
