import { describe, expect, it } from 'vitest';

import { buildContextPackage } from '../../../src/modules/context-builder/index.js';

describe('context builder', () => {
  it('builds an ordered context package around the current node within token budget', async () => {
    const context = await buildContextPackage(
      {
        mindMapId: 'mind-map-1',
        branchId: 'branch-1',
        versionId: 'version-1',
        nodeId: 'node-current',
        agentId: 'agent-software-architect',
        tokenBudget: 36,
      },
      {
        async getCurrentNode(input) {
          expect(input.nodeId).toBe('node-current');
          return { id: 'node-current', title: 'Current', summary: 'current summary', body: 'current body detail' };
        },
        async getParentChain() {
          return [
            { id: 'node-root', title: 'Root', summary: 'root summary' },
            { id: 'node-parent', title: 'Parent', summary: 'parent summary' },
          ];
        },
        async getDirectChildren() {
          return [
            { id: 'node-child', title: 'Child', summary: 'child summary' },
          ];
        },
        async getContextEdges() {
          return [
            { id: 'edge-high', targetNodeId: 'node-related', label: 'depends on', summary: 'high priority relation', priority: 'high' },
            { id: 'edge-low', targetNodeId: 'node-low', label: 'mentions', summary: 'low priority relation', priority: 'low' },
          ];
        },
        async getSourceRefs() {
          return [{ id: 'source-1', title: 'Spec', excerpt: 'source excerpt' }];
        },
      },
    );

    expect(context.items.map((item) => item.kind)).toEqual([
      'current_node',
      'parent_chain',
      'context_edge_high',
      'child_summary',
      'source_ref',
    ]);
    expect(context.excludedKinds).toContain('other_node_full_chat_history');
    expect(context.excludedKinds).toContain('unconfirmed_candidate_changes');
    expect(context.tokenBudget).toBe(36);
    expect(context.estimatedTokens).toBeLessThanOrEqual(36);
  });
});
