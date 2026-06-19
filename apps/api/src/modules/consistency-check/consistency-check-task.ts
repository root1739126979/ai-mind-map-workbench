export type ConsistencySeverity = 'critical' | 'warning';

export interface ConsistencyFinding {
  readonly severity: ConsistencySeverity;
  readonly objectType: string;
  readonly objectId: string;
  readonly reason: string;
  readonly suggestedAction: string;
}

export interface ConsistencyReport {
  readonly findings: readonly ConsistencyFinding[];
}

export interface ConsistencyBranchRecord {
  readonly id: string;
  readonly mindMapId: string;
  readonly currentVersionId: string | null;
}

export interface ConsistencyVersionRecord {
  readonly id: string;
  readonly mindMapId: string;
  readonly branchId: string;
}

export interface ConsistencyTreeEdgeRecord {
  readonly versionId: string;
  readonly parentNodeId: string | null;
  readonly childNodeId: string;
}

export interface ConsistencySourceRefRecord {
  readonly id: string;
  readonly nodeId: string;
  readonly documentChunkId: string;
  readonly affectsGraphRead: boolean;
}

export interface ConsistencyCandidateRecord {
  readonly id: string;
  readonly changeLogId: string | null;
}

export interface ConsistencyVectorRecord {
  readonly id: string;
  readonly subjectType: string;
  readonly subjectId: string;
}

export interface ConsistencyExportRecord {
  readonly id: string;
  readonly storageUri: string | null | undefined;
  readonly inlineContent: string | null | undefined;
  readonly contentHash: string;
}

export interface ExportFileStatus {
  readonly exists: boolean;
  readonly contentHash?: string;
}

export interface ConsistencyCheckRepository {
  readonly listBranches: () => Promise<readonly ConsistencyBranchRecord[]>;
  readonly getVersion: (versionId: string) => Promise<ConsistencyVersionRecord | null>;
  readonly listVersionTreeEdges: () => Promise<readonly ConsistencyTreeEdgeRecord[]>;
  readonly listSourceRefs: () => Promise<readonly ConsistencySourceRefRecord[]>;
  readonly documentChunkExists: (documentChunkId: string) => Promise<boolean>;
  readonly listAppliedCandidateChangeSets: () => Promise<readonly ConsistencyCandidateRecord[]>;
  readonly changeLogExists: (changeLogId: string) => Promise<boolean>;
  readonly listVectorIndexEntries: () => Promise<readonly ConsistencyVectorRecord[]>;
  readonly vectorSubjectExists: (entry: ConsistencyVectorRecord) => Promise<boolean>;
  readonly listExportRecords: () => Promise<readonly ConsistencyExportRecord[]>;
  readonly exportFileStatus: (exportRecord: ConsistencyExportRecord) => Promise<ExportFileStatus>;
}

export async function runConsistencyCheck(repository: ConsistencyCheckRepository): Promise<ConsistencyReport> {
  const findings: ConsistencyFinding[] = [];
  await checkBranches(repository, findings);
  await checkTreeCycles(repository, findings);
  await checkSourceRefs(repository, findings);
  await checkCandidateChangeSets(repository, findings);
  await checkVectorEntries(repository, findings);
  await checkExportRecords(repository, findings);
  return { findings };
}

async function checkBranches(repository: ConsistencyCheckRepository, findings: ConsistencyFinding[]): Promise<void> {
  for (const branch of await repository.listBranches()) {
    if (!branch.currentVersionId) {
      continue;
    }
    const version = await repository.getVersion(branch.currentVersionId);
    if (!version) {
      findings.push({
        severity: 'critical',
        objectType: 'Branch',
        objectId: branch.id,
        reason: 'Branch.currentVersionId points to a missing Version.',
        suggestedAction: 'Restore the missing Version or repoint the Branch to a valid fixed Version.',
      });
      continue;
    }
    if (version.mindMapId !== branch.mindMapId) {
      findings.push({
        severity: 'critical',
        objectType: 'Version',
        objectId: version.id,
        reason: 'Version does not belong to the Branch mind map.',
        suggestedAction: 'Repair branch/version lineage before allowing writes.',
      });
    }
  }
}

async function checkTreeCycles(repository: ConsistencyCheckRepository, findings: ConsistencyFinding[]): Promise<void> {
  const edgesByVersion = new Map<string, ConsistencyTreeEdgeRecord[]>();
  for (const edge of await repository.listVersionTreeEdges()) {
    edgesByVersion.set(edge.versionId, [...(edgesByVersion.get(edge.versionId) ?? []), edge]);
  }

  for (const [versionId, edges] of Array.from(edgesByVersion.entries())) {
    if (hasCycle(edges)) {
      findings.push({
        severity: 'critical',
        objectType: 'TreeEdge',
        objectId: versionId,
        reason: 'TreeEdge relationships contain a cycle.',
        suggestedAction: 'Restore a valid Snapshot or remove the cyclic edge set for this Version.',
      });
    }
  }
}

async function checkSourceRefs(repository: ConsistencyCheckRepository, findings: ConsistencyFinding[]): Promise<void> {
  for (const sourceRef of await repository.listSourceRefs()) {
    if (!(await repository.documentChunkExists(sourceRef.documentChunkId))) {
      findings.push({
        severity: sourceRef.affectsGraphRead ? 'critical' : 'warning',
        objectType: 'SourceRef',
        objectId: sourceRef.id,
        reason: 'SourceRef points to a missing DocumentChunk.',
        suggestedAction: 'Restore the DocumentChunk or remove the stale SourceRef.',
      });
    }
  }
}

async function checkCandidateChangeSets(repository: ConsistencyCheckRepository, findings: ConsistencyFinding[]): Promise<void> {
  for (const candidate of await repository.listAppliedCandidateChangeSets()) {
    if (!candidate.changeLogId || !(await repository.changeLogExists(candidate.changeLogId))) {
      findings.push({
        severity: 'critical',
        objectType: 'CandidateChangeSet',
        objectId: candidate.id,
        reason: 'Applied CandidateChangeSet has no ChangeLog.',
        suggestedAction: 'Restore the ChangeLog or mark the candidate for manual reconciliation.',
      });
    }
  }
}

async function checkVectorEntries(repository: ConsistencyCheckRepository, findings: ConsistencyFinding[]): Promise<void> {
  for (const entry of await repository.listVectorIndexEntries()) {
    if (!(await repository.vectorSubjectExists(entry))) {
      findings.push({
        severity: 'warning',
        objectType: 'VectorIndexEntry',
        objectId: entry.id,
        reason: 'VectorIndexEntry cannot be verified against PostgreSQL facts.',
        suggestedAction: 'Rebuild the vector index from PostgreSQL facts.',
      });
    }
  }
}

async function checkExportRecords(repository: ConsistencyCheckRepository, findings: ConsistencyFinding[]): Promise<void> {
  for (const exportRecord of await repository.listExportRecords()) {
    const fileStatus = await repository.exportFileStatus(exportRecord);
    if (!fileStatus.exists) {
      findings.push({
        severity: 'critical',
        objectType: 'ExportRecord',
        objectId: exportRecord.id,
        reason: 'ExportRecord storage file is missing.',
        suggestedAction: 'Restore the export file or regenerate a new fixed export record.',
      });
      continue;
    }

    if (fileStatus.contentHash !== undefined && fileStatus.contentHash !== exportRecord.contentHash) {
      findings.push({
        severity: 'warning',
        objectType: 'ExportRecord',
        objectId: exportRecord.id,
        reason: 'ExportRecord content hash does not match stored content.',
        suggestedAction: 'Restore the correct export content or regenerate a new export record.',
      });
    }
  }
}

function hasCycle(edges: readonly ConsistencyTreeEdgeRecord[]): boolean {
  const childrenByParent = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.parentNodeId === null) {
      continue;
    }
    childrenByParent.set(edge.parentNodeId, [...(childrenByParent.get(edge.parentNodeId) ?? []), edge.childNodeId]);
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const nodes = new Set(edges.flatMap((edge) => [edge.parentNodeId, edge.childNodeId]).filter((nodeId): nodeId is string => nodeId !== null));

  function visit(nodeId: string): boolean {
    if (visiting.has(nodeId)) {
      return true;
    }
    if (visited.has(nodeId)) {
      return false;
    }
    visiting.add(nodeId);
    for (const childId of childrenByParent.get(nodeId) ?? []) {
      if (visit(childId)) {
        return true;
      }
    }
    visiting.delete(nodeId);
    visited.add(nodeId);
    return false;
  }

  return Array.from(nodes).some((nodeId) => visit(nodeId));
}
