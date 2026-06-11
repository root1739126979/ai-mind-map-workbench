# AI 思维导图协作工作台分阶段实施计划总览

> **For Hermes:** Use subagent-driven-development skill to implement each phase plan task-by-task.

**Goal:** 将 `specs/2026-06-01-ai-mind-map-workbench-design.md` 拆解为可顺序实施、可验证、可回滚的阶段计划。

**Architecture:** 项目按“基础骨架 → 领域核心 → AI 安全闸门 → 文档与检索 → 导出分享 → 运行治理”的顺序推进。正式业务事实以 PostgreSQL 为准，AI 输出必须先进入 `CandidateChangeSet`，所有正式变更必须写入 `ChangeLog` 并推进 `Version` / `Branch`。

**Tech Stack:** 规格尚未锁定具体框架。计划默认采用 PWA 前端、模块化单体后端、PostgreSQL、异步任务队列、外部文件存储、轻量向量索引、cc-switch Direct Proxy Runtime；具体语言和框架在第 0 阶段确认。

---

## 阶段划分

### Phase 0: 技术选型与项目骨架

**计划文件:** `docs/superpowers/plans/phase-00-foundation.md`

**目标:** 明确技术栈、开发规范、目录结构、运行方式和第一批技术验证边界。

**完成标准:**
- 项目可以本地启动前端、后端、数据库和测试环境。
- 数据库迁移、测试、格式化、Lint 命令可重复执行。
- cc-switch、PDF / Word 解析、PWA 安卓交互、1000 节点渲染至少形成验证记录。

### Phase 1: 领域模型与版本主链

**计划文件:** `docs/superpowers/plans/phase-01-domain-versioning.md`

**目标:** 建立 MindMap、Node、TreeEdge、ContextEdge、ChangeLog、Version、Branch、Snapshot 的最小可靠闭环。

**完成标准:**
- 支持创建导图、创建根节点、编辑节点、调整树结构。
- 所有正式变更进入 `ChangeLog`。
- 每次正式变更推进 `Version` 并更新 `Branch.current_version_id`。
- 树结构不成环，非根节点同版本只有一个主父节点。

### Phase 2: CandidateChangeSet 安全闸门

**计划文件:** `docs/superpowers/plans/phase-02-candidate-change-gate.md`

**目标:** 实现 AI 与正式导图之间的候选变更、部分应用、拒绝、编辑后应用和冲突校验机制。

**完成标准:**
- `CandidateChangeSet` 绑定 `base_version_id`、`branch_id` 和目标范围。
- 支持全部应用、部分应用、拒绝和 supersede。
- 应用操作与 `ChangeLog`、`Version`、`Branch` 更新处于同一事务。
- `base_version` 冲突返回 `conflict_error`。

### Phase 3: 节点深聊、Mode 与 Agent

**计划文件:** `docs/superpowers/plans/phase-03-chat-mode-agent.md`

**目标:** 打通节点选择、聊天消息、`@Agent` 解析、ModePreset / AgentProfile、Context Builder 和 Direct Proxy Runtime。

**完成标准:**
- 正常节点深聊必须先选择节点。
- 只有用户输入框中的 `@Agent` 触发 Agent，文档和节点正文中的 `@Agent` 只作普通文本。
- AI 回复保存为 `ChatMessage`，结构化变更生成 `CandidateChangeSet`。
- Runtime 失败不会污染正式导图。

### Phase 4: 文档导入、来源追踪与语义检索

**计划文件:** `docs/superpowers/plans/phase-04-documents-sources-search.md`

**目标:** 支持上传 Markdown、TXT、PDF、Word，解析为 DocumentChunk，生成 SourceRef，并构建轻量语义检索辅助层。

**完成标准:**
- 原文件保存与 `Document` 状态可追踪。
- 文档解析异步执行，失败可重试且不影响已有导图查看。
- `SourceRef` 可追溯到 `DocumentChunk`。
- embedding / 向量索引通过 Outbox 后置任务更新，不作为事实来源。

### Phase 5: 导出、分享、权限与恢复

**计划文件:** `docs/superpowers/plans/phase-05-export-share-permission-recovery.md`

**目标:** 实现 AI Markdown 导出、固定版本只读分享、PermissionGate、备份恢复边界和一致性巡检。

**完成标准:**
- 可按导图、分支、版本或节点子树导出 AI Markdown。
- `ExportRecord` 绑定固定版本或导出文件哈希。
- `ShareLink` 只读访问，不能触发 AI 或访问未授权对象。
- `ConsistencyCheckTask` 可检查版本指针、树结构、SourceRef、ContextEdge、外部文件和向量索引。

### Phase 6: Managed CLI Runtime 与生产化治理

**计划文件:** `docs/superpowers/plans/phase-06-managed-cli-production.md`

**目标:** 引入受控 Managed CLI Runtime、高价值软件项目场景 Agent 工作流、运行观测、熔断、超时、取消和任务日志。

**完成标准:**
- Managed CLI Runtime 只能在受控工作目录执行。
- CLI 输出只能回到 `AgentRun`、`ChatMessage` 或 `CandidateChangeSet`。
- 不能绕过 `PermissionGate`、不能直接写 PostgreSQL、不能绕过候选变更。
- cc-switch 健康状态支持 healthy / degraded / unavailable 和熔断策略。

## 推荐执行顺序

1. 先完成 Phase 0，锁定技术栈和脚手架。
2. Phase 1 与 Phase 2 是业务正确性核心，必须优先完成并充分测试。
3. Phase 3 让 AI 深聊闭环可用，但只走 Direct Proxy Runtime。
4. Phase 4 扩展文档导入和知识来源能力。
5. Phase 5 提供导出、分享、权限和恢复能力，形成可长期使用的个人知识系统。
6. Phase 6 再引入 Managed CLI Runtime，避免过早扩大运行风险。

## 全局测试策略

**P0 必测:**
- CandidateChangeSet 应用、部分应用、拒绝和冲突。
- Version / Branch 原子推进。
- Context Builder 裁剪与排除规则。
- ShareLink 权限隔离。
- AI Runtime 失败不污染正式数据。
- 幂等性与 `base_version` 冲突。

**P1 必测:**
- 文档导入、SourceRef、Outbox、导出、向量索引一致性、恢复路径。

**P2 增强:**
- 大导图性能、PWA 安装体验、cc-switch 长期运行、多 Agent 工作流、复杂巡检。

## 全局不变量

- `Branch` 必须指向存在的 `Version`。
- `Version` 必须属于对应 `MindMap`。
- `TreeEdge` 不能形成环。
- 每个非根节点在同一版本下只能有一个主父节点。
- `ContextEdge` 的起点和目标节点必须存在。
- `SourceRef` 必须指向存在的 `DocumentChunk`。
- `applied` 的 `CandidateChangeSet` 必须有对应 `ChangeLog`。
- `ChangeLog` 必须能追溯到 `Version` 变化。
- `ShareLink` 不能访问未授权对象。
- 向量索引中的 `node_id` / `chunk_id` 必须能回到 PostgreSQL。
