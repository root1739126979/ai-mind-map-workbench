import { describe, expect, it } from 'vitest';

import { createMarkdownExport } from '../../../src/modules/exports/index.js';
import type { VersionState } from '../../../src/modules/versions/index.js';

const versionState: VersionState = {
  mindMapId: 'mind-map-1',
  versionId: 'version-1',
  snapshotHash: 'snapshot-hash-1',
  nodes: [
    {
      id: 'root',
      title: 'AI Workbench',
      summary: 'Personal knowledge workbench',
      body: 'Root context body',
      aiSummary: 'AI summary for root',
      status: 'active',
      tags: ['strategy'],
    },
    {
      id: 'decision',
      title: 'Use fixed versions',
      summary: 'Exports read immutable versions',
      body: 'Never export from a live branch cursor.',
      status: 'active',
      tags: ['decision'],
    },
    {
      id: 'question',
      title: 'Open parser fidelity',
      summary: 'PDF parser quality needs validation',
      status: 'active',
      tags: ['open-question'],
    },
    {
      id: 'outside',
      title: 'Outside subtree',
      status: 'active',
    },
  ],
  treeEdges: [
    { id: 'edge-root-decision', parentNodeId: 'root', childNodeId: 'decision', sortOrder: 0 },
    { id: 'edge-root-question', parentNodeId: 'root', childNodeId: 'question', sortOrder: 1 },
    { id: 'edge-outside', parentNodeId: null, childNodeId: 'outside', sortOrder: 0 },
  ],
  contextEdges: [{ id: 'context-1', fromNodeId: 'decision', toNodeId: 'question', relation: 'blocks', weight: 0.7 }],
  sourceRefs: [
    {
      id: 'source-ref-1',
      nodeId: 'decision',
      documentChunkId: 'chunk-1',
      refType: 'evidence',
      confidence: 0.92,
      reason: 'Architecture note',
    },
    {
      id: 'source-ref-secret',
      nodeId: 'decision',
      documentChunkId: 'secret-chunk',
      refType: 'evidence',
      confidence: 0.5,
      reason: 'Restricted source',
    },
  ],
};

describe('markdown exporter', () => {
  it('renders a stable full mind map package for AI consumption', () => {
    const markdown = createMarkdownExport(versionState, {
      scope: { type: 'mind_map' },
      template: 'general_ai',
      canViewSourceRef: () => true,
    });

    expect(markdown).toMatchInlineSnapshot(`
      "# AI Workbench

      > Mind map: mind-map-1
      > Version: version-1
      > Snapshot: snapshot-hash-1
      > Template: general_ai

      ## Main Tree

      - AI Workbench (root)
        - Use fixed versions (decision)
        - Open parser fidelity (question)
      - Outside subtree (outside)

      ## Nodes

      ### AI Workbench

      ID: root
      Tags: strategy
      Summary: Personal knowledge workbench
      AI Summary: AI summary for root

      Root context body

      ### Use fixed versions

      ID: decision
      Tags: decision
      Summary: Exports read immutable versions

      Never export from a live branch cursor.

      ### Open parser fidelity

      ID: question
      Tags: open-question
      Summary: PDF parser quality needs validation

      ### Outside subtree

      ID: outside

      ## Context Edges

      - decision --blocks (0.7)--> question

      ## Source References

      - source-ref-1: node decision -> chunk chunk-1 [evidence, confidence 0.92] Architecture note
      - source-ref-secret: node decision -> chunk secret-chunk [evidence, confidence 0.5] Restricted source

      ## Decisions

      - Use fixed versions: Exports read immutable versions

      ## Open Questions

      - Open parser fidelity: PDF parser quality needs validation
      "
    `);
  });

  it('renders only a requested node subtree', () => {
    const markdown = createMarkdownExport(versionState, {
      scope: { type: 'node_subtree', rootNodeId: 'decision' },
      template: 'general_ai',
      canViewSourceRef: () => true,
    });

    expect(markdown).toContain('### Use fixed versions');
    expect(markdown).not.toContain('### Open parser fidelity');
    expect(markdown).not.toContain('### Outside subtree');
  });

  it('excludes source refs that are not authorized', () => {
    const markdown = createMarkdownExport(versionState, {
      scope: { type: 'version', versionId: 'version-1' },
      template: 'coding_agent',
      canViewSourceRef: (sourceRef) => sourceRef.id !== 'source-ref-secret',
    });

    expect(markdown).toContain('source-ref-1');
    expect(markdown).not.toContain('source-ref-secret');
    expect(markdown).toContain('> Template: coding_agent');
  });
});
