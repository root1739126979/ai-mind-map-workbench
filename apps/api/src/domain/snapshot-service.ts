import { createHash } from 'node:crypto';

export interface GraphSnapshotState {
  readonly nodes: readonly Record<string, unknown>[];
  readonly treeEdges: readonly Record<string, unknown>[];
  readonly metadata: Record<string, unknown>;
}

export interface SaveSnapshotInput {
  readonly versionId: string;
  readonly contentHash: string;
  readonly serializedGraphState: string;
}

export interface StoredSnapshotRecord extends SaveSnapshotInput {
  readonly snapshotId: string;
}

export interface SnapshotRepository {
  readonly saveSnapshot: (input: SaveSnapshotInput) => Promise<{ readonly snapshotId: string }>;
  readonly getSnapshot: (input: { readonly versionId: string }) => Promise<StoredSnapshotRecord | null>;
}

export interface CreateSnapshotResult {
  readonly snapshotId: string;
  readonly contentHash: string;
}

export interface ReadSnapshotResult {
  readonly snapshotId: string;
  readonly versionId: string;
  readonly contentHash: string;
  readonly graphState: GraphSnapshotState;
}

export async function createSnapshot(
  versionId: string,
  graphState: GraphSnapshotState,
  repository: SnapshotRepository,
): Promise<CreateSnapshotResult> {
  const serializedGraphState = stableStringifySnapshot(graphState);
  const contentHash = createHash('sha256').update(serializedGraphState).digest('hex');
  const snapshot = await repository.saveSnapshot({
    versionId,
    contentHash,
    serializedGraphState,
  });

  return {
    snapshotId: snapshot.snapshotId,
    contentHash,
  };
}

export async function readSnapshot(
  versionId: string,
  repository: SnapshotRepository,
): Promise<ReadSnapshotResult | null> {
  const snapshot = await repository.getSnapshot({ versionId });
  if (!snapshot) {
    return null;
  }

  return {
    snapshotId: snapshot.snapshotId,
    versionId: snapshot.versionId,
    contentHash: snapshot.contentHash,
    graphState: JSON.parse(snapshot.serializedGraphState) as GraphSnapshotState,
  };
}

export function stableStringifySnapshot(graphState: GraphSnapshotState): string {
  return JSON.stringify(sortValue(graphState));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortValue(item));
  }

  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
        .map(([key, nestedValue]) => [key, sortValue(nestedValue)]),
    );
  }

  return value;
}
