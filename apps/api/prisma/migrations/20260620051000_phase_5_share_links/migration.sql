CREATE TABLE "share_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token_hash" TEXT NOT NULL,
    "mind_map_id" UUID NOT NULL,
    "version_id" UUID,
    "export_record_id" UUID,
    "expires_at" TIMESTAMP(3),
    "password_hash" TEXT,
    "scope_payload" JSONB NOT NULL DEFAULT '{}',
    "access_count" INTEGER NOT NULL DEFAULT 0,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "share_links_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "share_links_fixed_target_check" CHECK ("version_id" IS NOT NULL OR "export_record_id" IS NOT NULL)
);

CREATE UNIQUE INDEX "share_links_token_hash_key" ON "share_links"("token_hash");
CREATE INDEX "share_links_mind_map_id_idx" ON "share_links"("mind_map_id");
CREATE INDEX "share_links_version_id_idx" ON "share_links"("version_id");
CREATE INDEX "share_links_export_record_id_idx" ON "share_links"("export_record_id");
CREATE INDEX "share_links_deleted_at_idx" ON "share_links"("deleted_at");

ALTER TABLE "share_links" ADD CONSTRAINT "share_links_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_mind_map_id_version_id_fkey" FOREIGN KEY ("mind_map_id", "version_id") REFERENCES "versions"("mind_map_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_export_record_id_fkey" FOREIGN KEY ("export_record_id") REFERENCES "export_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
