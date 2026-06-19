# Phase 1 Next Execution Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 基于当前 Phase 0 项目骨架，推进到 Phase 1 的“创建导图 → 手动创建根节点 → 编辑节点 → 版本推进”最小正式数据闭环。

**Architecture:** 继续保持 TypeScript monorepo、Node.js API、Prisma/PostgreSQL、Vitest 的 Phase 0 技术路线。Phase 1 的所有正式写入必须围绕 `MindMap`、`Branch`、`Version`、`Node`、`TreeEdge`、`ChangeLog` 和 `Snapshot` 建模，用户手动编辑不经过 `CandidateChangeSet`，但必须写入 `ChangeLog` 并原子推进 `Branch.current_version_id`。

**Tech Stack:** React + TypeScript + Vite PWA shell、Node.js + TypeScript API、Prisma、PostgreSQL/pgvector baseline、Vitest、Phase 0 quality gate。

---

## 当前项目进度判断

> Completion record: `docs/superpowers/plans/2026-06-12-phase-1-completion-record.md` records the implemented Phase 1 minimum manual mind-map loop and verification results.

### 已完成基础

- `README.md` 已记录 Phase 0 技术栈、启动入口、数据库迁移入口、质量门禁入口，以及 Phase 1 当前能力和限制。
- `docs/superpowers/decisions/0001-tech-stack.md` 已接受 TypeScript 全栈、Prisma/PostgreSQL、Redis/BullMQ、S3/MinIO、pgvector、cc-switch Direct Proxy first 的技术路线。
- `apps/api/prisma/schema.prisma` 已包含 Phase 1 领域模型：`MindMap`、`Branch`、`Version`、`Node`、`TreeEdge`、`ChangeLog`、`Snapshot`。
- `apps/api/src/domain/` 已包含 operation、graph validator、mind map service、versioned mutation service、node service、graph service、snapshot service 和 Prisma adapter。
- `apps/api/src/api/index.ts` 和 `apps/api/src/main.ts` 已接入最小手动导图 API handler 与 HTTP server composition。
- `apps/api/src/shared/errors.ts` 和 `apps/api/src/shared/request-context.ts` 已提供 Phase 1 可复用的错误分类和 request id 基础。
- `docs/superpowers/validation/` 已有 cc-switch、导图渲染、文档解析验证记录，可作为 Phase 0 验收依据。

### 下一阶段优先级

1. Phase 2：实现 `CandidateChangeSet`、候选变更预览、部分应用和采纳 gate。
2. Phase 3：接入 Chat Mode Agent、AI Runtime、cc-switch / Direct Proxy 编排。
3. Phase 4：实现文档导入、SourceRef、DocumentChunk、embedding 和语义检索。

---

## Phase Gate 0: 开始 Phase 1 前确认

**Objective:** 确认 Phase 0 基础仍可作为 Phase 1 开发基线。

**Files:**
- Read: `README.md`
- Read: `docs/superpowers/decisions/0001-tech-stack.md`
- Read: `apps/api/prisma/schema.prisma`
- Read: `apps/api/src/shared/errors.ts`
- Read: `apps/api/src/shared/request-context.ts`

**Steps:**
1. 运行 `pnpm check`，确认 Phase 0 quality gate 通过。
2. 如果依赖已安装，运行 `pnpm test:unit`；如果未安装，只记录 `pnpm check` 结果，不声称 Vitest 已执行。
3. 确认 `apps/api/prisma/schema.prisma` 仍只有 Phase 0 smoke 表，避免重复创建已存在领域模型。
4. 确认后续实现继续复用 `AppError` 的 `validation_error` 和 `conflict_error`。

**Verification:**
- `pnpm check` 输出通过。
- Phase 1 schema 尚未存在，计划可从 Task 1 开始执行。

---

### Task 1: Add Phase 1 Prisma Schema

**Objective:** 定义 MindMap、Branch、Version、Node、TreeEdge、ChangeLog、Snapshot 的数据库模型。

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/<timestamp>_phase_1_domain_versioning/migration.sql`

**Steps:**
1. 在 `schema.prisma` 中保留 `SchemaVersion`，新增 `MindMap`、`Branch`、`Version`、`Node`、`TreeEdge`、`ChangeLog`、`Snapshot` models。
2. 字段使用 Prisma camelCase，数据库列继续使用 snake_case `@map` / `@@map`。
3. 为所有正式业务对象添加 `createdAt`、`updatedAt` 和可选 `deletedAt`。
4. `Branch.currentVersionId` 允许初始创建事务内延迟设置，但完成创建后必须指向存在的 `Version`。
5. `TreeEdge` 添加同一 `versionId + childNodeId` 的唯一约束，表达“同一版本非根节点只有一个主父节点”。
6. `ChangeLog` 包含 `mindMapId`、`branchId`、`baseVersionId`、`newVersionId`、`source`、`operations` JSON、`idempotencyKey`。
7. `Snapshot` 包含 `versionId` 唯一约束、`graphState` JSON、`contentHash`。

**Verification:**
- Run: `pnpm db:generate`
- Expected: Prisma client generation succeeds after dependencies are installed.
- Run: `pnpm db:deploy`
- Expected: migration applies against local PostgreSQL after `pnpm dev:infra` is running.

---

### Task 2: Define Domain Operation Types

**Objective:** 固定 Phase 1 手动变更 operation 契约，供 ChangeLog、服务和测试共用。

**Files:**
- Create: `apps/api/src/domain/operations.ts`
- Modify: `apps/api/src/domain/index.ts`
- Test: `apps/api/tests/domain/operations.test.ts`

**Steps:**
1. 定义 `ManualOperationSource = 'user_manual'`。
2. 定义 `CreateRootNodeOperation`，包含 `type: 'create_root_node'`、`nodeId`、`title`、可选 `summary` / `body`。
3. 定义 `EditNodeOperation`，包含 `type: 'edit_node'`、`nodeId`、`patch`。
4. 定义 `MoveNodeOperation`，包含 `type: 'move_node'`、`nodeId`、`newParentNodeId`、`sortOrder`。
5. 导出 `ManualGraphOperation` union 和 `assertManualOperation` 轻量校验函数。
6. 单元测试覆盖合法 operation、缺失 `type`、未知 `type`、空标题等基础契约。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/operations.test.ts`
- Expected: operation contract tests pass.

---

### Task 3: Implement Graph Validator

**Objective:** 用纯函数校验节点存在性、root 规则和 TreeEdge 成环风险。

**Files:**
- Create: `apps/api/src/domain/graph-validator.ts`
- Test: `apps/api/tests/domain/graph-validator.test.ts`

**Steps:**
1. 定义 `GraphNodeRef`、`GraphTreeEdgeRef` 和 `GraphValidationInput` 类型。
2. 实现 `validateNodeExists(nodeId, nodes)`，缺失时抛出 `AppError({ code: 'validation_error' })`。
3. 实现 `validateNoCycle(edges, candidateEdge)`，用 DFS 或 parent walk 检查直接/间接成环。
4. 实现 `validateSingleRoot(edges, rootNodeId)`，确保根节点没有 parent。
5. 测试覆盖合法树、父节点缺失、子节点缺失、直接成环、间接成环、root 有父节点。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/graph-validator.test.ts`
- Expected: graph validator tests pass.

---

### Task 4: Build MindMap Creation Service

**Objective:** 创建导图时同步创建默认 Branch 和初始 Version。

**Files:**
- Create: `apps/api/src/domain/mind-map-service.ts`
- Test: `apps/api/tests/domain/mind-map-service.test.ts`

**Steps:**
1. 定义 `CreateMindMapInput`，包含 `title`、可选 `defaultModeId`、`createdBy`。
2. 通过依赖注入接收一个最小 repository 接口，避免单元测试必须连接数据库。
3. 实现 `createMindMap` 编排：创建 MindMap → 创建 Branch → 创建初始 Version → 更新 Branch.currentVersionId。
4. 确保返回对象包含 `mindMapId`、`branchId`、`initialVersionId`。
5. 测试 repository 调用顺序和返回结果。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/mind-map-service.test.ts`
- Expected: service orchestration tests pass.

---

### Task 5: Build Versioned Mutation Service

**Objective:** 抽象“校验 base_version → 应用正式变更 → 写 ChangeLog → 创建 Version → 更新 Branch”的事务编排。

**Files:**
- Create: `apps/api/src/domain/versioned-mutation-service.ts`
- Test: `apps/api/tests/domain/versioned-mutation-service.test.ts`

**Steps:**
1. 定义 `VersionedMutationInput`，包含 `mindMapId`、`branchId`、`baseVersionId`、`idempotencyKey`、`operations`。
2. 定义 repository transaction 接口：读取 branch、查找 existing ChangeLog by idempotency key、应用节点/边写入、创建 ChangeLog、创建 Version、条件更新 Branch。
3. 如果 branch 当前版本不等于 `baseVersionId`，抛出 `conflict_error`。
4. 如果 idempotency key 已存在，直接返回已有 `newVersionId`，不重复创建版本。
5. 如果条件更新 Branch 失败，抛出 `conflict_error`。
6. 测试覆盖成功路径、base version 冲突、幂等重复提交、branch 原子更新失败。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/versioned-mutation-service.test.ts`
- Expected: versioned mutation tests pass.

---

### Task 6: Implement Create Root Node Flow

**Objective:** 打通创建根节点的正式写入流程，并生成新 Version。

**Files:**
- Create/Modify: `apps/api/src/domain/node-service.ts`
- Test: `apps/api/tests/domain/node-service.test.ts`

**Steps:**
1. 定义 `CreateRootNodeInput`，包含 `mindMapId`、`branchId`、`baseVersionId`、`title`、可选内容字段、`idempotencyKey`。
2. 校验标题非空。
3. 组装 `CreateRootNodeOperation`。
4. 调用 `versioned-mutation-service` 写入 Node、root TreeEdge、ChangeLog、Version、Branch 指针。
5. 返回 `nodeId` 和 `newVersionId`。
6. 测试覆盖成功创建、空标题失败、base version 冲突透传、幂等重复提交。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/node-service.test.ts`
- Expected: create root node tests pass.

---

### Task 7: Implement Edit Node Flow

**Objective:** 支持用户手动编辑节点标题、摘要、正文、状态和标签。

**Files:**
- Modify: `apps/api/src/domain/node-service.ts`
- Test: `apps/api/tests/domain/node-service.test.ts`

**Steps:**
1. 定义 `EditNodeInput`，包含 `nodeId`、`patch`、`baseVersionId`、`idempotencyKey`。
2. 校验 patch 至少包含一个允许字段。
3. 校验如果包含标题，标题不能为空。
4. 组装 `EditNodeOperation`。
5. 调用 `versioned-mutation-service` 推进版本。
6. 测试覆盖合法编辑、空 patch、空标题、重复 idempotency key。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/node-service.test.ts`
- Expected: edit node tests pass.

---

### Task 8: Implement Move Node Flow

**Objective:** 支持移动节点和调整同级排序，同时阻止成环。

**Files:**
- Create/Modify: `apps/api/src/domain/graph-service.ts`
- Test: `apps/api/tests/domain/graph-service.test.ts`

**Steps:**
1. 定义 `MoveNodeInput`，包含 `nodeId`、`newParentNodeId`、`sortOrder`、`baseVersionId`、`idempotencyKey`。
2. 读取当前版本节点和边快照。
3. 调用 `graph-validator` 校验节点存在且不会形成环。
4. 组装 `MoveNodeOperation`。
5. 调用 `versioned-mutation-service` 推进版本。
6. 测试覆盖合法移动、移动到子孙节点、缺失父节点、版本冲突。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/graph-service.test.ts`
- Expected: move node tests pass.

---

### Task 9: Add Snapshot Service

**Objective:** 保存和读取重要版本的完整图状态，为历史重建和恢复打基础。

**Files:**
- Create: `apps/api/src/domain/snapshot-service.ts`
- Test: `apps/api/tests/domain/snapshot-service.test.ts`

**Steps:**
1. 定义 `GraphSnapshotState`，包含 nodes、treeEdges、metadata。
2. 使用 Node.js `crypto` 对稳定序列化后的图状态生成 `contentHash`。
3. 实现 `createSnapshot(versionId, graphState)`。
4. 实现 `readSnapshot(versionId)`。
5. 测试覆盖 hash 稳定性、保存参数、读取还原。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/snapshot-service.test.ts`
- Expected: snapshot service tests pass.

---

### Task 10: Wire Minimal API Routes

**Objective:** 暴露 Phase 1 最小手动导图 API，支持后续前端和 E2E 调用。

**Files:**
- Modify/Create: `apps/api/src/api/index.ts`
- Modify/Create: `apps/api/src/main.ts`
- Test: `apps/api/tests/e2e/phase-1-manual-flow.test.ts`

**Steps:**
1. 增加 `POST /mind-maps` 创建导图。
2. 增加 `POST /mind-maps/:mindMapId/branches/:branchId/root-node` 创建根节点。
3. 增加 `PATCH /mind-maps/:mindMapId/nodes/:nodeId` 编辑节点。
4. 增加 `POST /mind-maps/:mindMapId/nodes/:nodeId/move` 移动节点。
5. API 层统一创建 request context，并用 `toApiErrorResponse` 输出错误。
6. E2E 测试覆盖创建导图 → 创建根节点 → 编辑节点 → 版本推进。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/phase-1-manual-flow.test.ts`
- Expected: minimal manual flow passes.

---

### Task 11: Update Quality Gate and README

**Objective:** 将 Phase 1 新增文件、命令和完成状态纳入可重复验证入口。

**Files:**
- Modify: `scripts/check-quality-gate.mjs`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/phase-01-domain-versioning.md` 或新增完成记录小节

**Steps:**
1. 在 quality gate 中加入 Phase 1 必需文件路径检查。
2. README 增加 Phase 1 当前能力：创建导图、根节点、编辑节点、版本推进。
3. README 明确 CandidateChangeSet、AI Runtime、文档导入仍未实现。
4. 在 Phase 1 计划中标注已完成任务或链接到实现记录。
5. 运行 `pnpm check`。

**Verification:**
- Run: `pnpm check`
- Expected: Phase 0 + Phase 1 gate passes.

---

## Phase 1 完成标准

- `apps/api/prisma/schema.prisma` 包含 Phase 1 核心领域模型。
- 创建 MindMap 会同步创建默认 Branch 和初始 Version。
- 创建根节点、编辑节点、移动节点都写入 ChangeLog、创建新 Version 并更新 Branch 指针。
- 重复 `idempotencyKey` 不重复创建正式结果。
- `baseVersionId` 冲突返回 `conflict_error`。
- TreeEdge 成环操作返回 `validation_error`，不会写入正式数据。
- Snapshot 可保存并读取完整图状态。
- `pnpm check` 通过；依赖安装后，Phase 1 相关 Vitest 测试通过。

## 暂不进入的范围

- 不实现 `CandidateChangeSet`，留给 Phase 2。
- 不接入 cc-switch 或 AI Runtime，留给 Phase 3。
- 不实现文档导入、SourceRef、embedding 或语义检索，留给 Phase 4。
- 不实现 ShareLink、AI Markdown 导出、PermissionGate 完整策略，留给 Phase 5。
- 不实现 Managed CLI Runtime，留给 Phase 6。
