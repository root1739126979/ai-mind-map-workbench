import type { ExportTemplate } from './export-record.js';
import type { VersionState, VersionStateNode, VersionStateSourceRef } from '../versions/index.js';

export type ExportScope =
  | { readonly type: 'mind_map' }
  | { readonly type: 'version'; readonly versionId: string }
  | { readonly type: 'node_subtree'; readonly rootNodeId: string };

export interface MarkdownExportOptions {
  readonly scope: ExportScope;
  readonly template: ExportTemplate;
  readonly canViewSourceRef?: (sourceRef: VersionStateSourceRef) => boolean;
}

export function createMarkdownExport(versionState: VersionState, options: MarkdownExportOptions): string {
  const selectedNodeIds = selectNodeIds(versionState, options.scope);
  const nodes = versionState.nodes.filter((node) => selectedNodeIds.has(node.id));
  const treeEdges = versionState.treeEdges.filter(
    (edge) => selectedNodeIds.has(edge.childNodeId) && (edge.parentNodeId === null || selectedNodeIds.has(edge.parentNodeId)),
  );
  const contextEdges = versionState.contextEdges.filter(
    (edge) => selectedNodeIds.has(edge.fromNodeId) && selectedNodeIds.has(edge.toNodeId),
  );
  const sourceRefs = versionState.sourceRefs.filter(
    (sourceRef) => selectedNodeIds.has(sourceRef.nodeId) && (options.canViewSourceRef?.(sourceRef) ?? true),
  );
  const title = nodes[0]?.title ?? 'Mind Map Export';
  const lines: string[] = [
    `# ${title}`,
    '',
    `> Mind map: ${versionState.mindMapId}`,
    `> Version: ${versionState.versionId}`,
    `> Snapshot: ${versionState.snapshotHash ?? 'none'}`,
    `> Template: ${options.template}`,
    '',
    '## Main Tree',
    '',
    ...renderTree(nodes, treeEdges),
    '',
    '## Nodes',
    '',
    ...nodes.flatMap(renderNode),
    '## Context Edges',
    '',
    ...renderContextEdges(contextEdges),
    '',
    '## Source References',
    '',
    ...renderSourceRefs(sourceRefs),
    '',
    '## Decisions',
    '',
    ...renderTaggedNodes(nodes, 'decision'),
    '',
    '## Open Questions',
    '',
    ...renderTaggedNodes(nodes, 'open-question'),
  ];

  return `${lines.join('\n').trimEnd()}\n`;
}

function selectNodeIds(versionState: VersionState, scope: ExportScope): Set<string> {
  if (scope.type !== 'node_subtree') {
    return new Set(versionState.nodes.map((node) => node.id));
  }

  const selected = new Set<string>([scope.rootNodeId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of versionState.treeEdges) {
      if (edge.parentNodeId !== null && selected.has(edge.parentNodeId) && !selected.has(edge.childNodeId)) {
        selected.add(edge.childNodeId);
        changed = true;
      }
    }
  }

  return selected;
}

function renderTree(nodes: readonly VersionStateNode[], treeEdges: VersionState['treeEdges']): string[] {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const childEdgesByParent = new Map<string | null, VersionState['treeEdges']>();
  for (const edge of treeEdges) {
    const siblings = childEdgesByParent.get(edge.parentNodeId) ?? [];
    childEdgesByParent.set(edge.parentNodeId, [...siblings, edge]);
  }

  const childNodeIds = new Set(treeEdges.map((edge) => edge.childNodeId));
  const rendered: string[] = [];
  const rootNodeIds = nodes.filter((node) => !childNodeIds.has(node.id) || treeEdges.some((edge) => edge.parentNodeId === null && edge.childNodeId === node.id)).map((node) => node.id);
  for (const rootNodeId of rootNodeIds) {
    renderTreeNode(rootNodeId, 0, nodeById, childEdgesByParent, rendered);
  }
  return rendered.length > 0 ? rendered : ['- No nodes'];
}

function renderTreeNode(
  nodeId: string,
  depth: number,
  nodeById: Map<string, VersionStateNode>,
  childEdgesByParent: Map<string | null, VersionState['treeEdges']>,
  rendered: string[],
): void {
  const node = nodeById.get(nodeId);
  if (!node) {
    return;
  }

  rendered.push(`${'  '.repeat(depth)}- ${node.title} (${node.id})`);
  for (const edge of [...(childEdgesByParent.get(node.id) ?? [])].sort(compareEdgeOrder)) {
    renderTreeNode(edge.childNodeId, depth + 1, nodeById, childEdgesByParent, rendered);
  }
}

function compareEdgeOrder(left: { readonly sortOrder: number }, right: { readonly sortOrder: number }): number {
  return left.sortOrder - right.sortOrder;
}

function renderNode(node: VersionStateNode): string[] {
  const lines = [`### ${node.title}`, '', `ID: ${node.id}`];
  if (node.tags && node.tags.length > 0) {
    lines.push(`Tags: ${node.tags.join(', ')}`);
  }
  if (node.summary) {
    lines.push(`Summary: ${node.summary}`);
  }
  if (node.aiSummary) {
    lines.push(`AI Summary: ${node.aiSummary}`);
  }
  if (node.body) {
    lines.push('', node.body);
  }
  lines.push('');
  return lines;
}

function renderContextEdges(contextEdges: VersionState['contextEdges']): string[] {
  if (contextEdges.length === 0) {
    return ['- None'];
  }

  return contextEdges.map((edge) => {
    const weight = edge.weight === undefined ? '' : ` (${edge.weight})`;
    return `- ${edge.fromNodeId} --${edge.relation}${weight}--> ${edge.toNodeId}`;
  });
}

function renderSourceRefs(sourceRefs: readonly VersionStateSourceRef[]): string[] {
  if (sourceRefs.length === 0) {
    return ['- None'];
  }

  return sourceRefs.map((sourceRef) => {
    const confidence = sourceRef.confidence === undefined ? '' : `, confidence ${sourceRef.confidence}`;
    const reason = sourceRef.reason ? ` ${sourceRef.reason}` : '';
    return `- ${sourceRef.id}: node ${sourceRef.nodeId} -> chunk ${sourceRef.documentChunkId} [${sourceRef.refType}${confidence}]${reason}`;
  });
}

function renderTaggedNodes(nodes: readonly VersionStateNode[], tag: string): string[] {
  const taggedNodes = nodes.filter((node) => node.tags?.includes(tag));
  if (taggedNodes.length === 0) {
    return ['- None'];
  }

  return taggedNodes.map((node) => `- ${node.title}: ${node.summary ?? node.body ?? node.id}`);
}
