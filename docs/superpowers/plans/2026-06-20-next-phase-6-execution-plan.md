# 2026-06-20 Next Phase 6 Execution Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 在 Phase 5 权限、固定版本导出、只读分享、备份恢复和一致性巡检完成后，引入受控 Managed CLI Runtime、统一异步任务、受控工作目录、进程执行、输出回流、运行健康与生产化追踪。

**Architecture:** Managed CLI Runtime 必须位于薄 AI Runtime Boundary 后方，并且只能通过异步 `Task` 执行。执行前统一经过 `PermissionGate`，进程只能运行在受控 workspace，输出只能沉淀到 `AgentRun`、`ChatMessage` 或 `CandidateChangeSet`，不得直接写 PostgreSQL、不得绕过 CandidateChangeSet 修改正式导图。

**Tech Stack:** TypeScript monorepo、Node 20、Prisma/PostgreSQL、Vitest、现有 `apps/api` 模块化单体；后续可接 BullMQ/Redis，但本计划先固定领域模型、port 和 mockable adapter。

---

## Current Progress Judgment

- Phase 5 已完成，证据为 `docs/superpowers/plans/2026-06-20-phase-5-completion-record.md`，并且代码中已存在 `ExportRecord`、`ShareLink`、`readVersionState`、导出器、只读分享、备份恢复文档和 `ConsistencyCheckTask`。
- `PermissionGate` 已包含 `managed_cli.execute`、`tool.invoke`、`task_log.view` 等 Phase 6 所需动作，但尚未接入 Managed CLI 执行编排。
- `AgentRun` 和 `AgentProfile` 已预留 `managed_cli` runtime 类型，但默认 agent 仍是 `direct_proxy`，没有 Managed CLI request/response、任务状态机、受控 workspace、进程执行和输出解析模块。
- 当前 `apps/api/src/tasks/` 只有 worker 占位；Prisma schema 尚无统一 `Task`、Task 日志、运行追踪字段或 runtime health 模型。
- 因此接下来应执行 Phase 6，而不是继续扩展 Phase 5 或直接做完整 provider/MCP/Prompt/Skill 管理系统。

## Phase Gate

Phase 6 完成后必须满足：

- Managed CLI Runtime 只能由授权主体通过异步 `Task` 启动，不能绕过 `PermissionGate`。
- CLI 进程只能访问受控 workspace，路径穿越、任意工作目录和危险输出收集都被测试覆盖。
- CLI stdout/stderr 和结构化输出必须先进入 `AgentRun` / `ChatMessage` / `CandidateChangeSet`，不能直接写正式导图或推进 Version。
- Task 状态机支持 `pending`、`running`、`succeeded`、`failed`、`cancelled`、`timed_out`，并拒绝非法状态转换。
- cc-switch / runtime health 支持 `healthy`、`degraded`、`unavailable` 和熔断降级，AI 不可用不影响导图查看、手动编辑、导出和只读分享。
- 追踪链路可以串联 `request_id`、`task_id`、`agent_run_id`、`chat_message_id`、`candidate_change_set_id`、`change_log_id`、`version_id`。

## Not In Scope

- 不实现完整模型 provider、MCP、Prompt、Skill 管理系统；这些继续由 cc-switch 运行层负责。
- 不直接读写 `cc-switch.db`，不将 MindMap/Node/CandidateChangeSet/Version/ShareLink 等业务状态存入 cc-switch。
- 不让 Managed CLI 成为所有 AI 调用默认路径；第一版仅开放软件项目模式的少量高价值场景。
- 不做多人实时协作、自动分支合并、复杂离线同步或生产对象存储替换。

---

### Task 1: Add Task Prisma Schema And State Machine

**Objective:** 为 Managed CLI Runtime 和长耗时任务建立统一异步任务模型。

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/*_add_tasks/migration.sql`
- Create: `apps/api/src/modules/tasks/task-state-machine.ts`
- Create: `apps/api/src/modules/tasks/index.ts`
- Test: `apps/api/tests/modules/tasks/task-state-machine.test.ts`

**Steps:**
1. 写失败测试覆盖允许转换：`pending -> running -> succeeded`、`running -> failed`、`running -> cancelled`、`running -> timed_out`。
2. 写失败测试覆盖禁止转换：`succeeded -> running`、`failed -> succeeded`、`cancelled -> running`、`timed_out -> running`。
3. Prisma 添加 `Task`：`id`、`type`、`status`、`progress`、`parentTaskId`、`agentRunId`、`mindMapId`、`createdByUserId`、`timeoutAt`、`cancelRequestedAt`、`errorCode`、`errorSummary`、`logUri`、`createdAt`、`updatedAt`、`deletedAt`。
4. 添加索引：`status`、`type`、`agentRunId`、`mindMapId`、`parentTaskId`、`deletedAt`。
5. 实现 `assertTaskTransition`、`nextTaskState` 和 `isTerminalTaskStatus` 纯函数。
6. Run: `DATABASE_URL='postgresql://user:password@localhost:5432/ai_mind_map' pnpm --filter @ai-mind-map/api exec prisma validate --schema prisma/schema.prisma`。
7. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/tasks/task-state-machine.test.ts`。

**Verification:**
- Managed CLI Runtime 有统一 Task 状态基础。
- 终态任务不能被重新运行或改写为成功。

### Task 2: Define Managed CLI Runtime Boundary

**Objective:** 在 AI Runtime Boundary 中增加可 mock、可审计、不可直接写业务数据库的 CLI 执行接口。

**Files:**
- Create: `apps/api/src/modules/ai-runtime/managed-cli-runtime.ts`
- Modify: `apps/api/src/modules/ai-runtime/index.ts` if present, otherwise create it
- Test: `apps/api/tests/modules/ai-runtime/managed-cli-runtime.test.ts`

**Steps:**
1. 写失败测试：request 必须包含 `agentId`、`modePresetId`、`contextPackage`、`workingDirectory`、`allowedTools`、`timeoutMs`、`outputContract`。
2. 写失败测试：缺少受控 `workingDirectory` 或 `timeoutMs <= 0` 返回 validation error。
3. 写失败测试：runtime response 将 exit code、stdout/stderr refs、structured output、duration 和 error type 标准化。
4. 定义 `ManagedCliRuntimeRequest`、`ManagedCliRuntimeResponse`、`ManagedCliRuntime` port。
5. 在 request metadata 中显式标注 `runtimeBoundary: 'managed_cli'`、`storesBusinessState: false`、`writesOfficialGraph: false`。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/ai-runtime/managed-cli-runtime.test.ts`。

**Verification:**
- Managed CLI Runtime 只是运行边界接口，不持有 Prisma client，不直接操作 PostgreSQL。
- 输出契约后续可被 AgentRun ingestion 使用。

### Task 3: Implement Controlled Workspace Manager

**Objective:** 确保每个 CLI Task 只能在隔离 workspace 中读写文件。

**Files:**
- Create: `apps/api/src/modules/workspaces/controlled-workspace.ts`
- Create: `apps/api/src/modules/workspaces/index.ts`
- Test: `apps/api/tests/modules/workspaces/controlled-workspace.test.ts`

**Steps:**
1. 写失败测试：为 task 创建 workspace 时路径必须落在 configured root 下。
2. 写失败测试：`../`、绝对路径逃逸、Windows 盘符逃逸都被拒绝。
3. 写失败测试：输入文件准备只允许写入 workspace 内相对路径。
4. 写失败测试：输出收集只返回 workspace 内允许后缀或允许清单中的文件。
5. 实现 `createControlledWorkspaceManager`，提供 `prepareWorkspace`、`resolveInsideWorkspace`、`writeInputFile`、`collectOutputs`、`cleanupWorkspace` port。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/workspaces/controlled-workspace.test.ts`。

**Verification:**
- CLI 不能写入受控目录之外的路径。
- Windows/Git Bash 路径穿越在测试中被覆盖。

### Task 4: Add Managed CLI Permission Orchestrator

**Objective:** Managed CLI 执行前统一校验用户、Agent、ModePreset、工具清单和目标 MindMap 权限。

**Files:**
- Create: `apps/api/src/modules/ai-runtime/managed-cli-permission.ts`
- Modify: `apps/api/src/modules/permissions/permission-gate.ts` only if resource/action type requires extension
- Test: `apps/api/tests/modules/permissions/managed-cli-permission.test.ts`

**Steps:**
1. 写失败测试：无 `managed_cli.execute` grant 时不创建 Task、不准备 workspace、不调用 runtime。
2. 写失败测试：AgentProfile `permissionPolicy.canUseManagedCli !== true` 时拒绝。
3. 写失败测试：高风险工具不在 `allowedTools` 或未显式授权时拒绝。
4. 写成功测试：有 grant、Agent 允许、工具清单允许时返回 sanitized execution request。
5. 实现 `authorizeManagedCliRun`，输入 `PermissionGate`、subject、mindMap resource、AgentProfile、ModePreset/工具策略。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/permissions/managed-cli-permission.test.ts tests/modules/permissions/permission-gate.test.ts`。

**Verification:**
- Managed CLI Runtime 不能绕过 `PermissionGate` 调用工具。
- Agent 配置中的 Managed CLI 能力默认关闭，必须显式打开。

### Task 5: Implement Process Runner With Timeout And Cancellation

**Objective:** 安全启动、停止和追踪受控 CLI 进程。

**Files:**
- Create: `apps/api/src/modules/process-runner/process-runner.ts`
- Create: `apps/api/src/modules/process-runner/index.ts`
- Test: `apps/api/tests/integration/process-runner.test.ts`

**Steps:**
1. 写测试：成功命令捕获 stdout、stderr、exitCode、durationMs。
2. 写测试：非零退出码映射为 failed result 而不是抛出未分类异常。
3. 写测试：超过 timeoutMs 终止进程并返回 `timed_out`。
4. 写测试：收到 cancellation signal 终止进程并返回 `cancelled`。
5. 写测试：命令 cwd 不在 controlled workspace 时拒绝启动。
6. 实现 `ProcessRunner` port，底层使用 Node `child_process.spawn`，不通过 shell 拼接用户输入。
7. Run: `pnpm --filter @ai-mind-map/api test -- tests/integration/process-runner.test.ts`。

**Verification:**
- CLI 执行受超时、取消和 cwd 约束控制。
- stdout/stderr 可保存为日志引用或内存测试替身。

### Task 6: Orchestrate Managed CLI Task Execution

**Objective:** 串联 Task、PermissionGate、workspace、runtime 和 process runner，形成第一条可测试执行链路。

**Files:**
- Create: `apps/api/src/modules/ai-runtime/run-managed-cli-task.ts`
- Modify: `apps/api/src/modules/ai-runtime/index.ts`
- Test: `apps/api/tests/e2e/managed-cli-task.test.ts`

**Steps:**
1. 写失败测试：权限拒绝时 Task 不进入 running，runtime 不被调用。
2. 写失败测试：workspace 准备失败时 Task 标记 failed 并记录 errorSummary。
3. 写成功测试：Task 从 pending -> running -> succeeded，AgentRun 记录 runtimeType `managed_cli`。
4. 写失败测试：runtime timeout 时 Task 标记 `timed_out`，AgentRun 标记 failed。
5. 实现 `runManagedCliTask` 编排：authorize -> create/update Task -> prepare workspace -> invoke runtime/process -> record AgentRun -> terminal Task。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/managed-cli-task.test.ts`。

**Verification:**
- Managed CLI 只能通过异步 Task 执行。
- Runtime 失败不会污染正式导图、不会创建 ChangeLog 或推进 Version。

### Task 7: Ingest CLI Output Into AgentRun And Candidate Gate

**Objective:** 将 CLI 输出解析为 ChatMessage 或 CandidateChangeSet，而不是直接修改正式导图。

**Files:**
- Create: `apps/api/src/modules/agent-runs/cli-output-ingestion.ts`
- Modify: `apps/api/src/modules/agent-runs/index.ts`
- Test: `apps/api/tests/modules/agent-runs/cli-output-ingestion.test.ts`

**Steps:**
1. 写测试：纯文本输出生成 assistant ChatMessage 草稿/port 调用，并完成 AgentRun。
2. 写测试：符合 candidate schema 的结构化输出创建 CandidateChangeSet，而不应用它。
3. 写测试：结构化输出 schema 错误时 AgentRun `parseStatus` 为 failed，并保存 schemaErrors。
4. 写测试：输出中包含“直接写数据库/修改正式导图”意图时被标记为 unsafe output。
5. 实现 `ingestManagedCliOutput`，依赖 ChatMessage repository port、CandidateChangeSet creation port 和 AgentRun tracker。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/agent-runs/cli-output-ingestion.test.ts`。

**Verification:**
- CLI 输出只能回到 `AgentRun`、`ChatMessage` 或 `CandidateChangeSet`。
- CandidateChangeSet 仍需用户确认或授权规则应用。

### Task 8: Add Software Project Managed CLI Workflows

**Objective:** 第一版只开放需求拆解、代码审查和执行报告三类高价值软件项目 Agent 工作流。

**Files:**
- Create: `apps/api/src/modules/modes/software-project-mode.ts`
- Create: `apps/api/src/modules/agents/software-project-agents.ts`
- Test: `apps/api/tests/e2e/software-project-managed-cli-workflow.test.ts`

**Steps:**
1. 写测试：软件项目模式下只有明确配置的 Agent 可使用 `managed_cli`。
2. 写测试：需求拆解 Agent 输出必须是 Markdown 报告或 CandidateChangeSet 草案。
3. 写测试：代码审查 Agent 输出必须是审查报告，不允许直接应用导图变更。
4. 写测试：执行型 Agent 输出契约必须落到 CandidateChangeSet 或报告，不能修改正式图。
5. 实现软件项目 Agent 配置工厂，默认 `canUseManagedCli: false`，只对显式工作流开启。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/software-project-managed-cli-workflow.test.ts`。

**Verification:**
- 第一版 Managed CLI 只覆盖明确授权的高价值场景。
- 其他模式仍默认走 Direct Proxy 或禁用 Managed CLI。

### Task 9: Implement Runtime Health And Circuit Breaker

**Objective:** 对 cc-switch Direct Proxy 和 Managed CLI 依赖做健康检查、降级和熔断。

**Files:**
- Create: `apps/api/src/modules/runtime-health/runtime-health.ts`
- Create: `apps/api/src/modules/runtime-health/index.ts`
- Test: `apps/api/tests/modules/runtime-health/runtime-health.test.ts`

**Steps:**
1. 写测试：连续成功保持 `healthy`。
2. 写测试：连续失败达到阈值进入 `degraded`，再达到熔断阈值进入 `unavailable`。
3. 写测试：熔断窗口内不会继续调用 runtime probe。
4. 写测试：冷却窗口后允许 half-open probe 并恢复 healthy。
5. 写测试：runtime unavailable 时导图查看、手动编辑、导出和只读分享能力仍可用标记为 unaffected。
6. 实现 `RuntimeHealthMonitor` 和 `CircuitBreaker` 纯逻辑。
7. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/runtime-health/runtime-health.test.ts`。

**Verification:**
- AI 相关功能降级不影响正式导图查看。
- cc-switch 不稳定不会导致业务事实层不可用。

### Task 10: Add Runtime Observability And Trace Chain

**Objective:** 串联请求、任务、运行、消息、候选变更和版本变化的追踪字段与查询接口。

**Files:**
- Create: `apps/api/src/modules/observability/runtime-tracing.ts`
- Create: `apps/api/src/modules/observability/index.ts`
- Modify: `apps/api/src/shared/request-context.ts` if new trace helpers are needed
- Test: `apps/api/tests/integration/runtime-tracing.test.ts`

**Steps:**
1. 写测试：`request_id` 可传入 Task、AgentRun、ChatMessage、CandidateChangeSet 创建 port。
2. 写测试：一次失败 runtime 能查询到 task、agentRun、errorCode、raw output/log ref。
3. 写测试：一次成功 candidate 输出能追踪到 candidateChangeSetId；若后续应用，再追踪到 changeLogId 和 versionId。
4. 写测试：缺失 request_id 时生成稳定格式的新 request_id。
5. 实现 `RuntimeTraceEvent`、`RuntimeTraceRepository` port 和 `recordRuntimeTrace/queryRuntimeTrace` service。
6. Run: `pnpm --filter @ai-mind-map/api test -- tests/integration/runtime-tracing.test.ts tests/shared/request-context.test.ts`。

**Verification:**
- 能从一次失败追溯到用户消息、runtime 调用、原始回复、候选变更或版本变化。
- 追踪不泄漏未授权 ShareLink 或 SourceRef 内容。

### Task 11: Write Production Runbook

**Objective:** 写清部署、健康检查、备份、恢复、日志、熔断和 Managed CLI 故障处理步骤。

**Files:**
- Create: `docs/superpowers/operations/production-runbook.md`
- Test: manual review plus quality gate fragment

**Steps:**
1. 记录服务启动和停止方式：API、worker、数据库、Redis/BullMQ 若启用、cc-switch 代理。
2. 记录数据库迁移、回滚和恢复前置检查。
3. 记录 cc-switch unavailable/degraded 时的降级行为。
4. 记录 Managed CLI 卡死、超时、权限拒绝、workspace 清理失败、输出解析失败的排查方式。
5. 记录定期备份和一致性巡检计划，链接 `docs/superpowers/operations/backup-and-restore.md`。
6. Run: `rg -n 'Managed CLI|cc-switch|backup|restore|timeout|circuit|consistency' docs/superpowers/operations/production-runbook.md`。

**Verification:**
- 运行手册可以指导非开发状态下的故障定位和恢复。
- 手册明确 AI 降级不影响正式导图查看和只读分享。

### Task 12: Add Phase 6 Quality Gate And Completion Record

**Objective:** 用自动检查和完成记录锁定 Phase 6 完成边界。

**Files:**
- Modify: `scripts/check-quality-gate.mjs`
- Create: `docs/superpowers/plans/YYYY-MM-DD-phase-6-completion-record.md`
- Test: `pnpm check`

**Steps:**
1. 扩展 quality gate，检查 `Task` model、task state machine、managed CLI runtime、controlled workspace、process runner、CLI output ingestion、runtime health、observability、production runbook。
2. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/tasks/task-state-machine.test.ts tests/modules/ai-runtime/managed-cli-runtime.test.ts tests/modules/workspaces/controlled-workspace.test.ts tests/modules/permissions/managed-cli-permission.test.ts`。
3. Run: `pnpm --filter @ai-mind-map/api test -- tests/integration/process-runner.test.ts tests/integration/runtime-tracing.test.ts`。
4. Run: `pnpm --filter @ai-mind-map/api test -- tests/e2e/managed-cli-task.test.ts tests/e2e/software-project-managed-cli-workflow.test.ts`。
5. Run: `pnpm --filter @ai-mind-map/api test -- tests/modules/agent-runs/cli-output-ingestion.test.ts tests/modules/runtime-health/runtime-health.test.ts`。
6. Run: `pnpm check`。
7. 写 Phase 6 completion record，列出已完成范围、验证命令、仍不包含的 provider/MCP/Prompt/Skill 管理系统。

**Verification:**
- Phase 6 completion record 明确 Managed CLI Runtime 的安全边界和降级能力。
- `pnpm check` 覆盖 Phase 0-6 必需结构。

## Completion Criteria

- 所有 Task 1-12 对应测试通过。
- Prisma schema validate 通过，并存在统一 `Task` migration。
- Managed CLI Runtime 只能通过 PermissionGate + Task + controlled workspace 执行。
- CLI 输出不会直接修改正式导图，只能进入 AgentRun、ChatMessage 或 CandidateChangeSet。
- Runtime health、circuit breaker 和 tracing 可复现故障路径。
- `docs/superpowers/operations/production-runbook.md` 与 Phase 6 completion record 已创建。
- `pnpm check` 通过或只剩与 Phase 6 无关、已记录的外部环境问题。
