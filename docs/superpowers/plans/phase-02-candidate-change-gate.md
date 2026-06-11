# Phase 2 Candidate Change Gate Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 实现 AI 输出进入正式导图前的安全闸门，支持候选变更生成、预览、全部应用、部分应用、拒绝、编辑后应用和冲突处理。

**Architecture:** AI 不能直接写正式导图。所有 AI 修改必须先生成 `CandidateChangeSet` 和 `CandidateOperation`，应用时在同一数据库事务内校验权限、版本、目标对象和操作合法性，再写 `ChangeLog`、创建 `Version`、更新 `Branch` 并更新候选状态。

**Tech Stack:** 依赖 Phase 1 的正式编辑、ChangeLog、Version、Branch 和错误处理基础。

---

### Task 1: 定义 CandidateChangeSet schema

**Objective:** 创建候选变更集合和候选操作表结构。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/candidate-changes/`
- Test: `apps/api/tests/modules/candidate-changes/`

**Steps:**
1. 创建 `candidate_change_sets` 表，包含 `base_version_id`、`branch_id`、目标范围、来源、状态、创建者、创建时间。
2. 创建 `candidate_operations` 表，包含操作类型、payload、排序、状态、应用结果和错误信息。
3. 定义状态：`pending`、`partially_applied`、`applied`、`rejected`、`superseded`。
4. 写测试验证状态枚举和基础约束。

**Verification:**
- 候选变更必须绑定 `base_version_id`、`branch_id` 和目标范围。

### Task 2: 定义 CandidateOperation schema 契约

**Objective:** 约束 AI 可生成的操作类型和 payload 结构。

**Files:**
- Create/Modify: `apps/api/src/modules/candidate-changes/operation-schema.*`
- Test: `apps/api/tests/modules/candidate-changes/operation-schema.*`

**Steps:**
1. 定义新增节点、编辑节点、移动节点、创建 ContextEdge、更新 SourceRef 等第一版操作类型。
2. 为每类操作定义严格 schema。
3. 拒绝未知字段和未知操作类型。
4. 写契约测试覆盖合法 payload、缺失字段、额外字段、错误类型。

**Verification:**
- 结构化失败的 AI 输出不能进入 CandidateChangeSet。

### Task 3: 实现候选变更创建接口

**Objective:** 允许 Runtime 或后端服务保存待确认候选变更。

**Files:**
- Create/Modify: `apps/api/src/modules/candidate-changes/`
- Test: `apps/api/tests/modules/candidate-changes/create-candidate-change-set.*`

**Steps:**
1. 接收 `base_version_id`、`branch_id`、目标范围和候选操作。
2. 校验操作 schema。
3. 保存 CandidateChangeSet 和 CandidateOperation。
4. 返回可供前端预览的数据结构。

**Verification:**
- 非法操作 payload 返回 `parse_error` 或 `validation_error`，不创建候选记录。

### Task 4: 实现候选变更预览

**Objective:** 在不修改正式导图的情况下计算候选变更效果。

**Files:**
- Create/Modify: `apps/api/src/modules/candidate-changes/preview.*`
- Test: `apps/api/tests/modules/candidate-changes/preview.*`

**Steps:**
1. 读取 `base_version` 对应图状态。
2. 在内存中应用候选操作。
3. 返回新增、删除、修改、移动的差异摘要。
4. 对非法操作返回可解释错误。

**Verification:**
- 预览不会写入 Node、TreeEdge、ChangeLog、Version 或 Branch。

### Task 5: 实现全部应用流程

**Objective:** 将 pending 候选变更完整应用为正式导图状态。

**Files:**
- Create/Modify: `apps/api/src/modules/candidate-changes/apply.*`
- Test: `apps/api/tests/e2e/apply-candidate-change-set.*`

**Steps:**
1. 校验 CandidateChangeSet 状态为 pending。
2. 校验 Branch 当前版本等于 `base_version_id`。
3. 校验每个 CandidateOperation 的目标对象存在且操作合法。
4. 事务内应用操作、写 ChangeLog、创建 Version、更新 Branch、更新 CandidateChangeSet 状态。
5. 写测试验证成功应用后状态为 `applied`。

**Verification:**
- 应用流程任一步失败时整体回滚。

### Task 6: 实现部分应用流程

**Objective:** 支持用户只选择部分 CandidateOperation 应用。

**Files:**
- Create/Modify: `apps/api/src/modules/candidate-changes/apply-partial.*`
- Test: `apps/api/tests/e2e/apply-partial-candidate-change-set.*`

**Steps:**
1. 接收用户选择的 operation id 列表。
2. 校验选择集合非空且属于同一 CandidateChangeSet。
3. 只应用选中操作。
4. 将已应用操作标记为 applied，未应用操作保留 pending 或 skipped。
5. 将 CandidateChangeSet 状态更新为 `partially_applied`。

**Verification:**
- 部分应用后仅选中的操作进入 ChangeLog。

### Task 7: 实现拒绝和 supersede 流程

**Objective:** 支持用户拒绝候选变更，或由新候选替代旧候选。

**Files:**
- Create/Modify: `apps/api/src/modules/candidate-changes/state-transitions.*`
- Test: `apps/api/tests/modules/candidate-changes/state-transitions.*`

**Steps:**
1. 实现 pending 到 rejected。
2. 实现 pending 到 superseded，并记录替代的 CandidateChangeSet。
3. 禁止 applied 状态回退。
4. 写状态机测试覆盖所有允许和禁止的转换。

**Verification:**
- 非法状态转换返回 `validation_error`。

### Task 8: 实现候选变更编辑后应用

**Objective:** 用户可以基于候选操作调整 payload 后再应用。

**Files:**
- Create/Modify: `apps/api/src/modules/candidate-changes/edit-operation.*`
- Test: `apps/api/tests/e2e/edit-and-apply-candidate-operation.*`

**Steps:**
1. 允许编辑 pending 操作 payload。
2. 重新执行 operation schema 校验。
3. 记录编辑者和编辑时间。
4. 走同一应用流程写入正式变更。

**Verification:**
- 编辑后的 payload 必须重新校验，不能绕过 CandidateOperation schema。

### Task 9: 添加 Outbox 事件

**Objective:** 应用候选变更后触发 embedding 更新等后置任务。

**Files:**
- Create/Modify: `apps/api/src/modules/outbox/`
- Modify: `apps/api/src/modules/candidate-changes/apply.*`
- Test: `apps/api/tests/modules/outbox/`

**Steps:**
1. 创建 `outbox_events` 表。
2. 定义 embedding 更新事件。
3. 在候选变更应用事务内写入 outbox event。
4. 写测试验证业务变更与 outbox event 同事务提交或回滚。

**Verification:**
- PostgreSQL 事务内只写业务事实和 outbox event，外部副作用由后台任务处理。
