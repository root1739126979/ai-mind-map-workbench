CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "mind_map_id" UUID NOT NULL,
    "original_file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "storage_uri" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'uploading',
    "error_message" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "document_chunks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "document_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "title_path" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "content" TEXT NOT NULL,
    "location" JSONB NOT NULL DEFAULT '{}',
    "content_hash" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "document_chunks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "source_refs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "mind_map_id" UUID NOT NULL,
    "node_id" UUID NOT NULL,
    "document_chunk_id" UUID NOT NULL,
    "chat_message_id" UUID,
    "source_node_id" UUID,
    "quote_range" JSONB NOT NULL DEFAULT '{}',
    "ref_type" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "source_refs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "mind_map_id" UUID,
    "event_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "vector_index_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "mind_map_id" UUID,
    "subject_type" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "vector" JSONB NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "vector_index_entries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "documents_mind_map_id_idx" ON "documents"("mind_map_id");
CREATE INDEX "documents_content_hash_idx" ON "documents"("content_hash");
CREATE INDEX "documents_status_idx" ON "documents"("status");
CREATE INDEX "documents_deleted_at_idx" ON "documents"("deleted_at");

CREATE UNIQUE INDEX "document_chunks_document_id_sequence_key" ON "document_chunks"("document_id", "sequence");
CREATE INDEX "document_chunks_document_id_idx" ON "document_chunks"("document_id");
CREATE INDEX "document_chunks_content_hash_idx" ON "document_chunks"("content_hash");
CREATE INDEX "document_chunks_deleted_at_idx" ON "document_chunks"("deleted_at");

CREATE INDEX "source_refs_mind_map_id_idx" ON "source_refs"("mind_map_id");
CREATE INDEX "source_refs_node_id_idx" ON "source_refs"("node_id");
CREATE INDEX "source_refs_document_chunk_id_idx" ON "source_refs"("document_chunk_id");
CREATE INDEX "source_refs_chat_message_id_idx" ON "source_refs"("chat_message_id");
CREATE INDEX "source_refs_deleted_at_idx" ON "source_refs"("deleted_at");

CREATE INDEX "outbox_events_mind_map_id_idx" ON "outbox_events"("mind_map_id");
CREATE INDEX "outbox_events_event_type_idx" ON "outbox_events"("event_type");
CREATE INDEX "outbox_events_status_idx" ON "outbox_events"("status");
CREATE INDEX "outbox_events_deleted_at_idx" ON "outbox_events"("deleted_at");

CREATE UNIQUE INDEX "vector_index_entries_subject_type_subject_id_key" ON "vector_index_entries"("subject_type", "subject_id");
CREATE INDEX "vector_index_entries_mind_map_id_idx" ON "vector_index_entries"("mind_map_id");
CREATE INDEX "vector_index_entries_subject_type_idx" ON "vector_index_entries"("subject_type");
CREATE INDEX "vector_index_entries_deleted_at_idx" ON "vector_index_entries"("deleted_at");

ALTER TABLE "documents" ADD CONSTRAINT "documents_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "source_refs" ADD CONSTRAINT "source_refs_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "source_refs" ADD CONSTRAINT "source_refs_mind_map_id_node_id_fkey" FOREIGN KEY ("mind_map_id", "node_id") REFERENCES "nodes"("mind_map_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "source_refs" ADD CONSTRAINT "source_refs_document_chunk_id_fkey" FOREIGN KEY ("document_chunk_id") REFERENCES "document_chunks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "source_refs" ADD CONSTRAINT "source_refs_chat_message_id_fkey" FOREIGN KEY ("chat_message_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "vector_index_entries" ADD CONSTRAINT "vector_index_entries_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
