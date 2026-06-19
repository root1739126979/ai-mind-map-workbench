-- Phase 2 candidate change gate migration.
-- AI/runtime suggestions enter candidate tables first and only become official
-- facts through the versioned mutation transaction boundary.

CREATE TABLE "candidate_change_sets" (
  "id" UUID NOT NULL,
  "mind_map_id" UUID NOT NULL,
  "branch_id" UUID NOT NULL,
  "base_version_id" UUID NOT NULL,
  "target_scope" JSONB NOT NULL,
  "source" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "superseded_by_id" UUID,
  "created_by" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deleted_at" TIMESTAMP(3),

  CONSTRAINT "candidate_change_sets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "candidate_operations" (
  "id" UUID NOT NULL,
  "candidate_change_set_id" UUID NOT NULL,
  "operation_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "sort_order" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "applied_change_log_id" UUID,
  "error_code" TEXT,
  "error_message" TEXT,
  "edited_by" TEXT,
  "edited_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "candidate_operations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "candidate_change_sets_mind_map_id_idx" ON "candidate_change_sets"("mind_map_id");
CREATE INDEX "candidate_change_sets_branch_id_idx" ON "candidate_change_sets"("branch_id");
CREATE INDEX "candidate_change_sets_base_version_id_idx" ON "candidate_change_sets"("base_version_id");
CREATE INDEX "candidate_change_sets_status_idx" ON "candidate_change_sets"("status");
CREATE INDEX "candidate_change_sets_deleted_at_idx" ON "candidate_change_sets"("deleted_at");
CREATE INDEX "candidate_operations_candidate_change_set_id_sort_order_idx" ON "candidate_operations"("candidate_change_set_id", "sort_order");
CREATE INDEX "candidate_operations_status_idx" ON "candidate_operations"("status");
CREATE INDEX "candidate_operations_applied_change_log_id_idx" ON "candidate_operations"("applied_change_log_id");

ALTER TABLE "candidate_change_sets"
  ADD CONSTRAINT "candidate_change_sets_mind_map_id_fkey"
  FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "candidate_change_sets"
  ADD CONSTRAINT "candidate_change_sets_mind_map_id_branch_id_fkey"
  FOREIGN KEY ("mind_map_id", "branch_id") REFERENCES "branches"("mind_map_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "candidate_change_sets"
  ADD CONSTRAINT "candidate_change_sets_mind_map_id_branch_id_base_version_id_fkey"
  FOREIGN KEY ("mind_map_id", "branch_id", "base_version_id") REFERENCES "versions"("mind_map_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "candidate_change_sets"
  ADD CONSTRAINT "candidate_change_sets_superseded_by_id_fkey"
  FOREIGN KEY ("superseded_by_id") REFERENCES "candidate_change_sets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "candidate_operations"
  ADD CONSTRAINT "candidate_operations_candidate_change_set_id_fkey"
  FOREIGN KEY ("candidate_change_set_id") REFERENCES "candidate_change_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "candidate_operations"
  ADD CONSTRAINT "candidate_operations_applied_change_log_id_fkey"
  FOREIGN KEY ("applied_change_log_id") REFERENCES "change_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "schema_versions"
SET "version" = 'phase-2-candidate-change-gate', "updated_at" = CURRENT_TIMESTAMP
WHERE "id" = 1;
