# Backup And Restore Boundary

Phase 5 treats PostgreSQL facts, immutable snapshots, external file metadata, fixed export records, and fixed share links as the durable recovery boundary. Vector indexes and task/cache derivatives are rebuildable.

## Must Back Up

- PostgreSQL application database, including `MindMap`, `Branch`, `Version`, `Node`, `TreeEdge`, `ChangeLog`, `Snapshot`, `Document`, `DocumentChunk`, `SourceRef`, `ExportRecord`, `ShareLink`, `OutboxEvent`, and `VectorIndexEntry` metadata.
- Prisma schema and every migration under `apps/api/prisma/migrations/` so a restore can verify schema history before serving traffic.
- Snapshot payloads because fixed version reads and exports rely on stable historical graph state.
- External original files referenced by `Document.storageUri` and any export files referenced by `ExportRecord.storageUri`.
- Inline export content stored in `ExportRecord.inlineContent` through the PostgreSQL backup.
- Share link records, token hashes, expiry/revocation state, and password hashes.
- cc-switch configuration and provider/runtime configuration needed to restore agent routing after business data is readable.
- Environment variable templates and secret inventory names, without committing production secret values.

## Rebuildable

- Vector indexes for semantic search; they must be verified against PostgreSQL facts and can be regenerated from documents, chunks, nodes, and source refs.
- Embedding outbox derived status, except pending durable work records that still matter operationally.
- API caches, generated previews, temporary task-log search indexes, and local development artifacts.
- Runtime process state for agents and managed CLI work that has not been committed into official graph facts.

## Restore Sequence

1. Stop write traffic and restore PostgreSQL from the selected backup.
2. Verify Prisma migration history and run `prisma validate` against the restored schema.
3. Check `Snapshot` coverage for fixed versions that have exported or shared artifacts.
4. Check external original files for every non-deleted `Document.storageUri`.
5. Restore export files for every non-deleted `ExportRecord.storageUri`; verify `contentHash` for file-backed and inline exports.
6. Restore ShareLink records only after their fixed `versionId` or `exportRecordId` target is readable.
7. Restore cc-switch configuration and runtime environment templates.
8. Rebuild vector indexes from PostgreSQL facts; never treat restored vectors as authoritative without fact verification.
9. Run the consistency check task and resolve critical findings before allowing writes.
10. Confirm the system can read a representative mind map, trace at least one `SourceRef`, and open a fixed export through a ShareLink.

## Minimum Recovered State

A restore is acceptable for Phase 5 when it provides:

- A readable mind map from fixed `Version` state.
- Traceable sources from `SourceRef` to `DocumentChunk` and external document metadata.
- Accessible fixed exports from `ExportRecord` inline content or restored storage files.
- Share links that remain read-only and point only to fixed `Version` or fixed `ExportRecord` targets.
- A clean or understood consistency-check report, with vector issues marked rebuildable rather than blocking PostgreSQL fact recovery.
