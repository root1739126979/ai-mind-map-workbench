# Phase 1 Domain Versioning Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 建立导图正式数据模型和版本主链，让手动创建、编辑和树结构变更都能安全推进版本。

**Architecture:** PostgreSQL 是正式事实来源。所有用户手动正式编辑直接进入 `ChangeLog`，再创建 `Version` 并原子更新 `Branch.current_version_id`。第一版使用 Snapshot + ChangeLog 重建历史版本。

**Tech Stack:** 依赖 Phase 0 确认的后端框架、ORM / SQL 工具、迁移工具和测试框架。

---

### Task 1: 定义 MindMap / Branch / Version schema

**Objective:** 创建导图工作区、分支和版本的基础表结构。

**Files:**
- Create/Modify: `apps/api` 数据库迁移文件
- Create/Modify: `apps/api/src/modules/mind-maps/`
- Test: `apps/api/tests/modules/mind-maps/`

**Steps:**
1. 创建 `mind_maps` 表，包含默认模式、当前主分支、设置、创建更新时间和软删除字段。
2. 创建 `branches` 表，包含 `mind_map_id`、名称、`current_version_id`、状态和创建更新时间。
3. 创建 `versions` 表，包含 `mind_map_id`、`branch_id`、序号、创建原因、创建者和创建时间。
4. 写测试验证创建 MindMap 时同步创建默认 Branch 和初始 Version。

**Verification:**
- 创建导图后，Branch 指向存在的 Version，Version 属于对应 MindMap。

### Task 2: 定义 Node / TreeEdge schema

**Objective:** 创建节点和主树结构表。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/nodes/`
- Test: `apps/api/tests/modules/nodes/`

**Steps:**
1. 创建 `nodes` 表，包含稳定 ID、标题、摘要、正文、AI 摘要、类型、状态、标签、模式覆盖和软删除字段。
2. 创建 `tree_edges` 表，包含 `version_id`、父节点、子节点、排序、状态和软删除字段。
3. 加入同一版本下非根节点单主父约束。
4. 写测试验证同一版本下同一 child 不能有两个主父节点。

**Verification:**
- 非根节点在同一 Version 下只能有一个主父节点。

### Task 3: 实现树结构合法性校验

**Objective:** 防止 TreeEdge 形成环或引用不存在节点。

**Files:**
- Create/Modify: `apps/api/src/modules/graph/graph-validator.*`
- Test: `apps/api/tests/modules/graph/graph-validator.*`

**Steps:**
1. 实现节点存在性校验。
2. 实现父子关系不能形成环的校验。
3. 实现 root 节点规则。
4. 写单元测试覆盖合法树、直接成环、间接成环、缺失节点。

**Verification:**
- 非法树操作返回 `validation_error`，不会写入正式数据。

### Task 4: 定义 ChangeLog schema

**Objective:** 记录所有正式状态变化。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/change-log/`
- Test: `apps/api/tests/modules/change-log/`

**Steps:**
1. 创建 `change_logs` 表，包含 `mind_map_id`、`branch_id`、`base_version_id`、`new_version_id`、操作来源、操作列表、幂等 key 和创建时间。
2. 定义用户手动修改的 operation 类型。
3. 写测试验证 ChangeLog 能追溯 Version 变化。

**Verification:**
- 每次正式编辑都有对应 ChangeLog。

### Task 5: 实现手动创建根节点流程

**Objective:** 支持“创建导图 → 手动创建根节点 → 生成版本”的最小闭环。

**Files:**
- Create/Modify: `apps/api/src/modules/mind-maps/`
- Create/Modify: `apps/api/src/modules/nodes/`
- Test: `apps/api/tests/e2e/create-root-node.*`

**Steps:**
1. 接收创建根节点请求。
2. 校验目标 Branch 当前 Version。
3. 事务内创建 Node、TreeEdge、ChangeLog、Version。
4. 原子更新 Branch 指针。
5. 写端到端测试验证创建后可读取当前版本导图。

**Verification:**
- 流程满足 `创建导图 -> 手动创建根节点 -> 编辑节点 -> 生成版本` 的第一段。

### Task 6: 实现节点内容编辑流程

**Objective:** 支持用户手动编辑节点标题、摘要、正文、状态和标签。

**Files:**
- Create/Modify: `apps/api/src/modules/nodes/`
- Test: `apps/api/tests/e2e/edit-node.*`

**Steps:**
1. 定义节点编辑 operation。
2. 校验节点在当前 Version 可见。
3. 事务内写入正式变更、ChangeLog、Version 并更新 Branch。
4. 写测试验证幂等 key 重复提交只产生一次结果。

**Verification:**
- 重复提交同一 `idempotency_key` 不重复创建版本。

### Task 7: 实现树结构调整流程

**Objective:** 支持用户移动节点和调整同级排序。

**Files:**
- Create/Modify: `apps/api/src/modules/graph/`
- Test: `apps/api/tests/e2e/move-node.*`

**Steps:**
1. 定义 move node operation。
2. 校验目标父节点存在、不会形成环。
3. 校验 `base_version` 与 Branch 当前版本一致。
4. 事务内写 ChangeLog、创建 Version、更新 Branch。
5. 写测试覆盖合法移动、移动到子孙节点、版本冲突。

**Verification:**
- 成环移动失败，版本冲突返回 `conflict_error`。

### Task 8: 实现 Snapshot 基础能力

**Objective:** 保存重要版本的完整图状态，支持未来历史重建和恢复。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/snapshots/`
- Test: `apps/api/tests/modules/snapshots/`

**Steps:**
1. 创建 `snapshots` 表，包含 `version_id`、图状态 JSON、内容哈希和创建时间。
2. 实现手动创建 Snapshot 服务。
3. 实现从 Snapshot 读取图状态。
4. 写测试验证 Snapshot 内容能还原节点和边。

**Verification:**
- Snapshot 属于 PostgreSQL 恢复数据，可随数据库备份。
