export type ContextItemKind =
  | 'current_node'
  | 'parent_chain'
  | 'context_edge_high'
  | 'child_summary'
  | 'source_ref'
  | 'context_edge_low'
  | 'semantic_candidate';

export interface BuildContextPackageInput {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly versionId: string;
  readonly nodeId: string;
  readonly agentId: string;
  readonly tokenBudget: number;
}

export interface ContextNodeSummary {
  readonly id: string;
  readonly title: string;
  readonly summary?: string | null;
  readonly body?: string | null;
}

export interface ContextEdgeSummary {
  readonly id: string;
  readonly targetNodeId: string;
  readonly label: string;
  readonly summary: string;
  readonly priority: 'high' | 'low';
}

export interface SourceRefSummary {
  readonly id: string;
  readonly title: string;
  readonly excerpt: string;
}

export interface ContextBuilderRepository {
  readonly getCurrentNode: (input: BuildContextPackageInput) => Promise<ContextNodeSummary>;
  readonly getParentChain: (input: BuildContextPackageInput) => Promise<readonly ContextNodeSummary[]>;
  readonly getDirectChildren: (input: BuildContextPackageInput) => Promise<readonly ContextNodeSummary[]>;
  readonly getContextEdges: (input: BuildContextPackageInput) => Promise<readonly ContextEdgeSummary[]>;
  readonly getSourceRefs: (input: BuildContextPackageInput) => Promise<readonly SourceRefSummary[]>;
}

export interface ContextPackageItem {
  readonly kind: ContextItemKind;
  readonly title: string;
  readonly content: string;
  readonly estimatedTokens: number;
}

export interface ContextPackage {
  readonly mindMapId: string;
  readonly branchId: string;
  readonly versionId: string;
  readonly nodeId: string;
  readonly agentId: string;
  readonly tokenBudget: number;
  readonly estimatedTokens: number;
  readonly items: readonly ContextPackageItem[];
  readonly excludedKinds: readonly string[];
}

export async function buildContextPackage(
  input: BuildContextPackageInput,
  repository: ContextBuilderRepository,
): Promise<ContextPackage> {
  const [currentNode, parentChain, directChildren, contextEdges, sourceRefs] = await Promise.all([
    repository.getCurrentNode(input),
    repository.getParentChain(input),
    repository.getDirectChildren(input),
    repository.getContextEdges(input),
    repository.getSourceRefs(input),
  ]);

  const candidateItems: ContextPackageItem[] = [
    createItem('current_node', currentNode.title, [currentNode.summary, currentNode.body].filter(Boolean).join('\n')),
    createItem('parent_chain', 'Parent chain', parentChain.map(formatNodeSummary).join('\n')),
    ...contextEdges
      .filter((edge) => edge.priority === 'high')
      .map((edge) => createItem('context_edge_high', edge.label, edge.summary)),
    createItem('child_summary', 'Direct children', directChildren.map(formatNodeSummary).join('\n')),
    createItem('source_ref', 'Source references', sourceRefs.map((sourceRef) => `${sourceRef.title}: ${sourceRef.excerpt}`).join('\n')),
    ...contextEdges
      .filter((edge) => edge.priority === 'low')
      .map((edge) => createItem('context_edge_low', edge.label, edge.summary)),
  ].filter((item) => item.content.length > 0);

  const items: ContextPackageItem[] = [];
  let estimatedTokens = 0;

  for (const item of candidateItems) {
    const remainingTokens = input.tokenBudget - estimatedTokens;
    if (remainingTokens <= 0) {
      break;
    }

    const itemToAdd =
      item.estimatedTokens <= remainingTokens || isOptionalLowPriority(item.kind)
        ? item
        : truncateItemToBudget(item, remainingTokens);

    if (itemToAdd.estimatedTokens > remainingTokens) {
      continue;
    }
    items.push(itemToAdd);
    estimatedTokens += itemToAdd.estimatedTokens;
  }

  return {
    mindMapId: input.mindMapId,
    branchId: input.branchId,
    versionId: input.versionId,
    nodeId: input.nodeId,
    agentId: input.agentId,
    tokenBudget: input.tokenBudget,
    estimatedTokens,
    items,
    excludedKinds: ['other_node_full_chat_history', 'unconfirmed_candidate_changes', 'unrelated_document_full_text'],
  };
}

function createItem(kind: ContextItemKind, title: string, content: string): ContextPackageItem {
  return {
    kind,
    title,
    content,
    estimatedTokens: estimateTokens(content),
  };
}

function truncateItemToBudget(item: ContextPackageItem, tokenBudget: number): ContextPackageItem {
  const contentBudget = Math.max(1, tokenBudget * 4);
  const content = item.content.slice(0, contentBudget);
  return createItem(item.kind, item.title, content);
}

function isOptionalLowPriority(kind: ContextItemKind): boolean {
  return kind === 'context_edge_low' || kind === 'semantic_candidate';
}

function formatNodeSummary(node: ContextNodeSummary): string {
  return `${node.title}: ${node.summary ?? ''}`.trim();
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.trim().length / 4));
}
