# Phase 6 Managed CLI Production Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 在 Direct Proxy Runtime 稳定后，引入受控 Managed CLI Runtime、高价值软件项目 Agent 工作流、运行观测、熔断、超时、取消和生产化治理能力。

**Architecture:** Managed CLI Runtime 仅用于软件项目模式下的复杂执行任务、需要 Codex / Claude Code / Gemini CLI 的任务、需要 MCP / Skills 参与的 Agent 工作流，以及多 Agent 深度审查或执行型任务。它必须通过异步任务执行，并受 PermissionGate、超时、取消、日志追踪和受控工作目录约束。CLI 输出必须回到 `AgentRun`、`ChatMessage` 或 `CandidateChangeSet`。

**Tech Stack:** 依赖 Phase 3 AgentRun / Task 基础、Phase 5 PermissionGate、Phase 0 对 Managed CLI Runtime 的技术验证。

---

### Task 1: 定义 Task schema 与状态机

**Objective:** 为 Managed CLI Runtime 和长耗时任务提供统一异步任务模型。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/tasks/`
- Test: `apps/api/tests/modules/tasks/`

**Steps:**
1. 创建 `tasks` 表，包含类型、状态、进度、父任务、关联 AgentRun、超时时间、取消标记、错误摘要和日志引用。
2. 定义状态：pending、running、succeeded、failed、cancelled、timed_out。
3. 实现状态机校验。
4. 写测试覆盖允许和禁止的状态转换。

**Verification:**
- Managed CLI Runtime 必须通过异步 Task 执行。

### Task 2: 定义 Managed CLI Runtime 接口

**Objective:** 在 AI Runtime Boundary 中增加受控 CLI 执行接口。

**Files:**
- Create/Modify: `apps/api/src/modules/ai-runtime/managed-cli-runtime.*`
- Test: `apps/api/tests/modules/ai-runtime/managed-cli-runtime.*`

**Steps:**
1. 定义 CLI runtime request，包括 agent、mode、context package、工作目录、允许工具、超时和输出契约。
2. 定义 CLI runtime response，包括 stdout、stderr、退出码、结构化输出、日志引用和错误类型。
3. 禁止 runtime 直接访问本项目数据库连接。
4. 写单元测试验证请求结构和错误映射。

**Verification:**
- Managed CLI Runtime 不得直接操作 PostgreSQL。

### Task 3: 实现受控工作目录管理

**Objective:** 确保 CLI 只能在受控 workspace 内运行。

**Files:**
- Create/Modify: `apps/api/src/modules/workspaces/controlled-workspace.*`
- Test: `apps/api/tests/modules/workspaces/controlled-workspace.*`

**Steps:**
1. 为每次 CLI Task 创建隔离工作目录。
2. 限制路径穿越和任意目录访问。
3. 支持输入文件准备和输出文件收集。
4. 任务结束后按策略保留或清理工作目录。

**Verification:**
- CLI 不能写入受控目录之外的路径。

### Task 4: 接入 PermissionGate

**Objective:** Managed CLI 执行前统一做权限判断。

**Files:**
- Modify: `apps/api/src/modules/permissions/permission-gate.*`
- Modify: `apps/api/src/modules/ai-runtime/managed-cli-runtime.*`
- Test: `apps/api/tests/modules/permissions/managed-cli-permission.*`

**Steps:**
1. 添加 Managed CLI 执行动作。
2. 根据 ModePreset、AgentProfile 和用户授权判断是否允许。
3. 对高风险工具调用要求显式授权。
4. 写测试验证无权限时不会创建运行进程。

**Verification:**
- Managed CLI Runtime 不能绕过 PermissionGate 调用工具。

### Task 5: 实现进程执行、超时和取消

**Objective:** 安全启动、停止和追踪 CLI 进程。

**Files:**
- Create/Modify: `apps/api/src/modules/process-runner/`
- Test: `apps/api/tests/integration/process-runner.*`

**Steps:**
1. 启动受控进程并捕获 stdout / stderr。
2. 达到超时时终止进程并标记 `timed_out`。
3. 用户取消时终止进程并标记 `cancelled`。
4. 保存退出码和日志引用。
5. 写测试覆盖成功、失败、超时、取消。

**Verification:**
- CLI 执行受超时和取消控制。

### Task 6: 实现 CLI 输出解析到 AgentRun

**Objective:** 将 CLI 输出沉淀到 AgentRun、ChatMessage 或 CandidateChangeSet。

**Files:**
- Create/Modify: `apps/api/src/modules/agent-runs/cli-output-ingestion.*`
- Test: `apps/api/tests/modules/agent-runs/cli-output-ingestion.*`

**Steps:**
1. 保存原始 stdout / stderr 引用。
2. 尝试解析结构化输出。
3. 成功时生成 ChatMessage 或 CandidateChangeSet。
4. 失败时记录 parse status 和 schema errors。
5. 禁止 CLI 输出直接修改正式导图。

**Verification:**
- CLI 输出必须回到 AgentRun、ChatMessage 或 CandidateChangeSet。

### Task 7: 实现软件项目模式高价值 Agent 工作流

**Objective:** 第一版只开放少量高价值 Managed CLI 场景，避免过早扩大风险。

**Files:**
- Create/Modify: `apps/api/src/modules/modes/software-project-mode.*`
- Create/Modify: `apps/api/src/modules/agents/software-project-agents.*`
- Test: `apps/api/tests/e2e/software-project-managed-cli-workflow.*`

**Steps:**
1. 定义需求拆解 Agent。
2. 定义代码审查 Agent。
3. 定义执行型 Agent 的输出契约必须是候选变更或报告。
4. 使用 mock CLI 测试完整流程。

**Verification:**
- 第一版 Managed CLI 只覆盖明确授权的高价值场景。

### Task 8: 实现 cc-switch 健康状态与熔断

**Objective:** 对 cc-switch Direct Proxy 和 Managed CLI 依赖做健康检查与降级。

**Files:**
- Create/Modify: `apps/api/src/modules/runtime-health/`
- Test: `apps/api/tests/modules/runtime-health/`

**Steps:**
1. 定义健康状态：healthy、degraded、unavailable。
2. 连续失败达到阈值后进入熔断。
3. 熔断期间短时间内不继续调用 cc-switch。
4. cc-switch 不可用时保留导图查看和手动编辑能力。

**Verification:**
- AI 相关功能降级不影响正式导图查看。

### Task 9: 实现运行观测与追踪链路

**Objective:** 串联 request_id、task_id、agent_run_id、chat_message_id、candidate_change_set_id、change_log_id 和 version_id。

**Files:**
- Create/Modify: `apps/api/src/modules/observability/`
- Test: `apps/api/tests/integration/runtime-tracing.*`

**Steps:**
1. 在 API 请求入口生成或接收 request_id。
2. 在 Task、AgentRun、ChatMessage、CandidateChangeSet、ChangeLog、Version 中传递追踪字段。
3. 记录关键耗时和错误分类。
4. 提供按 request_id 查询链路的内部接口。

**Verification:**
- 能从一次失败追溯到用户消息、runtime 调用、原始回复、候选变更和版本变化。

### Task 10: 完成生产化运行手册

**Objective:** 写清部署、健康检查、备份、恢复、日志、熔断和故障处理步骤。

**Files:**
- Create: `docs/superpowers/operations/production-runbook.md`

**Steps:**
1. 记录服务启动和停止方式。
2. 记录数据库迁移和回滚策略。
3. 记录 cc-switch 不可用时的处理方式。
4. 记录 Managed CLI 卡死、超时、权限拒绝和输出解析失败的排查方式。
5. 记录定期备份和一致性巡检计划。

**Verification:**
- 运行手册可以指导非开发状态下的故障定位和恢复。
