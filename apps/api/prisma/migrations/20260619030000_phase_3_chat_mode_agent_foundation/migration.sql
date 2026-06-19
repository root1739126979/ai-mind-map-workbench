CREATE TABLE "mode_presets" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "system_prompt" TEXT NOT NULL,
    "default_agents" JSONB NOT NULL DEFAULT '[]',
    "node_template" JSONB NOT NULL DEFAULT '{}',
    "context_edge_rules" JSONB NOT NULL DEFAULT '{}',
    "export_template" TEXT NOT NULL,
    "tool_permissions" JSONB NOT NULL DEFAULT '{}',
    "context_budget_policy" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "mode_presets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_profiles" (
    "id" TEXT NOT NULL,
    "mode_preset_id" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "avatar" TEXT NOT NULL,
    "aliases" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "responsibility" TEXT NOT NULL,
    "runtime_type" TEXT NOT NULL,
    "output_contract" JSONB NOT NULL DEFAULT '{}',
    "permission_policy" JSONB NOT NULL DEFAULT '{}',
    "model_tier_preference" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "agent_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "chat_threads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "mind_map_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "node_id" UUID NOT NULL,
    "mode_preset_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "chat_threads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "chat_thread_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "agent_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "error_summary" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "agent_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "agent_id" TEXT NOT NULL,
    "mode_preset_id" TEXT NOT NULL,
    "mind_map_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "node_id" UUID NOT NULL,
    "chat_thread_id" UUID NOT NULL,
    "user_message_id" UUID NOT NULL,
    "assistant_message_id" UUID,
    "candidate_change_set_id" UUID,
    "runtime_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "context_package_summary" JSONB NOT NULL DEFAULT '{}',
    "context_package_hash" TEXT NOT NULL,
    "raw_output" TEXT,
    "parse_status" TEXT NOT NULL DEFAULT 'pending',
    "schema_errors" JSONB NOT NULL DEFAULT '[]',
    "error_code" TEXT,
    "duration_ms" INTEGER,
    "usage" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "agent_runs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mind_maps_id_current_main_branch_id_key" ON "mind_maps"("id", "current_main_branch_id");
CREATE UNIQUE INDEX "branches_mind_map_id_id_current_version_id_key" ON "branches"("mind_map_id", "id", "current_version_id");
CREATE UNIQUE INDEX "mode_presets_slug_key" ON "mode_presets"("slug");
CREATE INDEX "mode_presets_deleted_at_idx" ON "mode_presets"("deleted_at");
CREATE INDEX "agent_profiles_mode_preset_id_idx" ON "agent_profiles"("mode_preset_id");
CREATE INDEX "agent_profiles_deleted_at_idx" ON "agent_profiles"("deleted_at");
CREATE UNIQUE INDEX "chat_threads_mind_map_id_branch_id_version_id_node_id_key" ON "chat_threads"("mind_map_id", "branch_id", "version_id", "node_id");
CREATE INDEX "chat_threads_mind_map_id_idx" ON "chat_threads"("mind_map_id");
CREATE INDEX "chat_threads_node_id_idx" ON "chat_threads"("node_id");
CREATE INDEX "chat_threads_deleted_at_idx" ON "chat_threads"("deleted_at");
CREATE INDEX "chat_messages_chat_thread_id_idx" ON "chat_messages"("chat_thread_id");
CREATE INDEX "chat_messages_agent_id_idx" ON "chat_messages"("agent_id");
CREATE INDEX "chat_messages_deleted_at_idx" ON "chat_messages"("deleted_at");
CREATE INDEX "agent_runs_agent_id_idx" ON "agent_runs"("agent_id");
CREATE INDEX "agent_runs_mode_preset_id_idx" ON "agent_runs"("mode_preset_id");
CREATE INDEX "agent_runs_mind_map_id_idx" ON "agent_runs"("mind_map_id");
CREATE INDEX "agent_runs_branch_id_idx" ON "agent_runs"("branch_id");
CREATE INDEX "agent_runs_version_id_idx" ON "agent_runs"("version_id");
CREATE INDEX "agent_runs_node_id_idx" ON "agent_runs"("node_id");
CREATE INDEX "agent_runs_chat_thread_id_idx" ON "agent_runs"("chat_thread_id");
CREATE INDEX "agent_runs_user_message_id_idx" ON "agent_runs"("user_message_id");
CREATE INDEX "agent_runs_assistant_message_id_idx" ON "agent_runs"("assistant_message_id");
CREATE INDEX "agent_runs_candidate_change_set_id_idx" ON "agent_runs"("candidate_change_set_id");
CREATE INDEX "agent_runs_status_idx" ON "agent_runs"("status");
CREATE INDEX "agent_runs_deleted_at_idx" ON "agent_runs"("deleted_at");

ALTER TABLE "mind_maps" ADD CONSTRAINT "mind_maps_default_mode_id_fkey" FOREIGN KEY ("default_mode_id") REFERENCES "mode_presets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agent_profiles" ADD CONSTRAINT "agent_profiles_mode_preset_id_fkey" FOREIGN KEY ("mode_preset_id") REFERENCES "mode_presets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_mind_map_id_branch_id_fkey" FOREIGN KEY ("mind_map_id", "branch_id") REFERENCES "branches"("mind_map_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_mind_map_id_branch_id_version_id_fkey" FOREIGN KEY ("mind_map_id", "branch_id", "version_id") REFERENCES "versions"("mind_map_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_mind_map_id_node_id_fkey" FOREIGN KEY ("mind_map_id", "node_id") REFERENCES "nodes"("mind_map_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "chat_threads" ADD CONSTRAINT "chat_threads_mode_preset_id_fkey" FOREIGN KEY ("mode_preset_id") REFERENCES "mode_presets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_chat_thread_id_fkey" FOREIGN KEY ("chat_thread_id") REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agent_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_mode_preset_id_fkey" FOREIGN KEY ("mode_preset_id") REFERENCES "mode_presets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_mind_map_id_fkey" FOREIGN KEY ("mind_map_id") REFERENCES "mind_maps"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_mind_map_id_branch_id_fkey" FOREIGN KEY ("mind_map_id", "branch_id") REFERENCES "branches"("mind_map_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_mind_map_id_branch_id_version_id_fkey" FOREIGN KEY ("mind_map_id", "branch_id", "version_id") REFERENCES "versions"("mind_map_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_mind_map_id_node_id_fkey" FOREIGN KEY ("mind_map_id", "node_id") REFERENCES "nodes"("mind_map_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_chat_thread_id_fkey" FOREIGN KEY ("chat_thread_id") REFERENCES "chat_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_user_message_id_fkey" FOREIGN KEY ("user_message_id") REFERENCES "chat_messages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_assistant_message_id_fkey" FOREIGN KEY ("assistant_message_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_candidate_change_set_id_fkey" FOREIGN KEY ("candidate_change_set_id") REFERENCES "candidate_change_sets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
