-- Phase 1 domain versioning migration.
-- Official mind-map facts live in PostgreSQL; auxiliary AI/vector data must not
-- become the source of truth for these tables.

CREATE TABLE "mind_maps" (
  "id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "default_mode_id" TEXT,
  "current_main_branch_id" UUID,
  "settings" JSONB NOT NULL DEFAULT '{}',
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "mind_maps_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "branches" (
  "id" UUID NOT NULL,
  "mind_map_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "current_version_id" UUID,
  "status" TEXT NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "versions" (
  "id" UUID NOT NULL,
  "mind_map_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "sequence" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "nodes" (
  "id" UUID NOT NULL,
  "mind_map_id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "summary" TEXT,
  "body" TEXT,
  "ai_summary" TEXT,
  "type" TEXT NOT NULL DEFAULT 'topic',
  "status" TEXT NOT NULL DEFAULT 'active',
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "mode_override_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "nodes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tree_edges" (
  "id" UUID NOT NULL,
  "mind_map_id" UUID NOT NULL,
  "version_id" UUID NOT NULL,
  "parent_node_id" UUID,
  "child_node_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'active',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "tree_edges_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "change_logs" (
  "id" UUID NOT NULL,
  "mind_map_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "base_version_id" UUID NOT NULL,
  "new_version_id" UUID NOT NULL,
  "source" TEXT NOT NULL,
  "operations" JSONB NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "change_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "snapshots" (
  "id" UUID NOT NULL,
  "version_id" UUID NOT NULL,
  "graph_state" JSONB NOT NULL,
  "content_hash" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "snapshots_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mind_maps_current_main_branch_id_key" ON "mind_maps"("current_main_branch_id");
CREATE INDEX "mind_maps_deleted_at_idx" ON "mind_maps"("deleted_at");

CREATE UNIQUE INDEX "branches_current_version_id_key" ON "branches"("current_version_id");
CREATE UNIQUE INDEX "branches_mind_map_id_id_key" ON "branches"("mind_map_id", "id");
CREATE INDEX "branches_mind_map_id_idx" ON "branches"("mind_map_id");
CREATE INDEX "branches_deleted_at_idx" ON "branches"("deleted_at");

CREATE UNIQUE INDEX "versions_branch_id_sequence_key" ON "versions"("branch_id", "sequence");
CREATE UNIQUE INDEX "versions_mind_map_id_id_key" ON "versions"("mind_map_id", "id");
CREATE UNIQUE INDEX "versions_mind_map_id_branch_id_id_key" ON "versions"("mind_map_id", "branch_id", "id");
CREATE INDEX "versions_mind_map_id_idx" ON "versions"("mind_map_id");
CREATE INDEX "versions_deleted_at_idx" ON "versions"("deleted_at");

CREATE UNIQUE INDEX "nodes_mind_map_id_id_key" ON "nodes"("mind_map_id", "id");
CREATE INDEX "nodes_mind_map_id_idx" ON "nodes"("mind_map_id");
CREATE INDEX "nodes_deleted_at_idx" ON "nodes"("deleted_at");

CREATE UNIQUE INDEX "tree_edges_version_id_child_node_id_key" ON "tree_edges"("version_id", "child_node_id");
CREATE INDEX "tree_edges_mind_map_id_idx" ON "tree_edges"("mind_map_id");
CREATE INDEX "tree_edges_parent_node_id_idx" ON "tree_edges"("parent_node_id");
CREATE INDEX "tree_edges_child_node_id_idx" ON "tree_edges"("child_node_id");
CREATE INDEX "tree_edges_deleted_at_idx" ON "tree_edges"("deleted_at");

CREATE UNIQUE INDEX "change_logs_branch_id_idempotency_key_key" ON "change_logs"("branch_id", "idempotency_key");
CREATE INDEX "change_logs_mind_map_id_idx" ON "change_logs"("mind_map_id");
CREATE INDEX "change_logs_base_version_id_idx" ON "change_logs"("base_version_id");
CREATE INDEX "change_logs_new_version_id_idx" ON "change_logs"("new_version_id");
CREATE INDEX "change_logs_deleted_at_idx" ON "change_logs"("deleted_at");

CREATE UNIQUE INDEX "snapshots_version_id_key" ON "snapshots"("version_id");
CREATE INDEX "snapshots_content_hash_idx" ON "snapshots"("content_hash");
CREATE INDEX "snapshots_deleted_at_idx" ON "snapshots"("deleted_at");

ALTER TABLE "branches"
  ADD CONSTRAINT "branches_mind_map_id_fkey"
  FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "versions"
  ADD CONSTRAINT "versions_mind_map_id_fkey"
  FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "versions"
  ADD CONSTRAINT "versions_mind_map_id_branch_id_fkey"
  FOREIGN KEY ("mind_map_id", "branch_id") REFERENCES "branches"("mind_map_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mind_maps"
  ADD CONSTRAINT "mind_maps_id_current_main_branch_id_fkey"
  FOREIGN KEY ("id", "current_main_branch_id") REFERENCES "branches"("mind_map_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "branches"
  ADD CONSTRAINT "branches_mind_map_id_id_current_version_id_fkey"
  FOREIGN KEY ("mind_map_id", "id", "current_version_id") REFERENCES "versions"("mind_map_id", "branch_id", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "nodes"
  ADD CONSTRAINT "nodes_mind_map_id_fkey"
  FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tree_edges"
  ADD CONSTRAINT "tree_edges_mind_map_id_fkey"
  FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tree_edges"
  ADD CONSTRAINT "tree_edges_mind_map_id_version_id_fkey"
  FOREIGN KEY ("mind_map_id", "version_id") REFERENCES "versions"("mind_map_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tree_edges"
  ADD CONSTRAINT "tree_edges_mind_map_id_parent_node_id_fkey"
  FOREIGN KEY ("mind_map_id", "parent_node_id") REFERENCES "nodes"("mind_map_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "tree_edges"
  ADD CONSTRAINT "tree_edges_mind_map_id_child_node_id_fkey"
  FOREIGN KEY ("mind_map_id", "child_node_id") REFERENCES "nodes"("mind_map_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "change_logs"
  ADD CONSTRAINT "change_logs_mind_map_id_fkey"
  FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "change_logs"
  ADD CONSTRAINT "change_logs_mind_map_id_branch_id_fkey"
  FOREIGN KEY ("mind_map_id", "branch_id") REFERENCES "branches"("mind_map_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "change_logs"
  ADD CONSTRAINT "change_logs_mind_map_id_branch_id_base_version_id_fkey"
  FOREIGN KEY ("mind_map_id", "branch_id", "base_version_id") REFERENCES "versions"("mind_map_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "change_logs"
  ADD CONSTRAINT "change_logs_mind_map_id_branch_id_new_version_id_fkey"
  FOREIGN KEY ("mind_map_id", "branch_id", "new_version_id") REFERENCES "versions"("mind_map_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "snapshots"
  ADD CONSTRAINT "snapshots_version_id_fkey"
  FOREIGN KEY ("version_id") REFERENCES "versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "schema_versions" ("id", "version")
VALUES (1, 'phase-1-domain-versioning')
ON CONFLICT ("id") DO UPDATE SET
  "version" = EXCLUDED."version",
  "updated_at" = CURRENT_TIMESTAMP;
