# Phase 2 Candidate Change Gate Next Execution Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 在已完成的 Phase 1 版本主链之上，实现 `CandidateChangeSet` 安全闸门的最小可靠闭环。

**Architecture:** Phase 2 只允许 AI、文档解析或后端自动建议先写入候选变更，不允许直接修改正式导图。候选应用必须复用 Phase 1 的 `VersionedMutationService` / Prisma repository 事务边界，确保 `CandidateChangeSet -> CandidateOperation -> ChangeLog -> Version -> Branch` 原子推进，并在 `baseVersionId` 冲突时返回 `conflict_error`。

**Tech Stack:** TypeScript monorepo、Node.js API、Prisma/PostgreSQL、Vitest、Phase 1 domain services、`AppError` 标准错误类型。

---

## Current Progress Judgment

当前项目已经完成 Phase 1 最小手动导图闭环，依据：

- `docs/superpowers/plans/2026-06-12-phase-1-completion-record.md` 记录 Phase 1 Task 10 已完成。
- `apps/api/prisma/schema.prisma` 已包含 `MindMap`、`Branch`、`Version`、`Node`、`TreeEdge`、`ChangeLog`、`Snapshot`。
- `apps/api/src/domain/` 已包含 operation schema、graph validator、mind map / node / graph / snapshot service、versioned mutation service 和 Prisma repository adapter。
- `apps/api/tests/domain/` 与 `apps/api/tests/api/phase-1-manual-flow.test.ts` 已覆盖手动创建、编辑、移动和版本推进。
- README 明确 `CandidateChangeSet`、AI Runtime、文档导入仍在 Phase 1 范围外。

因此下一步应进入 Phase 2，不再补写 Phase 1 的重复计划。Phase 2 的第一目标不是接入真实 AI，而是先建立候选变更数据模型、操作契约、预览和应用事务，让后续 Phase 3/4 的 AI 与文档导入都只能通过这个 gate。

## Phase Gate

Phase 2 完成前必须满足：

- `CandidateChangeSet` 绑定 `mindMapId`、`branchId`、`baseVersionId`、目标范围、来源和状态。
- `CandidateOperation` 拥有严格 payload schema，未知 operation type 或未知字段返回 `validation_error` / `parse_error`。
- 候选预览不写入 `Node`、`TreeEdge`、`ChangeLog`、`Version`、`Branch`。
- 全量应用和部分应用在一个事务内更新正式图、写 `ChangeLog`、创建 `Version`、推进 `Branch.currentVersionId`、更新候选状态。
- `Branch.currentVersionId !== CandidateChangeSet.baseVersionId` 时应用返回 `conflict_error`，不得产生部分正式写入。
- `applied` 或 `partially_applied` 的候选操作必须能追溯到对应 `ChangeLog` / `Version`。
- 拒绝、supersede、编辑后应用都不能绕过 operation schema 校验。

## Not In Scope

- 不接入 cc-switch、Direct Proxy Runtime 或真实 AI 调用，留给 Phase 3。
- 不实现节点深聊、`ChatThread`、`ChatMessage`、`ModePreset`、`AgentProfile`。
- 不实现文档上传、`DocumentChunk`、`SourceRef`、embedding 或语义搜索，留给 Phase 4。
- 不实现完整 `PermissionGate`、分享、导出、恢复巡检，留给 Phase 5；本阶段只保留候选应用调用点。
- 不实现 Managed CLI Runtime，留给 Phase 6。
- 不做前端复杂候选 diff UI；本阶段最多暴露 API 返回可渲染预览结构。

---

### Task 1: Add Candidate Prisma Models

**Objective:** 为候选变更集合和候选操作建立 PostgreSQL/Prisma 持久化模型。

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20260612010000_phase_2_candidate_change_gate/migration.sql`
- Test: `apps/api/tests/domain/candidate-repository.test.ts`

**Steps:**
1. 在 `schema.prisma` 添加 `CandidateChangeSet` 模型，字段至少包含 `id`、`mindMapId`、`branchId`、`baseVersionId`、`targetScope`、`source`、`status`、`supersededById`、`createdBy`、`createdAt`、`updatedAt`、`deletedAt`。
2. 在 `schema.prisma` 添加 `CandidateOperation` 模型，字段至少包含 `id`、`candidateChangeSetId`、`operationType`、`payload`、`sortOrder`、`status`、`appliedChangeLogId`、`errorCode`、`errorMessage`、`editedBy`、`editedAt`、`createdAt`、`updatedAt`。
3. 为 `CandidateChangeSet` 建立到 `MindMap`、`Branch`、`Version`、自身 supersede 关系的外键。
4. 为 `CandidateOperation` 建立到 `CandidateChangeSet` 和可选 `ChangeLog` 的外键。
5. 添加索引：`[mindMapId]`、`[branchId]`、`[baseVersionId]`、`[status]`、`[candidateChangeSetId, sortOrder]`。
6. 写 repository 测试，先断言当前 repository 不存在候选保存能力，测试应失败。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-repository.test.ts`
- Expected before implementation: FAIL because repository is missing.
- Expected after implementation: candidate records can be created and queried with ordered operations.

---

### Task 2: Implement Candidate Repository Adapter

**Objective:** 提供候选变更创建、读取和状态更新的 Prisma adapter，避免业务服务直接散落 Prisma 调用。

**Files:**
- Create: `apps/api/src/domain/candidate-repository.ts`
- Modify: `apps/api/src/domain/prisma-domain-repository.ts`
- Modify: `apps/api/src/domain/index.ts`
- Test: `apps/api/tests/domain/candidate-repository.test.ts`

**Steps:**
1. 定义 `CandidateChangeSetRecord`、`CandidateOperationRecord`、`CreateCandidateChangeSetRecordInput`、`UpdateCandidateStatusInput`。
2. 在 `PrismaDomainRepository` 中实现 `createCandidateChangeSet(input)`，同事务写 set 和 ordered operations。
3. 实现 `getCandidateChangeSet(id)`，返回 set 和按 `sortOrder` 排序的 operations。
4. 实现 `updateCandidateState(input)`，只更新候选状态，不修改正式图。
5. 实现 `markCandidateOperationsApplied(input)`，记录 applied operation 与 `ChangeLog` 的关系。
6. 导出 repository 类型，保持 Phase 1 domain exports 风格一致。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-repository.test.ts`
- Expected: repository tests pass.

---

### Task 3: Define Candidate Operation Schema

**Objective:** 固定 AI/自动建议可提交的候选操作契约，并拒绝未知字段。

**Files:**
- Create: `apps/api/src/domain/candidate-operation-schema.ts`
- Create: `apps/api/tests/domain/candidate-operation-schema.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `CandidateOperationPayload` union，第一版只支持：`create_node`、`edit_node`、`move_node`。
2. `create_node` payload 包含 `nodeId`、`parentNodeId`、`sortOrder`、`title`、可选 `summary`、`body`、`aiSummary`、`tags`。
3. `edit_node` payload 包含 `nodeId` 和非空 `patch`，patch 字段沿用 Phase 1 `EditNodePatch`。
4. `move_node` payload 包含 `nodeId`、`newParentNodeId`、`sortOrder`。
5. 实现 `assertCandidateOperationPayload(operation)`，拒绝非对象、未知 type、缺字段、额外字段、空标题、空 patch、非法 tags、非法 sortOrder。
6. 测试覆盖每个合法 payload 和每类失败 case。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-operation-schema.test.ts`
- Expected: schema tests pass.

---

### Task 4: Add Candidate State Machine

**Objective:** 明确候选集合和候选操作的允许状态转换。

**Files:**
- Create: `apps/api/src/domain/candidate-state-machine.ts`
- Create: `apps/api/tests/domain/candidate-state-machine.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 set 状态：`pending`、`partially_applied`、`applied`、`rejected`、`superseded`。
2. 定义 operation 状态：`pending`、`applied`、`skipped`、`failed`。
3. 实现 `assertCandidateSetTransition(from, to)`。
4. 允许 `pending -> applied`、`pending -> partially_applied`、`pending -> rejected`、`pending -> superseded`。
5. 禁止 terminal 状态回退，返回 `validation_error`。
6. 测试覆盖所有允许和禁止转换。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-state-machine.test.ts`
- Expected: state machine tests pass.

---

### Task 5: Implement Candidate Creation Service

**Objective:** 保存由 AI Runtime、文档解析或后端建议产生的 pending 候选变更。

**Files:**
- Create: `apps/api/src/domain/candidate-change-service.ts`
- Create: `apps/api/tests/domain/candidate-change-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `CreateCandidateChangeSetInput`，包含 `mindMapId`、`branchId`、`baseVersionId`、`targetScope`、`source`、`operations`、`createdBy`。
2. 对每个 operation 调用 `assertCandidateOperationPayload`。
3. 校验 operations 非空并按输入顺序生成 `sortOrder`。
4. 调用 candidate repository 保存 set 和 operations，初始状态均为 `pending`。
5. 返回前端可预览的数据结构，包括 set metadata 和 ordered operations。
6. 测试非法 payload 不创建任何候选记录。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-change-service.test.ts`
- Expected: creation service tests pass.

---

### Task 6: Implement Preview Engine

**Objective:** 在内存中计算候选变更效果，保证预览不污染正式业务事实。

**Files:**
- Create: `apps/api/src/domain/candidate-preview-service.ts`
- Create: `apps/api/tests/domain/candidate-preview-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `CandidatePreviewResult`，包含 `summary`、`nodeDiffs`、`treeDiffs`、`errors`。
2. 从 repository 读取 `baseVersionId` 对应的 nodes 和 tree edges。
3. 按 `sortOrder` 在内存中应用 `create_node`、`edit_node`、`move_node`。
4. 复用 `validateNoCycle` 阻止移动或新增边导致成环。
5. 对缺失节点、缺失父节点、重复 nodeId 返回可解释 preview error。
6. 测试通过 spy/fake repository 断言预览不调用 `createChangeLog`、`createVersion`、`updateBranchCurrentVersion` 或 candidate 状态更新。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-preview-service.test.ts`
- Expected: preview tests pass and no formal write methods are called.

---

### Task 7: Implement Full Apply Flow

**Objective:** 将 pending 候选集合完整应用为正式导图变更。

**Files:**
- Modify: `apps/api/src/domain/candidate-change-service.ts`
- Create: `apps/api/tests/domain/candidate-apply-service.test.ts`
- Modify: `apps/api/src/domain/index.ts`

**Steps:**
1. 定义 `ApplyCandidateChangeSetInput`，包含 `candidateChangeSetId`、`idempotencyKey`、`appliedBy`。
2. 读取 candidate set，要求状态为 `pending`。
3. 读取 branch，要求 `branch.currentVersionId === candidate.baseVersionId`，否则抛 `conflict_error`。
4. 将 candidate operations 转换为 Phase 1 `ManualGraphOperation` 或等价内部 operation。
5. 调用 `VersionedMutationService.applyVersionedMutation`，source 使用 `candidate_change_set`。
6. 在同一事务边界内更新 set 为 `applied`，operations 为 `applied`，并记录 `appliedChangeLogId`。
7. 测试成功应用、base version 冲突、非法状态、operation 合法性失败时整体回滚。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-apply-service.test.ts`
- Expected: apply service tests pass.

---

### Task 8: Implement Partial Apply Flow

**Objective:** 支持用户只应用候选集合中的部分 operations。

**Files:**
- Modify: `apps/api/src/domain/candidate-change-service.ts`
- Create: `apps/api/tests/domain/candidate-partial-apply-service.test.ts`

**Steps:**
1. 定义 `ApplyCandidateOperationsInput`，包含 `candidateChangeSetId`、`operationIds`、`idempotencyKey`、`appliedBy`。
2. 校验 `operationIds` 非空、全部属于同一候选集合、且都处于 `pending`。
3. 只转换和应用选中的 operations。
4. 将选中 operations 标记为 `applied`，未选中 operations 标记为 `skipped` 或保持 `pending`；第一版建议标记为 `skipped`，避免重复误应用。
5. 将 set 状态更新为 `partially_applied`。
6. 测试只写入选中 operations 对应的 `ChangeLog.operations`。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-partial-apply-service.test.ts`
- Expected: partial apply tests pass.

---

### Task 9: Implement Reject And Supersede

**Objective:** 支持用户拒绝候选变更，以及新候选替代旧候选。

**Files:**
- Modify: `apps/api/src/domain/candidate-change-service.ts`
- Create: `apps/api/tests/domain/candidate-state-transition-service.test.ts`

**Steps:**
1. 实现 `rejectCandidateChangeSet(candidateChangeSetId, rejectedBy)`。
2. 实现 `supersedeCandidateChangeSet(candidateChangeSetId, supersededById)`。
3. 两个方法都调用 `assertCandidateSetTransition`。
4. `rejected` 不写 `ChangeLog`、`Version`、`Branch`。
5. `superseded` 记录 `supersededById`，但不自动应用新候选。
6. 测试 pending 可拒绝/替代，applied/partially_applied/rejected 不可回退。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-state-transition-service.test.ts`
- Expected: transition service tests pass.

---

### Task 10: Implement Edit Then Apply

**Objective:** 允许用户修改 pending operation payload 后再走同一应用流程。

**Files:**
- Modify: `apps/api/src/domain/candidate-change-service.ts`
- Create: `apps/api/tests/domain/candidate-edit-operation-service.test.ts`

**Steps:**
1. 定义 `EditCandidateOperationInput`，包含 `candidateOperationId`、`payload`、`editedBy`。
2. 只允许编辑所属 set 仍为 `pending` 且 operation 状态为 `pending` 的 payload。
3. 对新 payload 重新调用 `assertCandidateOperationPayload`。
4. 保存 payload、`editedBy`、`editedAt`。
5. 编辑后应用仍走 Task 7/8 的统一 apply flow。
6. 测试非法 payload 不覆盖旧 payload，applied operation 不可编辑。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-edit-operation-service.test.ts`
- Expected: edit operation tests pass.

---

### Task 11: Expose Minimal Candidate API

**Objective:** 为前端和后续 Runtime 提供最小 REST API，覆盖创建、读取、预览、应用、部分应用、拒绝、编辑。

**Files:**
- Modify: `apps/api/src/api/index.ts`
- Create: `apps/api/tests/api/phase-2-candidate-flow.test.ts`

**Steps:**
1. 添加 `POST /api/candidate-change-sets` 创建候选集合。
2. 添加 `GET /api/candidate-change-sets/:id` 读取候选详情。
3. 添加 `POST /api/candidate-change-sets/:id/preview` 返回预览。
4. 添加 `POST /api/candidate-change-sets/:id/apply` 全量应用。
5. 添加 `POST /api/candidate-change-sets/:id/apply-operations` 部分应用。
6. 添加 `POST /api/candidate-change-sets/:id/reject` 拒绝。
7. 添加 `PATCH /api/candidate-operations/:id` 编辑 operation payload。
8. 集成测试覆盖从 Phase 1 创建导图到 Phase 2 创建候选、预览、应用、冲突的完整链路。

**Verification:**
- Run: `pnpm --filter @ai-mind-map/api test -- tests/api/phase-2-candidate-flow.test.ts`
- Expected: candidate API flow tests pass.

---

### Task 12: Update Quality Gate And Docs

**Objective:** 把 Phase 2 必要文件、schema 模型和状态说明加入质量门禁与 README。

**Files:**
- Modify: `scripts/check-quality-gate.mjs`
- Modify: `README.md`
- Create: `docs/superpowers/plans/2026-06-12-phase-2-completion-record.md` when implementation is complete

**Steps:**
1. 在 quality gate 中检查 `CandidateChangeSet`、`CandidateOperation` Prisma model 存在。
2. 检查 Phase 2 domain files 和 API test 文件存在。
3. 检查 README 包含 Phase 2 当前能力和仍未实现范围。
4. 在 README 写明候选变更 API 的本地测试命令。
5. 实现完成后写 completion record，记录通过的 test count 和 `pnpm check` 结果。
6. 不在本计划阶段创建 completion record，只有执行完成后再写。

**Verification:**
- Run: `pnpm check`
- Expected: Phase 0 + Phase 1 + Phase 2 quality gate passes.

---

## Recommended Execution Order

1. 先做 Task 1-4，固定数据模型、repository、operation schema 和状态机。
2. 再做 Task 5-6，允许创建和预览候选但不写正式图。
3. 再做 Task 7-10，打通应用、部分应用、拒绝、supersede、编辑后应用。
4. 最后做 Task 11-12，暴露 API、更新 README 和质量门禁。

## Test Strategy

每个任务先运行最小相关测试，再逐步扩大：

```bash
pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-operation-schema.test.ts
pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-change-service.test.ts
pnpm --filter @ai-mind-map/api test -- tests/domain/candidate-apply-service.test.ts
pnpm --filter @ai-mind-map/api test -- tests/api/phase-2-candidate-flow.test.ts
pnpm --filter @ai-mind-map/api test
pnpm check
```

## Implementation Notes

- 优先复用 Phase 1 的 `ManualGraphOperation`、`assertManualOperation`、`validateNoCycle` 和 `VersionedMutationService`，不要复制第二套正式图写入逻辑。
- Candidate payload schema 可以先用手写 TypeScript assertion，保持与现有 `operations.ts` 风格一致；不要为 Phase 2 单独引入大型 schema 库。
- 如果 `VersionedMutationService` 当前事务边界不足以同时更新 candidate 状态，应先抽象 transaction callback，而不是在 apply 后追加非事务更新。
- `source` 建议先使用字符串字面量：`ai_runtime`、`document_import`、`system_suggestion`、`user_draft`；真实 Runtime 接入留给后续阶段。
- `targetScope` 第一版可用 JSON 保存 `{ kind: 'mind_map' | 'subtree' | 'node', nodeId?: string }`，schema assertion 放在 candidate service。
- `ContextEdge`、`SourceRef` 相关 CandidateOperation 暂不启用，因为 Phase 1 schema 尚未实现这些正式对象。

## Completion Criteria

- Candidate schema migration exists and Prisma schema includes both candidate models.
- Candidate domain services have unit tests for create、preview、apply、partial apply、reject、supersede、edit。
- Candidate API integration test covers successful apply and base-version conflict.
- `pnpm --filter @ai-mind-map/api test` passes.
- `pnpm check` passes.
- README explicitly states Phase 2 completed scope and Phase 3/4/5/6 remaining scope.
