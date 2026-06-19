# 2026-06-19 Next Phase 5 Execution Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task. Keep each task TDD-first and run the listed targeted Vitest command before moving to the next task.

**Goal:** 完成 Phase 5 的导出、固定版本只读分享、统一权限、备份恢复和一致性巡检闭环，让当前知识系统具备可分享、可恢复、可长期维护的第一版能力。

**Architecture:** Phase 5 以 `PermissionGate` 作为统一权限入口，所有导出、分享、SourceRef / 原文件访问和未来 Managed CLI 调用都必须先经过权限判断。导出与分享只读取固定 `Version` 或固定 `ExportRecord`，不得读取实时 Branch 游标；恢复与巡检以 PostgreSQL 事实、Snapshot、外部文件元数据、ExportRecord 和可重建向量索引为边界。

**Tech Stack:** TypeScript、Vitest、Prisma、PostgreSQL、现有 Phase 1/2/3/4 domain modules、`pnpm --filter @ai-mind-map/api test`、Prisma schema validation with placeholder `DATABASE_URL`.

---

## Current Progress Judgment

- Phase 4 已完成，完成记录位于 `docs/superpowers/plans/2026-06-19-phase-4-completion-record.md`，明确 `Document`、`DocumentChunk`、`SourceRef`、`OutboxEvent`、`VectorIndexEntry`、文档到候选变更和语义检索基础已经可用。
- Phase 5 尚未开始实现；当前工作树在制定计划前已清理误写入的新模块，`git status --short` 无剩余改动。
- Phase 5 应从权限入口和固定版本读取开始，因为导出、分享、恢复、分支对比和 Phase 6 Managed CLI 都依赖这两个基础能力。
- Phase 5 的实现应继续沿用现有模式：纯 TypeScript domain/service 模块、Vitest 单元测试优先、Prisma schema + migration 明确业务事实边界。

## Phase Gate

Phase 5 完成后必须满足：

- `PermissionGate` 覆盖用户、分享访客、系统任务、Agent 四类主体和 Phase 5/6 需要的核心动作。
- 可从固定 `Version` 稳定读取节点、TreeEdge、ContextEdge、SourceRef 状态，历史版本不受当前 Branch 后续修改影响。
- 可生成 AI Markdown `ExportRecord`，记录导出范围、模板、内容位置或内容、内容哈希、创建者和创建时间。
- `ShareLink` 默认只绑定固定 `Version` 或固定 `ExportRecord`，访客只读且不能触发 AI、导出、任务日志或未授权源文件访问。
- 备份恢复文档和一致性巡检覆盖 PostgreSQL、Snapshot、外部文件、ExportRecord、cc-switch 配置和可重建向量索引。
- 版本对比与分支探索基础能支持“从固定版本建分支 -> 修改 -> 对比 -> 分享固定版本”的端到端测试。

## Not In Scope

- 不实现 Phase 6 Managed CLI Runtime、受控工作目录、进程执行、超时取消和 CLI 输出解析。
- 不实现生产对象存储、真实向量数据库和真实外部网盘适配器；Phase 5 只保留可替换接口和一致性检查边界。
- 不扩展前端复杂 UI；API / domain / e2e 级别先完成能力闭环。
- 不允许实时 Branch 分享作为第一版 ShareLink 默认能力。
- 不允许分享访客触发 AI、深聊、候选变更、导出或任务日志读取。

---

### Task 1: Create PermissionGate Contract

**Objective:** 建立统一权限判断入口和类型契约，防止权限逻辑散落在 Agent、Task、Runtime、CandidateChangeSet、Export 和 ShareLink 模块中。

**Files:**
- Create: `apps/api/src/modules/permissions/permission-gate.ts`
- Create: `apps/api/src/modules/permissions/index.ts`
- Test: `apps/api/tests/modules/permissions/permission-gate.test.ts`

**Steps:**
1. 写失败测试覆盖 `user` 具备显式 grant 时允许 `export.markdown`。
2. 写失败测试覆盖无 grant 时拒绝 `candidate.apply` 和 `managed_cli.execute`。
3. 写失败测试覆盖 `share_guest` 只允许 `share.access`，拒绝 `agent.invoke`、`export.markdown`、`document.view_original`。
4. 实现 `PermissionAction`：`agent.invoke`、`tool.invoke`、`managed_cli.execute`、`candidate.apply`、`graph.edit`、`export.markdown`、`share.access`、`source_ref.view`、`document.view_original`、`task_log.view`。
5. 实现 `PermissionSubject`、`PermissionResource`、`PermissionGrant`、`PermissionDecision` 和 `PermissionGate.can/assert`。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/permissions/permission-gate.test.ts`。

**Verification:**
- 测试证明显式授权、缺失权限和分享访客只读规则都生效。
- `PermissionGate` 不依赖具体数据库，便于后续模块注入使用。

### Task 2: Wire PermissionGate Into Existing Boundaries

**Objective:** 将权限入口接到已有高风险业务边界，为 Phase 5 和 Phase 6 共享同一套判断路径。

**Files:**
- Modify: `apps/api/src/modules/chat/`
- Modify: `apps/api/src/modules/agents/`
- Modify: `apps/api/src/domain/candidate-change-service.ts`
- Test: `apps/api/tests/modules/permissions/permission-boundaries.test.ts`

**Steps:**
1. 写失败测试：无 `agent.invoke` 权限时不能启动 Agent。
2. 写失败测试：无 `candidate.apply` 权限时不能应用 CandidateChangeSet。
3. 写失败测试：系统任务主体可执行内部维护操作，但不代表用户权限。
4. 以参数注入方式接入 `PermissionGate`，避免模块直接构造全局单例。
5. 保持现有测试兼容：默认测试 helper 可传入允许全部的 system subject 或 explicit grant。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/permissions/permission-boundaries.test.ts tests/domain/candidate-apply-service.test.ts tests/modules/agents/agent-profile-service.test.ts`。

**Verification:**
- 高风险边界无法绕过 `PermissionGate`。
- 现有 CandidateChangeSet 和 Agent 流程在授权主体下保持通过。

### Task 3: Implement Fixed Version State Reader

**Objective:** 为导出、分享、版本对比和恢复提供稳定读取固定 Version 的能力。

**Files:**
- Create: `apps/api/src/modules/versions/read-version-state.ts`
- Create: `apps/api/src/modules/versions/index.ts`
- Test: `apps/api/tests/modules/versions/read-version-state.test.ts`

**Steps:**
1. 写失败测试：从最近 Snapshot 开始，应用后续 `ChangeLog` 重建目标 Version。
2. 写失败测试：读取历史 `v2` 时不包含 `v3` 之后新增节点。
3. 写失败测试：返回节点、TreeEdge、ContextEdge、SourceRef 四类固定状态。
4. 定义 repository port：读取目标 Version、同 Branch versions、Snapshot、ChangeLog、ContextEdge、SourceRef。
5. 实现纯重建服务，禁止修改 Branch current pointer 或写入新 ChangeLog。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/versions/read-version-state.test.ts`。

**Verification:**
- 同一固定 Version 多次读取结果稳定。
- 历史版本读取不受 Branch 后续修改影响。

### Task 4: Add ExportRecord Schema And Repository Port

**Objective:** 保存导出结果、导出范围、模板、内容位置或内容、内容哈希和创建元数据。

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/*_add_export_records/migration.sql`
- Create: `apps/api/src/modules/exports/export-record.ts`
- Test: `apps/api/tests/modules/exports/export-record.test.ts`

**Steps:**
1. 写失败测试验证同一 Version 不同模板生成不同 `ExportRecord` 元数据。
2. 写失败测试验证重新导出同一范围会生成新记录而不是覆盖旧记录。
3. 在 Prisma 中添加 `ExportRecord`，字段包括 `id`、`mindMapId`、`versionId`、`scopeType`、`scopePayload`、`template`、`contentHash`、`storageUri`、`inlineContent`、`createdByUserId`、`createdAt`。
4. 添加必要索引：`mindMapId`、`versionId`、`contentHash`。
5. 实现 repository port 和纯创建 helper，校验 `contentHash` 非空且 `storageUri` / `inlineContent` 至少一个存在。
6. Run: `DATABASE_URL='postgresql://user:pass@localhost:5432/ai_mind_map' pnpm --filter @ai-mind-map/api exec prisma validate --schema prisma/schema.prisma`。
7. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/exports/export-record.test.ts`。

**Verification:**
- Prisma schema 可验证。
- `ExportRecord` 明确绑定固定 Version，不绑定实时 Branch 游标。

### Task 5: Build AI Markdown Exporter

**Objective:** 生成适合普通聊天 AI 或编码执行型 AI 理解的 Markdown 上下文包。

**Files:**
- Create: `apps/api/src/modules/exports/markdown-exporter.ts`
- Modify: `apps/api/src/modules/exports/index.ts`
- Test: `apps/api/tests/modules/exports/markdown-exporter.test.ts`

**Steps:**
1. 写快照测试覆盖导图全量导出：标题、主树结构、摘要、正文、ContextEdge、SourceRef、决策和未决问题。
2. 写测试覆盖节点子树导出只包含目标节点及后代。
3. 写测试覆盖未授权 SourceRef 被排除。
4. 实现 `ExportScope`：`mind_map`、`branch`、`version`、`node_subtree`，但渲染输入必须来自固定 Version state。
5. 实现 `general_ai` 和 `coding_agent` 两种模板的最小差异：标题、执行提示、结构化章节。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/exports/markdown-exporter.test.ts`。

**Verification:**
- Markdown 快照稳定。
- 导出内容不包含未确认候选变更和未授权来源。

### Task 6: Create Asynchronous Export Task Service

**Objective:** 将导出流程放入异步任务，避免大导图阻塞请求并保证失败可追踪。

**Files:**
- Create: `apps/api/src/modules/exports/create-export-task.ts`
- Modify: `apps/api/src/modules/exports/index.ts`
- Test: `apps/api/tests/e2e/export-markdown.test.ts`

**Steps:**
1. 写失败测试：无 `export.markdown` 权限时不创建导出任务。
2. 写失败测试：有权限时创建 task，读取固定 Version state，生成 Markdown，保存 `ExportRecord`。
3. 写失败测试：导出失败时 task 标记 failed，不修改正式导图版本。
4. 定义最小 `TaskRepository` port，若 Phase 6 的完整 Task schema 尚未存在，可使用 Phase 5 内部轻量任务记录接口，不提前实现 Managed CLI task。
5. 实现服务编排：PermissionGate -> Task pending/running -> readVersionState -> createMarkdownExport -> saveExportRecord -> task succeeded。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/export-markdown.test.ts`。

**Verification:**
- 导出失败可追踪。
- 导出过程不创建 `ChangeLog`，不推进 `Version`。

### Task 7: Add ShareLink Schema And Domain Rules

**Objective:** 创建固定 Version / ExportRecord 只读分享链接模型。

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/*_add_share_links/migration.sql`
- Create: `apps/api/src/modules/share-links/share-link.ts`
- Create: `apps/api/src/modules/share-links/index.ts`
- Test: `apps/api/tests/modules/share-links/share-link.test.ts`

**Steps:**
1. 写失败测试：ShareLink 必须绑定 `versionId` 或 `exportRecordId`，不能两者都为空。
2. 写失败测试：过期、撤销、密码错误都拒绝访问。
3. 写失败测试：默认不允许实时 Branch 分享。
4. Prisma 添加 `ShareLink`：`id`、`tokenHash`、`mindMapId`、`versionId`、`exportRecordId`、`expiresAt`、`passwordHash`、`scopePayload`、`accessCount`、`revokedAt`、`createdAt`。
5. 实现 share link 状态判断 helper：active / expired / revoked / password_required / password_invalid。
6. Run: `DATABASE_URL='postgresql://user:pass@localhost:5432/ai_mind_map' pnpm --filter @ai-mind-map/api exec prisma validate --schema prisma/schema.prisma`。
7. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/share-links/share-link.test.ts`。

**Verification:**
- ShareLink 第一版只绑定固定 Version 或固定 ExportRecord。
- 过期和撤销逻辑由 domain helper 明确覆盖。

### Task 8: Implement Readonly Share Access

**Objective:** 允许访客只读查看固定版本图状态或固定导出内容，同时阻止所有越权能力。

**Files:**
- Create: `apps/api/src/modules/share-links/access-share-link.ts`
- Modify: `apps/api/src/modules/share-links/index.ts`
- Test: `apps/api/tests/e2e/share-link-readonly.test.ts`

**Steps:**
1. 写失败测试：有效 ShareLink 返回固定 Version 图状态。
2. 写失败测试：绑定 ExportRecord 的 ShareLink 返回固定导出内容和 content hash。
3. 写失败测试：访客不能调用 AI、深聊、导出、任务日志或未授权原文件访问。
4. 实现 `accessShareLink`：校验 token、状态、过期、密码；构造 `share_guest` subject；调用 `PermissionGate`。
5. 对 `versionId` 分支调用 `readVersionState`，对 `exportRecordId` 分支读取 `ExportRecord`。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/share-link-readonly.test.ts tests/modules/share-links/share-link.test.ts tests/modules/permissions/permission-gate.test.ts`。

**Verification:**
- ShareLink 不能访问未授权对象。
- 访客只读访问不触发任何 Runtime 或 CandidateChangeSet 流程。

### Task 9: Document Backup And Restore Boundary

**Objective:** 明确长期个人知识系统的备份、恢复和可重建边界。

**Files:**
- Create: `docs/superpowers/operations/backup-and-restore.md`
- Create: `scripts/check-backup-boundary.mjs`
- Test: `docs/superpowers/operations/backup-and-restore.md` manual review plus script execution

**Steps:**
1. 文档化必须备份：PostgreSQL、Prisma migrations、Snapshot、外部文件、ExportRecord、cc-switch 配置、环境变量模板。
2. 文档化可重建：向量索引、embedding outbox 派生状态、缓存、临时 Task 日志索引。
3. 写恢复顺序：恢复 PostgreSQL -> 校验 migrations -> 检查外部文件 -> 恢复 ExportRecord 文件 -> 重建向量索引 -> 恢复 cc-switch -> 运行一致性巡检。
4. 添加 `scripts/check-backup-boundary.mjs`，静态检查 schema 中关键模型存在：`Snapshot`、`Document`、`DocumentChunk`、`SourceRef`、`ExportRecord`、`ShareLink`、`VectorIndexEntry`。
5. Run: `node scripts/check-backup-boundary.mjs`。

**Verification:**
- 文档能指导从备份恢复到“可读导图 + 可追溯来源 + 可访问固定导出”的状态。
- 脚本能在关键模型缺失时失败。

### Task 10: Implement ConsistencyCheckTask Core

**Objective:** 巡检系统不变量并报告严重级别、对象 ID、原因和建议修复动作。

**Files:**
- Create: `apps/api/src/modules/consistency-check/consistency-check-task.ts`
- Create: `apps/api/src/modules/consistency-check/index.ts`
- Test: `apps/api/tests/integration/consistency-check.test.ts`

**Steps:**
1. 写失败测试：Branch 指向不存在 Version 报 critical。
2. 写失败测试：Version 不属于对应 MindMap 报 critical。
3. 写失败测试：TreeEdge 成环报 critical。
4. 写失败测试：SourceRef 指向不存在 DocumentChunk 报 warning 或 critical，按是否影响导图读取区分。
5. 写失败测试：applied CandidateChangeSet 没有 ChangeLog 报 critical。
6. 写失败测试：VectorIndexEntry 无法回到 PostgreSQL facts 报 warning，并建议重建索引。
7. 实现 repository port 和纯巡检 service。
8. Run: `pnpm --filter @ai-mind-map/api test -- tests/integration/consistency-check.test.ts`。

**Verification:**
- 巡检报告包含 `severity`、`objectType`、`objectId`、`reason`、`suggestedAction`。
- 向量索引问题不阻止 PostgreSQL 事实恢复，但必须可报告、可重建。

### Task 11: Implement Branch Compare Foundation

**Objective:** 支持从固定 Version 创建分支、在分支上修改、比较两个 Version，并将分支固定版本创建 ShareLink。

**Files:**
- Create: `apps/api/src/modules/branches/branch-exploration.ts`
- Create: `apps/api/src/modules/branches/index.ts`
- Test: `apps/api/tests/e2e/branch-compare-share.test.ts`

**Steps:**
1. 写失败测试：从固定 Version 创建新 Branch，新 Branch current version 指向起点 Version 或复制起点状态的首个分支 Version，按现有 Version 模型选择最小变更。
2. 写失败测试：在新 Branch 应用手动编辑或候选变更后，主分支固定 Version 不变化。
3. 写失败测试：比较两个 Version 返回新增、删除、修改节点摘要。
4. 写失败测试：分支上的固定 Version 可以创建 ShareLink。
5. 复用 `readVersionState` 做差异计算，不引入实时 Branch 分享。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/branch-compare-share.test.ts`。

**Verification:**
- 端到端流程通过：创建分支 -> 修改 -> 与主分支对比 -> 分享固定版本。
- 分支探索不污染主分支历史。

### Task 12: Phase 5 Quality Gate And Closeout

**Objective:** 增加 Phase 5 质量门禁并记录完成状态，便于 Phase 6 安全承接。

**Files:**
- Modify: `scripts/check-quality-gate.mjs`
- Modify: `README.md`
- Create: `docs/superpowers/plans/2026-06-19-phase-5-completion-record.md`
- Test: quality gate command

**Steps:**
1. 扩展 quality gate，检查 Phase 5 必需文件、Prisma models、PermissionGate action、ExportRecord、ShareLink、ConsistencyCheckTask、backup 文档。
2. README 更新 Phase 5 状态和核心命令。
3. 写 completion record：Completed Scope、Verification、Not In Scope。
4. Run: `pnpm --filter @ai-mind-map/api test`。
5. Run: `DATABASE_URL='postgresql://user:pass@localhost:5432/ai_mind_map' pnpm --filter @ai-mind-map/api exec prisma validate --schema prisma/schema.prisma`。
6. Run: `pnpm check`。
7. Run: quality gate command used by this repo for phase checks。

**Verification:**
- 全量 API 测试通过。
- Prisma schema validate 通过。
- `pnpm check` 通过，若存在无关历史问题，只在 completion record 中明确记录并附 targeted tests 结果。
- Phase 6 的 Managed CLI plan 可以直接依赖 `PermissionGate`、ShareLink 隔离和恢复 / 巡检边界。

## Completion Criteria

- Tasks 1-12 均完成并通过各自 targeted Vitest / Prisma validation / quality gate。
- `pnpm --filter @ai-mind-map/api test` 通过，或 completion record 明确记录任何无关历史失败与替代验证结果。
- `DATABASE_URL='postgresql://user:***@localhost:5432/ai_mind_map' pnpm --filter @ai-mind-map/api exec prisma validate --schema prisma/schema.prisma` 通过。
- `docs/superpowers/plans/2026-06-19-phase-5-completion-record.md` 记录 Completed Scope、Verification 和 Not In Scope。
- Phase 6 可安全依赖 `PermissionGate`、固定版本读取、ShareLink 只读隔离、备份恢复边界和一致性巡检。

## Execution Notes

- 每个 Task 完成后使用 subagent-driven-development 的两阶段 review：先 spec compliance，再 code quality。
- 不要让实现子代理重新解读整份计划；每次委派时只传当前 Task 的完整文本、相关文件路径和验证命令。
- 涉及 Prisma schema 的 Task 必须同时写 migration SQL 和 validate 命令。
- 若 `write_file` 或 TypeScript lint 报告已有 shared 文件错误，不要顺手修无关问题；优先以 targeted Vitest 和 Prisma validate 证明本任务正确。
- Windows Git Bash 环境使用 `/e/MYWORK` 作为 workdir，路径发现失败时优先 `rg --files`。
