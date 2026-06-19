CREATE TABLE "export_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "mind_map_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "scope_type" TEXT NOT NULL,
    "scope_payload" JSONB NOT NULL,
    "template" TEXT NOT NULL,
    "content_hash" TEXT NOT NULL,
    "storage_uri" TEXT,
    "inline_content" TEXT,
    "created_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "export_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "export_records_content_location_check" CHECK ("storage_uri" IS NOT NULL OR "inline_content" IS NOT NULL)
);

CREATE INDEX "export_records_mind_map_id_idx" ON "export_records"("mind_map_id");
CREATE INDEX "export_records_version_id_idx" ON "export_records"("version_id");
CREATE INDEX "export_records_content_hash_idx" ON "export_records"("content_hash");
CREATE INDEX "export_records_deleted_at_idx" ON "export_records"("deleted_at");

ALTER TABLE "export_records" ADD CONSTRAINT "export_records_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "export_records" ADD CONSTRAINT "export_records_mind_map_id_version_id_fkey" FOREIGN KEY ("mind_map_id", "version_id") REFERENCES "versions"("mind_map_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
