# Phase 5 Export Share Permission Recovery Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 实现 AI Markdown 导出、固定版本只读分享、统一权限入口、备份恢复边界和一致性巡检。

**Architecture:** `PermissionGate` 是统一权限判断入口。导出读取固定 Version 状态生成 `ExportRecord`；分享链接默认绑定固定 Version 或固定 ExportRecord。备份以 PostgreSQL、Snapshot、外部文件可重新关联和 ExportRecord 为核心，向量索引可重建。

**Tech Stack:** 依赖 Phase 1 版本读取、Phase 3 Context Builder、Phase 4 SourceRef / DocumentChunk 与文件存储。

---

### Task 1: 实现 PermissionGate 基础接口

**Objective:** 提供统一权限判断入口，避免权限逻辑散落在业务模块中。

**Files:**
- Create/Modify: `apps/api/src/modules/permissions/permission-gate.*`
- Test: `apps/api/tests/modules/permissions/permission-gate.*`

**Steps:**
1. 定义权限动作：Agent 调用、工具调用、Managed CLI 执行、CandidateChangeSet 应用、手动正式编辑、AI Markdown 导出、ShareLink 访问、SourceRef / 原文件查看。
2. 定义主体类型：用户、访客分享、系统任务、Agent。
3. 定义资源类型：MindMap、Node、Version、ExportRecord、ShareLink、SourceRef、Document。
4. 写测试覆盖允许、拒绝和缺失权限。

**Verification:**
- 权限逻辑不分散在 Agent、Task、Runtime、CandidateChangeSet 和 ShareLink 模块中。

### Task 2: 实现固定 Version 图状态读取

**Objective:** 为导出、分享、版本对比和恢复提供稳定读取能力。

**Files:**
- Create/Modify: `apps/api/src/modules/versions/read-version-state.*`
- Test: `apps/api/tests/modules/versions/read-version-state.*`

**Steps:**
1. 从最近 Snapshot 开始读取。
2. 应用后续 ChangeLog 重建目标 Version。
3. 返回节点、TreeEdge、ContextEdge、SourceRef 的固定状态。
4. 写测试验证历史 Version 不受当前 Branch 后续修改影响。

**Verification:**
- 固定 Version 读取结果稳定可重复。

### Task 3: 定义 ExportRecord schema

**Objective:** 保存导出结果、导出范围、模板和内容哈希。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/exports/`
- Test: `apps/api/tests/modules/exports/`

**Steps:**
1. 创建 `export_records` 表，包含导出范围、Version、模板、文件位置或内容、内容哈希和创建时间。
2. 同一 Version 使用不同模板生成不同 ExportRecord。
3. 重新导出生成新的 ExportRecord。
4. 写测试验证 hash 和范围元数据。

**Verification:**
- ExportRecord 绑定固定版本或固定导出文件。

### Task 4: 实现 AI Markdown 导出模板

**Objective:** 生成适合普通聊天 AI 或编码执行型 AI 理解的 Markdown 上下文包。

**Files:**
- Create/Modify: `apps/api/src/modules/exports/markdown-exporter.*`
- Test: `apps/api/tests/modules/exports/markdown-exporter.*`

**Steps:**
1. 支持导出范围：导图、分支、版本、节点子树。
2. 输出主树结构、节点摘要、正文、ContextEdge、来源、决策和未决问题。
3. 排除未确认候选变更和未授权来源。
4. 写快照测试验证 Markdown 结构稳定。

**Verification:**
- 导出内容适合交给 AI 继续讨论或执行。

### Task 5: 实现异步导出任务

**Objective:** 将导出过程放入异步 Task，避免大导图阻塞请求。

**Files:**
- Create/Modify: `apps/api/src/modules/exports/create-export-task.*`
- Test: `apps/api/tests/e2e/export-markdown.*`

**Steps:**
1. 用户选择导出范围和模板。
2. PermissionGate 校验导出权限。
3. 创建异步 Task。
4. 读取固定 Version 状态。
5. 生成 Markdown 并创建 ExportRecord。

**Verification:**
- 导出失败可追踪，不影响正式导图状态。

### Task 6: 定义 ShareLink schema

**Objective:** 创建只读分享链接模型。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/share-links/`
- Test: `apps/api/tests/modules/share-links/`

**Steps:**
1. 创建 `share_links` 表，绑定 Version 或 ExportRecord。
2. 支持过期时间、访问密码哈希、权限范围、访问计数和撤销状态。
3. 默认不支持实时 Branch 分享。
4. 写测试验证过期和撤销逻辑。

**Verification:**
- 第一版 ShareLink 默认绑定固定 Version 或固定 ExportRecord。

### Task 7: 实现只读分享访问

**Objective:** 允许访客只读查看固定版本或导出内容。

**Files:**
- Create/Modify: `apps/api/src/modules/share-links/access-share-link.*`
- Test: `apps/api/tests/e2e/share-link-readonly.*`

**Steps:**
1. 校验分享链接状态、过期时间和访问密码。
2. 通过 PermissionGate 校验访客权限。
3. 返回固定 Version 图状态或 ExportRecord 内容。
4. 禁止访客触发 AI、深聊、导出、查看未授权源文件和任务日志。

**Verification:**
- ShareLink 不能访问未授权对象。

### Task 8: 实现备份恢复说明与检查命令

**Objective:** 明确长期个人知识系统的备份和恢复边界。

**Files:**
- Create: `docs/superpowers/operations/backup-and-restore.md`
- Create/Modify: `scripts/` 备份检查脚本

**Steps:**
1. 文档化 PostgreSQL、Snapshot、外部文件、ExportRecord、cc-switch 配置和向量索引的备份边界。
2. 写出恢复顺序：恢复 PostgreSQL、检查外部网盘文件、重建向量索引、恢复 cc-switch、运行一致性巡检。
3. 添加检查脚本或命令清单。

**Verification:**
- 恢复文档能指导从备份恢复到可读导图状态。

### Task 9: 实现 ConsistencyCheckTask

**Objective:** 巡检系统不变量并报告可修复问题。

**Files:**
- Create/Modify: `apps/api/src/modules/consistency-check/`
- Test: `apps/api/tests/integration/consistency-check.*`

**Steps:**
1. 检查 Branch 是否指向存在 Version。
2. 检查 Version 是否属于对应 MindMap。
3. 检查 TreeEdge 是否成环。
4. 检查 SourceRef 是否指向存在 DocumentChunk。
5. 检查 applied CandidateChangeSet 是否有 ChangeLog。
6. 检查向量索引引用是否能回到 PostgreSQL。

**Verification:**
- 巡检报告包含严重级别、对象 ID、原因和建议修复动作。

### Task 10: 实现版本对比和分支探索基础

**Objective:** 支持创建分支、在分支上修改、与主分支对比。

**Files:**
- Create/Modify: `apps/api/src/modules/branches/`
- Test: `apps/api/tests/e2e/branch-compare-share.*`

**Steps:**
1. 支持从固定 Version 创建新 Branch。
2. 支持在新 Branch 上执行手动编辑和候选变更应用。
3. 支持两个 Version 的差异摘要。
4. 支持将分支上的固定 Version 创建 ShareLink。

**Verification:**
- 覆盖端到端流程：创建分支 -> 修改 -> 与主分支对比 -> 分享固定版本。
