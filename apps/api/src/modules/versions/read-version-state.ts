export interface VersionStateNode {
  readonly id: string;
  readonly title: string;
  readonly summary?: string;
  readonly body?: string;
  readonly aiSummary?: string;
  readonly status?: string;
  readonly tags?: readonly string[];
  readonly [key: string]: unknown;
}

export interface VersionStateTreeEdge {
  readonly id?: string;
  readonly parentNodeId: string | null;
  readonly childNodeId: string;
  readonly sortOrder: number;
  readonly [key: string]: unknown;
}

export interface VersionStateContextEdge {
  readonly id: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly relation: string;
  readonly weight?: number;
  readonly [key: string]: unknown;
}

export interface VersionStateSourceRef {
  readonly id: string;
  readonly nodeId: string;
  readonly documentChunkId: string;
  readonly refType: string;
  readonly confidence?: number;
  readonly reason?: string;
  readonly [key: string]: unknown;
}

export interface VersionState {
  readonly mindMapId: string;
  readonly versionId: string;
  readonly nodes: readonly VersionStateNode[];
  readonly treeEdges: readonly VersionStateTreeEdge[];
  readonly contextEdges: readonly VersionStateContextEdge[];
  readonly sourceRefs: readonly VersionStateSourceRef[];
  readonly snapshotHash: string | null;
}

export interface VersionSnapshotRecord {
  readonly mindMapId: string;
  readonly versionId: string;
  readonly snapshotHash: string;
  readonly graphState: {
    readonly nodes?: readonly VersionStateNode[];
    readonly treeEdges?: readonly VersionStateTreeEdge[];
    readonly contextEdges?: readonly VersionStateContextEdge[];
    readonly sourceRefs?: readonly VersionStateSourceRef[];
  };
}

export interface ReadVersionStateInput {
  readonly versionId: string;
}

export interface VersionStateRepository {
  readonly getVersionSnapshot: (input: ReadVersionStateInput) => Promise<VersionSnapshotRecord | null>;
  readonly rebuildVersionState: (input: ReadVersionStateInput) => Promise<VersionState>;
}

export async function readVersionState(input: ReadVersionStateInput, repository: VersionStateRepository): Promise<VersionState> {
  const snapshot = await repository.getVersionSnapshot(input);
  if (!snapshot) {
    return repository.rebuildVersionState(input);
  }

  return {
    mindMapId: snapshot.mindMapId,
    versionId: snapshot.versionId,
    nodes: snapshot.graphState.nodes ?? [],
    treeEdges: snapshot.graphState.treeEdges ?? [],
    contextEdges: snapshot.graphState.contextEdges ?? [],
    sourceRefs: snapshot.graphState.sourceRefs ?? [],
    snapshotHash: snapshot.snapshotHash,
  };
}
