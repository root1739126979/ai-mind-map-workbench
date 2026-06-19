# Phase 1 Domain Services Next Execution Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 在已新增 Phase 1 Prisma schema 和迁移的基础上，继续实现领域 operation、图校验、版本化写入服务、最小 API 和质量门禁，完成“创建导图 → 手动创建根节点 → 编辑节点 → 版本推进”的正式数据闭环。

**Architecture:** 继续把 PostgreSQL 作为正式事实来源，先用纯 TypeScript 领域服务固定不变量，再接 Prisma repository 和 API 边界。所有手动正式编辑必须写入 `ChangeLog`、创建新 `Version`、原子更新 `Branch.currentVersionId`，并用 `idempotencyKey` 与 `baseVersionId` 处理重试和并发冲突。

**Tech Stack:** TypeScript monorepo、Node.js API modular monolith、Prisma/PostgreSQL、Vitest、Phase 0 quality gate。

---

## 当前项目进度判断

### 已落地

- `docs/superpowers/specs/2026-06-01-ai-mind-map-workbench-design.md` 已明确核心安全主线：正式导图状态必须经过 `ChangeLog -> Version -> Branch`，AI 写入后续必须经过 `CandidateChangeSet`。
- `docs/superpowers/plans/phase-01-domain-versioning.md` 和 `docs/superpowers/plans/2026-06-12-next-phase-1-execution-plan.md` 已将 Phase 1 拆成 schema、operation、validator、service、API 和 quality gate。
- `apps/api/prisma/schema.prisma` 已包含 `MindMap`、`Branch`、`Version`、`Node`、`TreeEdge`、`ChangeLog`、`Snapshot` 模型。
- `apps/api/prisma/migrations/20260612000000_phase_1_domain_versioning/migration.sql` 已包含对应 SQL 表、索引、外键和 `schema_versions` 更新。
- `apps/api/src/shared/errors.ts` 和 `apps/api/src/shared/request-context.ts` 已可复用在领域服务和 API 错误输出中。

### 尚未落地

- `apps/api/src/domain/index.ts` 仍是 placeholder，没有导出 Phase 1 operation、validator 或 service。
- `apps/api/tests/domain/` 尚不存在，Phase 1 领域规则没有单元测试覆盖。
- `apps/api/src/api/index.ts` 尚未暴露 mind map / node 手动编辑 API。
- `scripts/check-quality-gate.mjs` 仍只检查 Phase 0 文件，没有纳入 Phase 1 领域文件与测试。
- `README.md` 仍描述 Phase 0 skeleton，没有说明 Phase 1 schema 已开始、服务/API 未完成。

### 进度结论

当前处于 Phase 1 Task 1 已基本完成、Task 2 尚未开始的状态。下一步不应进入 Phase 2 `CandidateChangeSet`，而应完成 Phase 1 领域服务闭环，并在每个任务后运行最小相关测试。

---

## Phase Gate A: 固化当前 schema 基线

**Objective:** 确认 Phase 1 schema 和迁移能作为后续领域服务的开发基线。

**Files:**
- Read: `apps/api/prisma/schema.prisma`
- Read: `apps/api/prisma/migrations/20260612000000_phase_1_domain_versioning/migration.sql`
- Read: `docs/superpowers/specs/2026-06-01-ai-mind-map-workbench-design.md`

**Steps:**
1. 检查 `MindMap.currentMainBranchId`、`Branch.currentVersionId`、`TreeEdge(versionId, childNodeId)`、`ChangeLog(branchId, idempotencyKey)` 约束仍存在。
2. 检查 migration 与 Prisma schema 字段名保持一致。
3. 运行 `pnpm check`，确认当前无依赖 quality gate 仍可通过。
4. 如果本地依赖已安装，运行 `pnpm db:generate`；如果未安装，不声称 Prisma client 已生成。

**Verification:**
- `pnpm check` passes。
- `apps/api/prisma/schema.prisma` 与 migration 没有明显字段漂移。

---

### Task 1: Add Domain Operation Contract

**Objective:** 固定 Phase 1 手动变更 operation 类型和运行时轻量校验。

**Files:**
- Create: `apps/api/src/domain/operations.ts`
- Modify: `apps/api/src/domain/index.ts`
- Create: `apps/api/tests/domain/operations.test.ts`

**Steps:**
1. 新建 `operations.ts`，定义 `ManualOperationSource = 'user_manual'`。
2. 定义 `CreateRootNodeOperation`，字段为 `type: 'create_root_node'`、`nodeId`、`title`、可选 `summary`、`body`、`aiSummary`、`tags`。
3. 定义 `EditNodeOperation`，字段为 `type: 'edit_node'`、`nodeId`、`patch`，patch 只允许标题、摘要、正文、AI 摘要、状态、标签。
4. 定义 `MoveNodeOperation`，字段为 `type: 'move_node'`、`nodeId`、`newParentNodeId`、`sortOrder`。
5. 导出 `ManualGraphOperation` union 和 `assertManualOperation(operation)`。
6. 在 `index.ts` 中导出 operation 类型和校验函数。
7. 写 Vitest 覆盖合法 operation、未知 type、空标题、空 edit patch、非法 tags。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/operations.test.ts`
- Expected: operation contract tests pass。

---

### Task 2: Add Pure Graph Validator

**Objective:** 用纯函数校验节点存在性、root 规则、单主父和 TreeEdge 成环风险。

**Files:**
- Create: `apps/api/src/domain/graph-validator.ts`
- Create: `apps/api/tests/domain/graph-validator.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `GraphNodeRef`、`GraphTreeEdgeRef` 和 `CandidateTreeEdgeRef` 类型。
2. 实现 `validateNodeExists(nodeId, nodes)`，缺失时抛 `AppError`，code 为 `validation_error`。
3. 实现 `validateSingleRoot(rootNodeId, edges)`，确保 root 没有 parent。
4. 实现 `validateSinglePrimaryParent(versionId, childNodeId, edges)`，与数据库唯一约束保持一致。
5. 实现 `validateNoCycle(edges, candidateEdge)`，用 parent walk 或 DFS 阻止直接/间接成环。
6. 测试覆盖合法树、父节点缺失、子节点缺失、root 有父节点、直接成环、间接成环。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/graph-validator.test.ts`
- Expected: graph validator tests pass。

---

### Task 3: Build MindMap Creation Service

**Objective:** 创建导图时同步创建默认主分支和初始版本。

**Files:**
- Create: `apps/api/src/domain/mind-map-service.ts`
- Create: `apps/api/tests/domain/mind-map-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `CreateMindMapInput`，包含 `title`、可选 `defaultModeId`、`createdBy`。
2. 定义 `MindMapCreationRepository` 接口，包含 create mind map、create branch、create version、set current version、set current main branch。
3. 实现 `createMindMap(input, repository)`，校验标题非空。
4. 按顺序创建 MindMap、Branch、Version，再回写 `Branch.currentVersionId` 和 `MindMap.currentMainBranchId`。
5. 返回 `mindMapId`、`branchId`、`initialVersionId`。
6. 测试 repository 调用顺序、空标题失败、返回结构稳定。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/mind-map-service.test.ts`
- Expected: mind map service tests pass。

---

### Task 4: Build Versioned Mutation Service

**Objective:** 抽象正式编辑事务编排，统一处理 base version、幂等和分支原子推进。

**Files:**
- Create: `apps/api/src/domain/versioned-mutation-service.ts`
- Create: `apps/api/tests/domain/versioned-mutation-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `VersionedMutationInput`，包含 `mindMapId`、`branchId`、`baseVersionId`、`idempotencyKey`、`operations`、`createdBy`。
2. 定义 repository 接口，包含 transaction、get branch、find changelog by idempotency key、apply operations、create version、create changelog、compare-and-set branch version。
3. 如果发现相同 `idempotencyKey` 的 `ChangeLog`，直接返回已有 `newVersionId`。
4. 如果 `Branch.currentVersionId !== baseVersionId`，抛 `conflict_error`。
5. 在事务内应用 operations、创建新 Version、创建 ChangeLog、条件更新 Branch。
6. 如果条件更新 Branch 返回失败，抛 `conflict_error`，不保留部分正式写入。
7. 测试覆盖成功路径、幂等重复提交、base version 冲突、CAS 更新失败。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/versioned-mutation-service.test.ts`
- Expected: versioned mutation tests pass。

---

### Task 5: Build Node Service Manual Flows

**Objective:** 用 versioned mutation service 实现创建根节点和编辑节点。

**Files:**
- Create: `apps/api/src/domain/node-service.ts`
- Create: `apps/api/tests/domain/node-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `CreateRootNodeInput`，包含 `mindMapId`、`branchId`、`baseVersionId`、`title`、可选内容字段、`idempotencyKey`。
2. 实现 `createRootNode`：校验标题、生成 node id、组装 `CreateRootNodeOperation`，调用 versioned mutation。
3. 定义 `EditNodeInput`，包含 `mindMapId`、`branchId`、`nodeId`、`baseVersionId`、`patch`、`idempotencyKey`。
4. 实现 `editNode`：校验 patch、组装 `EditNodeOperation`，调用 versioned mutation。
5. 测试覆盖创建根节点成功、空标题失败、编辑成功、空 patch 失败、幂等返回透传。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/node-service.test.ts`
- Expected: node service tests pass。

---

### Task 6: Build Graph Service Move Flow

**Objective:** 支持移动节点和调整排序，并阻止树结构成环。

**Files:**
- Create: `apps/api/src/domain/graph-service.ts`
- Create: `apps/api/tests/domain/graph-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `MoveNodeInput`，包含 `mindMapId`、`branchId`、`baseVersionId`、`nodeId`、`newParentNodeId`、`sortOrder`、`idempotencyKey`。
2. 定义 repository 接口，用于读取当前版本 nodes 和 tree edges。
3. 调用 graph validator 校验节点存在和不会形成环。
4. 组装 `MoveNodeOperation` 并调用 versioned mutation。
5. 测试覆盖合法移动、缺失父节点、移动到子孙节点、versioned mutation 冲突透传。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/graph-service.test.ts`
- Expected: graph service tests pass。

---

### Task 7: Add Snapshot Service

**Objective:** 保存和读取重要版本完整图状态，为恢复和历史重建打基础。

**Files:**
- Create: `apps/api/src/domain/snapshot-service.ts`
- Create: `apps/api/tests/domain/snapshot-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `GraphSnapshotState`，包含 nodes、treeEdges、metadata。
2. 实现稳定 JSON 序列化，确保相同图状态生成同一 `contentHash`。
3. 使用 Node.js `crypto.createHash('sha256')` 生成 hash。
4. 实现 `createSnapshot(versionId, graphState, repository)`。
5. 实现 `readSnapshot(versionId, repository)`。
6. 测试覆盖 hash 稳定性、保存参数、读取还原。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/snapshot-service.test.ts`
- Expected: snapshot service tests pass。

---

### Task 8: Add Prisma Repository Adapter

**Objective:** 将领域服务连接到 Prisma，同时保持领域规则可单元测试。

**Files:**
- Create: `apps/api/src/domain/prisma-domain-repository.ts`
- Create: `apps/api/tests/domain/prisma-domain-repository.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义最小 Prisma client shape，避免测试强依赖真实数据库。
2. 实现创建 MindMap / Branch / Version 的 repository 方法。
3. 实现 idempotency lookup、operation application、ChangeLog 写入和 Branch CAS 更新方法。
4. `CreateRootNodeOperation` 应写入 Node 和 root TreeEdge。
5. `EditNodeOperation` 应更新 Node 允许字段。
6. `MoveNodeOperation` 应在新 Version 下写入新的 TreeEdge 状态或按当前版本复制后调整。
7. 单元测试用 fake Prisma client 验证方法参数，不连接数据库。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/prisma-domain-repository.test.ts`
- Expected: repository adapter tests pass。

---

### Task 9: Wire Minimal API Routes

**Objective:** 暴露 Phase 1 最小手动导图 API，供前端和后续 E2E 使用。

**Files:**
- Modify: `apps/api/src/api/index.ts`
- Modify: `apps/api/src/main.ts`
- Create: `apps/api/tests/api/phase-1-manual-flow.test.ts`

**Steps:**
1. 暴露 `POST /mind-maps`，调用 `createMindMap`。
2. 暴露 `POST /mind-maps/:mindMapId/branches/:branchId/root-node`，调用 `createRootNode`。
3. 暴露 `PATCH /mind-maps/:mindMapId/branches/:branchId/nodes/:nodeId`，调用 `editNode`。
4. 暴露 `POST /mind-maps/:mindMapId/branches/:branchId/nodes/:nodeId/move`，调用 `moveNode`。
5. API 层统一生成 request context，并用 `toApiErrorResponse` 输出 `validation_error` / `conflict_error`。
6. API 测试用 fake services 覆盖路由参数、错误映射和成功响应，不要求真实 PostgreSQL。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/api/phase-1-manual-flow.test.ts`
- Expected: minimal API route tests pass。

---

### Task 10: Add Phase 1 Quality Gate

**Objective:** 将 Phase 1 核心文件、测试和 README 状态纳入无依赖质量门禁。

**Files:**
- Modify: `scripts/check-quality-gate.mjs`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/2026-06-12-next-phase-1-execution-plan.md`

**Steps:**
1. 在 quality gate required paths 中加入 Phase 1 domain files 和 tests。
2. 检查 `apps/api/prisma/schema.prisma` 包含 `MindMap`、`Branch`、`Version`、`ChangeLog`、`Snapshot`。
3. README 增加 Phase 1 当前能力和限制：schema/领域服务/API 的完成状态，明确 CandidateChangeSet、AI Runtime、文档导入仍未实现。
4. 在既有 Phase 1 execution plan 中增加完成记录或链接到本计划。
5. 运行 `pnpm check`。

**Verification:**
- Run: `pnpm check`
- Expected: Phase 0 + Phase 1 quality gate passes。

---

## Phase 1 完成标准

- `apps/api/src/domain/` 不再只是 placeholder，包含 operation、graph validator、mind map service、versioned mutation service、node service、graph service、snapshot service 和 Prisma adapter。
- 手动创建根节点、编辑节点、移动节点都会生成 `ChangeLog`、新 `Version` 并推进 `Branch.currentVersionId`。
- `idempotencyKey` 重复提交不会重复创建正式结果。
- `baseVersionId` 不匹配返回 `conflict_error`。
- TreeEdge 成环、缺失节点、空标题、空 patch 返回 `validation_error`。
- 最小 API 路由可调用领域服务并输出统一错误结构。
- `pnpm check` 通过；依赖安装后，Phase 1 相关 Vitest 测试通过。

## 暂不进入的范围

- 不实现 `CandidateChangeSet`、候选变更部分应用或 AI 输出 schema，留给 Phase 2。
- 不接入 cc-switch、Direct Proxy Runtime、Managed CLI Runtime 或 AgentRun，留给 Phase 3 / Phase 6。
- 不实现文档上传、DocumentChunk、SourceRef、embedding 或语义检索，留给 Phase 4。
- 不实现导出、ShareLink、PermissionGate 完整策略和恢复 UI，留给 Phase 5。
- 不新增前端导图交互，除非 Phase 1 API 已完成并需要最小手动验证入口。
