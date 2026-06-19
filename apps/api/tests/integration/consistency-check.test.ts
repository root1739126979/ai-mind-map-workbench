import { describe, expect, it } from 'vitest';

import { runConsistencyCheck, type ConsistencyCheckRepository } from '../../src/modules/consistency-check/index.js';

function createRepository(): ConsistencyCheckRepository {
  return {
    async listBranches() {
      return [
        { id: 'branch-missing-version', mindMapId: 'mind-map-1', currentVersionId: 'missing-version' },
        { id: 'branch-wrong-map', mindMapId: 'mind-map-1', currentVersionId: 'version-wrong-map' },
      ];
    },
    async getVersion(versionId) {
      if (versionId === 'version-wrong-map') {
        return { id: 'version-wrong-map', mindMapId: 'other-map', branchId: 'branch-wrong-map' };
      }
      return null;
    },
    async listVersionTreeEdges() {
      return [
        { versionId: 'version-cycle', parentNodeId: 'node-a', childNodeId: 'node-b' },
        { versionId: 'version-cycle', parentNodeId: 'node-b', childNodeId: 'node-a' },
      ];
    },
    async listSourceRefs() {
      return [{ id: 'source-ref-missing', nodeId: 'node-a', documentChunkId: 'missing-chunk', affectsGraphRead: false }];
    },
    async documentChunkExists(documentChunkId) {
      return documentChunkId !== 'missing-chunk';
    },
    async listAppliedCandidateChangeSets() {
      return [{ id: 'candidate-1', changeLogId: null }];
    },
    async changeLogExists() {
      return false;
    },
    async listVectorIndexEntries() {
      return [{ id: 'vector-1', subjectType: 'document_chunk', subjectId: 'missing-chunk' }];
    },
    async vectorSubjectExists() {
      return false;
    },
    async listExportRecords() {
      return [
        {
          id: 'export-missing-file',
          storageUri: 'file:///missing.md',
          inlineContent: null,
          contentHash: 'hash-expected',
        },
        {
          id: 'export-hash-mismatch',
          storageUri: null,
          inlineContent: '# Export',
          contentHash: 'not-the-real-hash',
        },
      ];
    },
    async exportFileStatus(exportRecord) {
      return exportRecord.id === 'export-missing-file' ? { exists: false } : { exists: true, contentHash: 'actual-hash' };
    },
  };
}

describe('consistency check task', () => {
  it('reports version pointers, graph structure, refs, logs, vectors, and exports', async () => {
    const report = await runConsistencyCheck(createRepository());

    expect(report.findings).toEqual([
      {
        severity: 'critical',
        objectType: 'Branch',
        objectId: 'branch-missing-version',
        reason: 'Branch.currentVersionId points to a missing Version.',
        suggestedAction: 'Restore the missing Version or repoint the Branch to a valid fixed Version.',
      },
      {
        severity: 'critical',
        objectType: 'Version',
        objectId: 'version-wrong-map',
        reason: 'Version does not belong to the Branch mind map.',
        suggestedAction: 'Repair branch/version lineage before allowing writes.',
      },
      {
        severity: 'critical',
        objectType: 'TreeEdge',
        objectId: 'version-cycle',
        reason: 'TreeEdge relationships contain a cycle.',
        suggestedAction: 'Restore a valid Snapshot or remove the cyclic edge set for this Version.',
      },
      {
        severity: 'warning',
        objectType: 'SourceRef',
        objectId: 'source-ref-missing',
        reason: 'SourceRef points to a missing DocumentChunk.',
        suggestedAction: 'Restore the DocumentChunk or remove the stale SourceRef.',
      },
      {
        severity: 'critical',
        objectType: 'CandidateChangeSet',
        objectId: 'candidate-1',
        reason: 'Applied CandidateChangeSet has no ChangeLog.',
        suggestedAction: 'Restore the ChangeLog or mark the candidate for manual reconciliation.',
      },
      {
        severity: 'warning',
        objectType: 'VectorIndexEntry',
        objectId: 'vector-1',
        reason: 'VectorIndexEntry cannot be verified against PostgreSQL facts.',
        suggestedAction: 'Rebuild the vector index from PostgreSQL facts.',
      },
      {
        severity: 'critical',
        objectType: 'ExportRecord',
        objectId: 'export-missing-file',
        reason: 'ExportRecord storage file is missing.',
        suggestedAction: 'Restore the export file or regenerate a new fixed export record.',
      },
      {
        severity: 'warning',
        objectType: 'ExportRecord',
        objectId: 'export-hash-mismatch',
        reason: 'ExportRecord content hash does not match stored content.',
        suggestedAction: 'Restore the correct export content or regenerate a new export record.',
      },
    ]);
  });
});
