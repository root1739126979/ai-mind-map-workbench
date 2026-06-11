import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const NODE_COUNT = 1000;
const BRANCHING_FACTOR = 4;
const OUTPUT_PATH = resolve(
  'docs/superpowers/validation/fixtures/mind-map-1000-nodes.json',
);

function createNode(index) {
  const parentIndex = index === 0 ? null : Math.floor((index - 1) / BRANCHING_FACTOR);
  const depth = index === 0 ? 0 : Math.floor(Math.log(index * (BRANCHING_FACTOR - 1) + 1) / Math.log(BRANCHING_FACTOR));
  const siblingIndex = index === 0 ? 0 : (index - 1) % BRANCHING_FACTOR;
  const lane = index % 25;

  return {
    id: `node-${String(index).padStart(4, '0')}`,
    parentId: parentIndex === null ? null : `node-${String(parentIndex).padStart(4, '0')}`,
    title: index === 0 ? '1000 Node Mind Map Root' : `Topic ${index}`,
    summary: `Deterministic validation node ${index} at depth ${depth}.`,
    depth,
    order: siblingIndex,
    collapsed: depth >= 5 && siblingIndex === 3,
    tags: [`depth-${depth}`, index % 10 === 0 ? 'milestone' : 'normal'],
    position: {
      x: depth * 280,
      y: (lane - 12) * 76 + Math.floor(index / 25) * 18,
    },
  };
}

const startedAt = performance.now();
const nodes = Array.from({ length: NODE_COUNT }, (_, index) => createNode(index));
const edges = nodes
  .filter((node) => node.parentId !== null)
  .map((node) => ({
    id: `edge-${node.parentId}-${node.id}`,
    source: node.parentId,
    target: node.id,
  }));

const fixture = {
  schemaVersion: 1,
  kind: 'mind-map-rendering-validation-fixture',
  generatedAt: new Date(0).toISOString(),
  generator: 'scripts/generate-mind-map-fixture.mjs',
  layout: {
    strategy: 'deterministic-layered-tree',
    branchingFactor: BRANCHING_FACTOR,
    nodeWidthPx: 220,
    nodeHeightPx: 56,
  },
  metrics: {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    maxDepth: Math.max(...nodes.map((node) => node.depth)),
    initiallyCollapsedNodeCount: nodes.filter((node) => node.collapsed).length,
  },
  nodes,
  edges,
};

await mkdir(dirname(OUTPUT_PATH), { recursive: true });
await writeFile(OUTPUT_PATH, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
const { size } = await stat(OUTPUT_PATH);
const elapsedMs = performance.now() - startedAt;

console.log(
  JSON.stringify(
    {
      outputPath: OUTPUT_PATH,
      nodeCount: fixture.metrics.nodeCount,
      edgeCount: fixture.metrics.edgeCount,
      maxDepth: fixture.metrics.maxDepth,
      initiallyCollapsedNodeCount: fixture.metrics.initiallyCollapsedNodeCount,
      fileSizeBytes: size,
      generationTimeMs: Number(elapsedMs.toFixed(3)),
    },
    null,
    2,
  ),
);
