import { createShareLink, type ShareLink, type ShareLinkRepository } from '../share-links/index.js';
import type { VersionState, VersionStateNode, VersionStateTreeEdge } from '../versions/index.js';

export interface CreateBranchFromVersionInput {
  readonly mindMapId: string;
  readonly baseVersionId: string;
  readonly name: string;
}

export interface BranchRecord {
  readonly id: string;
  readonly mindMapId: string;
  readonly name: string;
  readonly currentVersionId: string;
}

export interface BranchCompareRepository {
  readonly createBranch: (input: CreateBranchFromVersionInput) => Promise<BranchRecord>;
}

export interface VersionDiffSummary {
  readonly nodes: {
    readonly added: readonly { readonly nodeId: string; readonly title: string }[];
    readonly updated: readonly { readonly nodeId: string; readonly beforeTitle: string; readonly afterTitle: string }[];
    readonly deleted: readonly { readonly nodeId: string; readonly title: string }[];
  };
  readonly edges: {
    readonly added: readonly { readonly parentNodeId: string | null; readonly childNodeId: string }[];
    readonly deleted: readonly { readonly parentNodeId: string | null; readonly childNodeId: string }[];
  };
}

export async function createBranchFromVersion(
  input: CreateBranchFromVersionInput,
  repository: BranchCompareRepository,
): Promise<BranchRecord> {
  return repository.createBranch(input);
}

export function compareVersionStates(before: VersionState, after: VersionState): VersionDiffSummary {
  const beforeNodes = new Map(before.nodes.map((node) => [node.id, node]));
  const afterNodes = new Map(after.nodes.map((node) => [node.id, node]));

  return {
    nodes: {
      added: after.nodes.filter((node) => !beforeNodes.has(node.id)).map((node) => nodeSummary(node)),
      updated: after.nodes
        .filter((node) => beforeNodes.has(node.id) && hasNodeChanged(beforeNodes.get(node.id), node))
        .map((node) => ({ nodeId: node.id, beforeTitle: beforeNodes.get(node.id)?.title ?? '', afterTitle: node.title })),
      deleted: before.nodes.filter((node) => !afterNodes.has(node.id)).map((node) => nodeSummary(node)),
    },
    edges: {
      added: after.treeEdges.filter((edge) => !hasEdge(before.treeEdges, edge)).map(edgeSummary),
      deleted: before.treeEdges.filter((edge) => !hasEdge(after.treeEdges, edge)).map(edgeSummary),
    },
  };
}

export async function createShareLinkForFixedVersion(
  input: { readonly tokenHash: string; readonly mindMapId: string; readonly versionId: string },
  repository: ShareLinkRepository,
): Promise<ShareLink> {
  return createShareLink(
    {
      tokenHash: input.tokenHash,
      mindMapId: input.mindMapId,
      versionId: input.versionId,
      exportRecordId: null,
      scopePayload: { type: 'version', versionId: input.versionId },
    },
    repository,
  );
}

function nodeSummary(node: VersionStateNode): { readonly nodeId: string; readonly title: string } {
  return { nodeId: node.id, title: node.title };
}

function hasNodeChanged(before: VersionStateNode | undefined, after: VersionStateNode): boolean {
  if (!before) {
    return false;
  }
  return before.title !== after.title || before.summary !== after.summary || before.body !== after.body || before.aiSummary !== after.aiSummary;
}

function edgeSummary(edge: VersionStateTreeEdge): { readonly parentNodeId: string | null; readonly childNodeId: string } {
  return { parentNodeId: edge.parentNodeId, childNodeId: edge.childNodeId };
}

function hasEdge(edges: readonly VersionStateTreeEdge[], target: VersionStateTreeEdge): boolean {
  return edges.some((edge) => edge.parentNodeId === target.parentNodeId && edge.childNodeId === target.childNodeId);
}
