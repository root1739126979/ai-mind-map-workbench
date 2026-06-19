# Phase 5 Remainder Execution Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 在已具备 Phase 4 文档/来源/语义检索能力和 Phase 5 `PermissionGate` 基础契约后，完成 AI Markdown 导出、固定版本只读分享、备份恢复边界、一致性巡检和分支对比基础。

**Architecture:** Phase 5 剩余工作以固定 `Version` 状态读取为核心输入，导出生成不可变 `ExportRecord`，分享只绑定固定 `Version` 或固定 `ExportRecord`。所有高风险入口继续注入 `PermissionGate`，分享访客保持只读，备份与巡检以 PostgreSQL 事实、Snapshot、外部文件元数据、ExportRecord 和可重建向量索引为边界。

**Tech Stack:** TypeScript monorepo、Node 20、Prisma/PostgreSQL、Vitest、现有 `apps/api` 模块化单体结构。

---

## Current Progress Judgment

- 已完成 Phase 4，证据为 `docs/superpowers/plans/2026-06-19-phase-4-completion-record.md`，并且代码中存在 `Document`、`DocumentChunk`、`SourceRef`、`OutboxEvent`、`VectorIndexEntry` 及对应模块/测试。
- Phase 5 已开始但未完成：`apps/api/src/modules/permissions/permission-gate.ts` 已定义 `agent.invoke`、`managed_cli.execute`、`candidate.apply`、`graph.edit`、`export.markdown`、`share.access`、`source_ref.view`、`document.view_original`、`task_log.view` 等动作。
- 当前代码未发现 `ExportRecord`、`ShareLink`、`readVersionState`、AI Markdown exporter、导出任务服务、备份恢复文档、`ConsistencyCheckTask`、分支对比模块。
- 因此接下来不应进入 Phase 6；应先完成 Phase 5 剩余门禁，使 Phase 6 可以安全依赖权限、固定版本读取、只读分享和恢复巡检边界。

## Phase Gate

Phase 5 完成后必须满足：

- `PermissionGate` 被导出、分享、SourceRef / 原文件访问和未来 Managed CLI 调用边界复用，不在各业务模块散落权限判断。
- 固定 `Version` 状态读取稳定、可重复，不推进 `Branch.currentVersionId`，不写入新 `ChangeLog`。
- `ExportRecord` 绑定固定 `Version` 或固定导出内容哈希，重新导出生成新记录，不覆盖旧记录。
- `ShareLink` 默认只绑定固定 `Version` 或固定 `ExportRecord`，访客只读，不能触发 AI、导出、任务日志或未授权源文件访问。
- 备份恢复文档可指导恢复到“可读导图 + 可追溯来源 + 可访问固定导出”状态。
- `ConsistencyCheckTask` 能报告版本指针、树结构、SourceRef、ContextEdge、外部文件和向量索引问题。

## Not In Scope

- 不实现 Phase 6 Managed CLI Runtime、受控工作目录、进程执行、超时取消、CLI 输出解析或软件项目 Agent 工作流。
- 不实现多人实时协作、实时 Branch 分享、自动分支合并或复杂离线同步。
- 不直接读写 `cc-switch.db`，不把业务状态存入 cc-switch。
- 不把向量索引作为事实来源；向量索引只可重建、可巡检。

---

### Task 1: Lock PermissionGate Integration Contract

**Objective:** 将已有 `PermissionGate` 明确为 Phase 5/6 共享边界，并补足后续模块需要的资源与拒绝原因测试。

**Files:**
- Modify: `apps/api/src/modules/permissions/permission-gate.ts`
- Modify: `apps/api/tests/modules/permissions/permission-gate.test.ts`

**Steps:**
1. 写测试覆盖 `system_task` 拥有 `export.markdown` 授权时可导出指定 `mind_map`。
2. 写测试覆盖 `agent` 没有 `managed_cli.execute` 授权时返回 `missing_grant`。
3. 写测试覆盖 `share_guest` 只能访问自身 `share_link`，不能访问其他 `share_link`。
4. 如测试暴露资源/原因不足，最小扩展 `PermissionResource` 或 `PermissionDenyReason`。
5. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/permissions/permission-gate.test.ts`。

**Verification:**
- 后续导出、分享、Managed CLI 可通过同一个 `PermissionGate` contract 注入。
- `share_guest` 只读隔离有明确测试保护。

### Task 2: Implement Fixed Version State Reader

**Objective:** 为导出、分享、版本对比和恢复提供稳定、只读的固定版本图状态。

**Files:**
- Create: `apps/api/src/modules/versions/read-version-state.ts`
- Create: `apps/api/src/modules/versions/index.ts`
- Test: `apps/api/tests/modules/versions/read-version-state.test.ts`

**Steps:**
1. 写失败测试：读取目标 `Version` 返回节点、TreeEdge、ContextEdge、SourceRef。
2. 写失败测试：读取历史 `Version` 不受 `Branch.currentVersionId` 后续变化影响。
3. 写失败测试：读取过程不创建 `ChangeLog`，不更新 `Branch.currentVersionId`。
4. 定义 `VersionState` 类型，包含 `mindMapId`、`versionId`、`nodes`、`treeEdges`、`contextEdges`、`sourceRefs`、`snapshotHash`。
5. 实现纯读取服务：优先使用目标 `Version.snapshot`；如无快照，用 repository port 从对应版本事实表重建最小状态。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/versions/read-version-state.test.ts`。

**Verification:**
- 同一固定 Version 多次读取结果稳定。
- 读取历史 Version 不修改任何正式版本链状态。

### Task 3: Add ExportRecord Schema And Domain Port

**Objective:** 保存导出范围、模板、内容位置或内容、内容哈希和创建元数据。

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/*_add_export_records/migration.sql`
- Create: `apps/api/src/modules/exports/export-record.ts`
- Create: `apps/api/src/modules/exports/index.ts`
- Test: `apps/api/tests/modules/exports/export-record.test.ts`

**Steps:**
1. 写失败测试：`ExportRecord` 必须绑定 `mindMapId` 和固定 `versionId`。
2. 写失败测试：同一 `Version` 不同模板生成不同记录。
3. 写失败测试：重新导出同一范围生成新记录，不覆盖旧记录。
4. Prisma 添加 `ExportRecord`：`id`、`mindMapId`、`versionId`、`scopeType`、`scopePayload`、`template`、`contentHash`、`storageUri`、`inlineContent`、`createdByUserId`、`createdAt`、`deletedAt`。
5. 添加索引：`mindMapId`、`versionId`、`contentHash`、`deletedAt`。
6. 实现 repository port 和 `createExportRecord` helper，校验 `contentHash` 非空且 `storageUri` / `inlineContent` 至少一个存在。
7. Run: `DATABASE_URL='postgresql://user:password@localhost:5432/ai_mind_map' pnpm --filter @ai-mind-map/api exec prisma validate --schema prisma/schema.prisma`。
8. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/exports/export-record.test.ts`。

**Verification:**
- `ExportRecord` 明确绑定固定 Version，不绑定实时 Branch 游标。
- 导出记录是追加式历史，不被重新导出覆盖。

### Task 4: Build AI Markdown Exporter

**Objective:** 生成适合普通聊天 AI 或编码执行型 AI 理解的 Markdown 上下文包。

**Files:**
- Create: `apps/api/src/modules/exports/markdown-exporter.ts`
- Modify: `apps/api/src/modules/exports/index.ts`
- Test: `apps/api/tests/modules/exports/markdown-exporter.test.ts`

**Steps:**
1. 写快照测试覆盖全导图导出：标题、主树结构、摘要、正文、ContextEdge、SourceRef、决策和未决问题。
2. 写测试覆盖 `node_subtree` 只包含目标节点及后代。
3. 写测试覆盖未授权 `SourceRef` 被排除。
4. 定义 `ExportScope`：`mind_map`、`version`、`node_subtree`；`branch` 只允许先解析为固定 `versionId` 后再渲染。
5. 定义 `ExportTemplate`：`general_ai` 和 `coding_agent`。
6. 实现纯函数 `createMarkdownExport(versionState, options)`，禁止读取实时 Branch。
7. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/exports/markdown-exporter.test.ts`。

**Verification:**
- Markdown 快照稳定。
- 导出内容不包含未确认候选变更和未授权来源。

### Task 5: Create Asynchronous Export Task Service

**Objective:** 将导出流程放入异步任务接口，避免大导图阻塞请求并保证失败可追踪。

**Files:**
- Create: `apps/api/src/modules/exports/create-export-task.ts`
- Modify: `apps/api/src/modules/exports/index.ts`
- Test: `apps/api/tests/e2e/export-markdown.test.ts`

**Steps:**
1. 写失败测试：无 `export.markdown` 权限时不创建导出任务。
2. 写失败测试：有权限时创建 task，读取固定 Version state，生成 Markdown，保存 `ExportRecord`。
3. 写失败测试：导出失败时 task 标记 failed，不修改正式导图版本。
4. 定义 Phase 5 最小 `ExportTaskRepository` port，不提前引入 Phase 6 完整 `Task` schema。
5. 实现编排：`PermissionGate.assert` -> task pending/running -> `readVersionState` -> `createMarkdownExport` -> `createExportRecord` -> task succeeded。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/export-markdown.test.ts`。

**Verification:**
- 导出失败可追踪。
- 导出过程不创建 `ChangeLog`，不推进 `Version`。

### Task 6: Add ShareLink Schema And Domain Rules

**Objective:** 创建固定 Version / ExportRecord 只读分享链接模型。

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/*_add_share_links/migration.sql`
- Create: `apps/api/src/modules/share-links/share-link.ts`
- Create: `apps/api/src/modules/share-links/index.ts`
- Test: `apps/api/tests/modules/share-links/share-link.test.ts`

**Steps:**
1. 写失败测试：`ShareLink` 必须绑定 `versionId` 或 `exportRecordId`，不能两者都为空。
2. 写失败测试：第一版不允许实时 Branch 分享字段或实时 Branch scope。
3. 写失败测试：过期、撤销、密码错误都拒绝访问。
4. Prisma 添加 `ShareLink`：`id`、`tokenHash`、`mindMapId`、`versionId`、`exportRecordId`、`expiresAt`、`passwordHash`、`scopePayload`、`accessCount`、`revokedAt`、`createdAt`、`deletedAt`。
5. 添加索引：`tokenHash` unique、`mindMapId`、`versionId`、`exportRecordId`、`deletedAt`。
6. 实现状态判断 helper：`active`、`expired`、`revoked`、`password_required`、`password_invalid`。
7. Run: `DATABASE_URL='postgresql://user:password@localhost:5432/ai_mind_map' pnpm --filter @ai-mind-map/api exec prisma validate --schema prisma/schema.prisma`。
8. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/share-links/share-link.test.ts`。

**Verification:**
- ShareLink 第一版只绑定固定 Version 或固定 ExportRecord。
- 过期、撤销和密码逻辑由 domain helper 覆盖。

### Task 7: Implement Readonly Share Access

**Objective:** 允许访客只读查看固定版本图状态或固定导出内容，同时阻止所有越权能力。

**Files:**
- Create: `apps/api/src/modules/share-links/access-share-link.ts`
- Modify: `apps/api/src/modules/share-links/index.ts`
- Test: `apps/api/tests/e2e/share-link-readonly.test.ts`

**Steps:**
1. 写失败测试：有效 ShareLink 返回固定 Version 图状态。
2. 写失败测试：绑定 ExportRecord 的 ShareLink 返回固定导出内容和 `contentHash`。
3. 写失败测试：访客不能调用 AI、深聊、导出、任务日志或未授权原文件访问。
4. 实现 `accessShareLink`：校验 token、状态、过期、密码；构造 `{ type: 'share_guest', shareLinkId }` subject；调用 `PermissionGate.assert(subject, 'share.access', shareLinkResource)`。
5. 对 `versionId` 分支调用 `readVersionState`，对 `exportRecordId` 分支读取 `ExportRecord`。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/share-link-readonly.test.ts tests/modules/share-links/share-link.test.ts tests/modules/permissions/permission-gate.test.ts`。

**Verification:**
- ShareLink 不能访问未授权对象。
- 访客只读访问不触发任何 Runtime、CandidateChangeSet 或导出流程。

### Task 8: Document Backup And Restore Boundary

**Objective:** 明确长期个人知识系统的备份、恢复和可重建边界。

**Files:**
- Create: `docs/superpowers/operations/backup-and-restore.md`
- Create: `scripts/check-backup-boundary.mjs`
- Test: `docs/superpowers/operations/backup-and-restore.md` manual review plus script execution

**Steps:**
1. 文档化必须备份：PostgreSQL、Prisma migrations、Snapshot、外部文件、ExportRecord、ShareLink、cc-switch 配置、环境变量模板。
2. 文档化可重建：向量索引、embedding outbox 派生状态、缓存、临时 Task 日志索引。
3. 写恢复顺序：恢复 PostgreSQL -> 校验 migrations -> 检查外部文件 -> 恢复 ExportRecord 文件 -> 重建向量索引 -> 恢复 cc-switch -> 运行一致性巡检。
4. 添加 `scripts/check-backup-boundary.mjs`，静态检查 schema 中关键模型存在：`Snapshot`、`Document`、`DocumentChunk`、`SourceRef`、`ExportRecord`、`ShareLink`、`VectorIndexEntry`。
5. Run: `node scripts/check-backup-boundary.mjs`。

**Verification:**
- 文档能指导从备份恢复到“可读导图 + 可追溯来源 + 可访问固定导出”的状态。
- 脚本能在关键模型缺失时失败。

### Task 9: Implement ConsistencyCheckTask Core

**Objective:** 巡检系统不变量并报告严重级别、对象 ID、原因和建议修复动作。

**Files:**
- Create: `apps/api/src/modules/consistency-check/consistency-check-task.ts`
- Create: `apps/api/src/modules/consistency-check/index.ts`
- Test: `apps/api/tests/integration/consistency-check.test.ts`

**Steps:**
1. 写失败测试：`Branch.currentVersionId` 指向不存在 Version 报 critical。
2. 写失败测试：Version 不属于对应 MindMap 报 critical。
3. 写失败测试：TreeEdge 成环报 critical。
4. 写失败测试：SourceRef 指向不存在 DocumentChunk 报 warning 或 critical，按是否影响导图读取区分。
5. 写失败测试：applied CandidateChangeSet 没有 ChangeLog 报 critical。
6. 写失败测试：VectorIndexEntry 无法回到 PostgreSQL facts 报 warning，并建议重建索引。
7. 写失败测试：ExportRecord 文件缺失或 hash 不匹配时报告 warning/critical。
8. 实现 repository port 和纯巡检 service。
9. Run: `pnpm --filter @ai-mind-map/api test -- tests/integration/consistency-check.test.ts`。

**Verification:**
- 巡检报告包含 `severity`、`objectType`、`objectId`、`reason`、`suggestedAction`。
- 向量索引问题不阻止 PostgreSQL 事实恢复，但必须可报告、可重建。

### Task 10: Implement Branch Compare Foundation

**Objective:** 支持从固定 Version 创建分支、在分支上修改、比较两个 Version，并将分支固定版本创建 ShareLink。

**Files:**
- Create: `apps/api/src/modules/branches/branch-compare.ts`
- Modify: existing branch/domain exports as needed under `apps/api/src/domain/` or `apps/api/src/modules/branches/`
- Test: `apps/api/tests/e2e/branch-compare-share.test.ts`

**Steps:**
1. 写失败测试：从固定 Version 创建新 Branch，并将 `currentVersionId` 初始化到该 Version 或派生首版本。
2. 写失败测试：新 Branch 上执行手动编辑不影响主分支 `currentVersionId`。
3. 写失败测试：两个 Version diff 返回 added/updated/deleted node 摘要和 edge 变化摘要。
4. 写失败测试：分支上的固定 Version 可以创建 ShareLink。
5. 复用 `readVersionState` 做差异计算，不引入实时 Branch 分享。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/branch-compare-share.test.ts`。

**Verification:**
- 端到端流程通过：创建分支 -> 修改 -> 与主分支对比 -> 分享固定版本。
- 分支对比不要求自动合并。

### Task 11: Add Phase 5 Quality Gate And Completion Record

**Objective:** 用自动检查和完成记录锁定 Phase 5 完成边界，防止跳过关键安全能力。

**Files:**
- Modify: `scripts/check-quality-gate.mjs`
- Create: `docs/superpowers/plans/YYYY-MM-DD-phase-5-completion-record.md`
- Test: `pnpm check`

**Steps:**
1. 扩展 quality gate，检查 Phase 5 必需文件、Prisma models、PermissionGate actions、ExportRecord、ShareLink、ConsistencyCheckTask、backup 文档。
2. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/permissions/permission-gate.test.ts tests/modules/versions/read-version-state.test.ts tests/modules/exports/export-record.test.ts tests/modules/exports/markdown-exporter.test.ts tests/modules/share-links/share-link.test.ts`。
3. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/export-markdown.test.ts tests/e2e/share-link-readonly.test.ts tests/e2e/branch-compare-share.test.ts`。
4. Run: `pnpm --filter @ai-mind-map/api test -- tests/integration/consistency-check.test.ts`。
5. Run: `node scripts/check-backup-boundary.mjs`。
6. Run: `pnpm check`。
7. 写完成记录，列出已完成范围、验证命令、未纳入 Phase 5 的 Phase 6 项。

**Verification:**
- Phase 5 completion record 明确 Phase 6 可依赖的能力。
- Phase 6 的 Managed CLI plan 可以安全开始。

## Completion Criteria

- 所有 Task 1-11 对应测试通过。
- Prisma schema validate 通过，并存在 `ExportRecord` 与 `ShareLink` migration。
- `pnpm check` 通过或只剩与 Phase 5 无关、已记录的外部环境问题。
- `docs/superpowers/operations/backup-and-restore.md` 和 Phase 5 completion record 已创建。
- `docs/superpowers/plans/phase-06-managed-cli-production.md` 的前置依赖已满足：`PermissionGate`、固定版本读取、只读分享隔离、备份恢复和一致性巡检。
