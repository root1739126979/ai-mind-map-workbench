-- Phase 0 initial migration.
-- Enable pgvector for future semantic index tables. Vector data remains auxiliary
-- and must not become the source of truth for mind-map business data.
CREATE EXTENSION IF NOT EXISTS vector;

-- Minimal application-owned smoke table for migration verification.
CREATE TABLE IF NOT EXISTS "schema_versions" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "version" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "schema_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "schema_versions_singleton" CHECK ("id" = 1)
);

CREATE UNIQUE INDEX IF NOT EXISTS "schema_versions_version_key" ON "schema_versions"("version");

INSERT INTO "schema_versions" ("id", "version")
VALUES (1, 'phase-0-init')
ON CONFLICT ("id") DO UPDATE SET
  "version" = EXCLUDED."version",
  "updated_at" = CURRENT_TIMESTAMP;
