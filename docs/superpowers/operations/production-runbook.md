# Phase 6 Production Runbook

本文档用于 Phase 6 生产运行、故障定位和恢复。目标读者是值班、运维和非开发排障人员。若本手册与部署平台命令不一致，以生产平台标准操作为准，但必须保留本手册中的安全边界：AI / Managed CLI 降级不得影响正式导图查看、手动编辑和固定版本读取。

相关文档：

- 备份与恢复边界：`docs/superpowers/operations/backup-and-restore.md`
- Phase 6 组件范围：Task、Managed CLI Runtime、Controlled Workspace、Process Runner、Runtime Health、Observability、cc-switch 熔断

## 1. 值班总览

### 1.1 关键组件

| 组件 | 作用 | 生产关注点 |
| --- | --- | --- |
| API 服务 | 提供导图、文档、Agent、任务接口 | HTTP 健康、数据库连接、请求错误率 |
| PostgreSQL | 存储正式业务事实和任务状态 | 备份、迁移、锁、复制延迟、容量 |
| Task 状态机 | 承载 Managed CLI 和长耗时异步任务 | pending/running 堆积、超时、取消、失败率 |
| Managed CLI Runtime | 受控调用 Codex / Claude Code / Gemini CLI 等工具 | 权限、超时、输出解析、原始日志 |
| Controlled Workspace | 为每个 CLI Task 提供隔离工作目录 | 路径越界、磁盘占用、清理策略 |
| Process Runner | 启动、停止、追踪 CLI 子进程 | 僵尸进程、卡死、退出码、stdout/stderr |
| Runtime Health | 追踪 cc-switch 和 runtime 可用性 | healthy/degraded/unavailable、熔断状态 |
| Observability | 串联 request_id/task_id/agent_run_id 等链路 | 日志检索、错误分类、耗时分布 |
| cc-switch | AI provider 路由和 Direct Proxy 依赖 | 不可用降级、熔断恢复、配置一致性 |

### 1.2 事故优先级

- P0：正式导图无法读取、数据库不可用、恢复边界受损。
- P1：写入不可用、版本/快照/权限异常、任务大量卡死影响主要业务。
- P2：AI 功能降级、cc-switch 不可用、Managed CLI 全部失败但导图核心功能正常。
- P3：单个 AgentRun、单个 Task、单个导入/导出失败。

### 1.3 安全原则

- 不在生产机器上手动修改数据库业务数据，除非已有审批和可回滚脚本。
- 不把 Managed CLI 工作目录中的文件直接写回正式导图；输出必须进入 `AgentRun`、`ChatMessage` 或 `CandidateChangeSet`。
- 不把 Vector Index、缓存、运行中进程状态当作恢复事实；以 PostgreSQL、不可变快照、外部文件元数据和固定导出记录为准。
- cc-switch 或 AI runtime 失败时，优先降级 AI 能力，保留正式导图查看、手动编辑、固定版本读取和分享读取。

## 2. 服务启动与停止

### 2.1 启动前检查

- 确认生产配置已加载：数据库连接、cc-switch 配置、Managed CLI provider 配置、工作目录根路径、日志路径、密钥引用。
- 确认 PostgreSQL 可连接，迁移历史与当前应用版本匹配。
- 确认 Controlled Workspace 根目录存在、权限正确、剩余磁盘空间充足。
- 确认 cc-switch 可访问；若不可访问，允许 API 以 AI 降级模式启动。
- 确认没有旧版本 API 实例仍在写入同一数据库，避免迁移期间双写。

### 2.2 标准启动顺序

1. 启动 PostgreSQL 或确认托管数据库处于可写状态。
2. 启动 cc-switch 或确认其健康检查可用。
3. 启动 API 服务。
4. 启动或恢复异步任务 worker / process runner。
5. 执行健康检查：API、数据库、Task worker、Runtime Health、cc-switch。
6. 抽样验证正式导图读取、手动编辑、固定版本读取、Managed CLI 授权任务。

### 2.3 标准停止顺序

1. 将入口流量从当前实例摘除，停止接收新请求。
2. 禁止创建新的 Managed CLI Task 和高风险 Agent 工作流。
3. 等待短任务完成；对超过维护窗口的 `running` Task 发送取消请求。
4. Process Runner 终止受控子进程，并写入退出码、取消原因和日志引用。
5. 停止 worker / process runner。
6. 停止 API 服务。
7. 如需数据库维护，再停止写入或切换 PostgreSQL。

### 2.4 异常停止后恢复

- 查询上次停止前处于 `running` 的 Task。
- 对已无活跃进程的 Task 标记为 `failed` 或 `cancelled`，错误摘要写明 `process_missing_after_restart`。
- 对仍有活跃进程但超过超时阈值的 Task 标记为 `timed_out` 并终止进程。
- 检查 Controlled Workspace 是否有孤儿目录，按保留策略归档或清理。
- 用 request_id/task_id 回看日志，确认没有 CLI 输出绕过 CandidateChangeSet 直接进入正式导图。

## 3. 部署与数据库迁移

### 3.1 部署前清单

- 确认本次版本包含的 Prisma migration 已通过预发环境验证。
- 确认备份完成且可恢复，参考 `docs/superpowers/operations/backup-and-restore.md`。
- 确认迁移脚本不会长时间锁住高频读写表；高风险迁移应拆分为 expand/migrate/contract。
- 确认 Task worker 可暂停，避免迁移中继续启动 Managed CLI。
- 确认回滚策略已经写入发布单：应用回滚、数据库前滚修复、数据恢复触发条件。

### 3.2 迁移执行策略

1. 进入维护或低流量窗口。
2. 暂停新 Task 创建和 Managed CLI worker。
3. 创建数据库备份并记录备份 ID、时间、schema 版本、应用版本。
4. 执行 migration。
5. 验证 Prisma migration history、关键表结构、索引和约束。
6. 启动 API 和 worker。
7. 验证读写、AgentRun 创建、Task 状态转换、cc-switch 健康、日志链路。

### 3.3 回滚策略

- 应用层问题：优先回滚应用版本，数据库保持已迁移版本，使用兼容性逻辑继续服务。
- 可前滚修复的问题：创建新的修复 migration，不直接编辑已执行 migration 文件。
- 破坏性迁移失败且数据不可读：停止写入，按 `backup-and-restore.md` 恢复 PostgreSQL、快照、外部文件和固定导出记录。
- 不回滚的内容：运行中进程状态、临时 workspace、缓存和向量索引；这些是可重建状态。
- 恢复后必须运行一致性检查，确认固定版本、SourceRef、ExportRecord、ShareLink 可读。

## 4. 健康检查与熔断

### 4.1 基础健康检查

- API：健康接口返回成功，错误率和延迟在阈值内。
- 数据库：连接池可用，慢查询和锁等待正常，迁移版本匹配。
- Task：`pending` 未异常堆积，`running` 数量符合 worker 容量，失败率无突增。
- Process Runner：无大量僵尸进程，无超时任务堆积，stdout/stderr 日志可读取。
- Controlled Workspace：磁盘空间充足，无路径越界告警，清理任务正常。
- Runtime Health：cc-switch 和 Managed CLI provider 状态为 `healthy` 或可解释的 `degraded`。
- Observability：request_id、task_id、agent_run_id 能串联查询。

### 4.2 cc-switch 状态定义

- `healthy`：健康检查成功，AI 请求成功率和延迟正常。
- `degraded`：部分 provider 失败、延迟升高或短时间错误率升高，系统仍可尝试降级路由。
- `unavailable`：连续失败达到阈值或 cc-switch 不可访问，进入熔断。

### 4.3 熔断处理

1. 确认 Runtime Health 状态和最近失败原因。
2. 熔断期间停止继续调用 cc-switch，避免请求风暴。
3. 禁用或降级 AI chat、Agent workflow、Managed CLI 中依赖 provider 的步骤。
4. 保留正式导图查看、手动编辑、固定版本读取、导出读取和 ShareLink 读取。
5. 通知用户 AI 能力暂不可用，并提示核心数据仍可访问。
6. cc-switch 恢复后先进入半开探测，只放行少量请求。
7. 探测稳定后恢复为 `healthy`，再逐步恢复 Agent 工作流和 Managed CLI。

### 4.4 cc-switch 不可用排查

- 检查 cc-switch 进程或托管服务是否运行。
- 检查配置文件、provider key 引用、网络出口和代理设置。
- 检查最近是否变更模型路由、限流策略或密钥。
- 检查 API 日志中的错误分类：连接失败、认证失败、限流、超时、响应格式异常。
- 若为 provider 级故障，切换到备用 provider；若为 cc-switch 本身故障，保持 AI 降级并恢复 cc-switch。

## 5. Managed CLI 故障处理

### 5.1 通用定位步骤

1. 根据用户报错或时间窗口找到 `request_id`。
2. 用 `request_id` 查询 `task_id`、`agent_run_id`、`chat_message_id`、`candidate_change_set_id`。
3. 查看 Task 状态、错误摘要、超时时间、取消标记和日志引用。
4. 查看 Process Runner 的退出码、stdout、stderr 和运行耗时。
5. 查看 Controlled Workspace 路径、输入文件准备结果和输出文件收集结果。
6. 确认 PermissionGate 决策：允许、拒绝、需要显式授权。
7. 判断是否影响正式导图；若只影响候选变更或 AgentRun，按 P2/P3 处理。

### 5.2 CLI 卡死

症状：Task 长时间 `running`、无 stdout/stderr 新增、进程仍存在。

处理：

1. 确认 Task 是否超过预期耗时但未到硬超时。
2. 检查进程是否等待交互输入、权限确认、网络响应或文件锁。
3. 若用户仍需要结果，可先保留进程并提高观察频率；否则发送取消请求。
4. 取消无效时由 Process Runner 强制终止进程树。
5. 标记 Task 为 `cancelled` 或 `failed`，错误摘要写明卡死阶段。
6. 保留 workspace 和日志，供后续复盘。

### 5.3 CLI 超时

症状：Task 状态为 `timed_out`，或日志显示 Process Runner 因超时终止。

处理：

1. 确认超时阈值是否符合任务类型和 AgentProfile。
2. 检查 stdout/stderr 是否已产生可用部分结果。
3. 不将部分输出直接写入正式导图；如可用，只作为 AgentRun 日志或候选草稿。
4. 终止残留进程，确认没有继续写 workspace。
5. 对可重试任务，缩小输入范围或切换更合适的 provider/CLI 后重新创建 Task。
6. 若同类任务批量超时，进入熔断或降低并发。

### 5.4 Permission denied

症状：Task 创建失败、Process Runner 未启动、stderr 包含权限拒绝、PermissionGate 返回拒绝。

处理：

1. 区分系统文件权限拒绝和业务 PermissionGate 拒绝。
2. 对业务拒绝，确认 ModePreset、AgentProfile、用户角色和显式授权是否满足要求。
3. 对高风险工具调用，要求用户重新确认授权，不得由运维代替用户授权。
4. 对系统权限，检查 CLI 可执行文件权限、workspace 读写权限、临时目录权限和运行用户权限。
5. 修复权限后重试；原失败 Task 保留为审计记录，不直接改写为成功。

### 5.5 输出解析失败

症状：CLI 退出码成功但结构化输出解析失败，AgentRun 有 parse status 或 schema errors。

处理：

1. 查看原始 stdout/stderr 日志引用。
2. 判断是 schema 版本不匹配、模型输出非 JSON、字段缺失、内容过长还是编码问题。
3. 若原始内容可读，将其作为 ChatMessage 或 AgentRun 原始记录保留。
4. 不从解析失败输出直接生成正式变更；必要时人工复制为新请求重新运行。
5. 若同一 agent 连续失败，暂停该 AgentProfile，修正输出契约或 prompt 后再恢复。
6. 将 schema errors 关联到 `agent_run_id` 和 `task_id`，便于后续统计。

## 6. 日志与观测

### 6.1 必查字段

- `request_id`：一次入口请求的总链路。
- `task_id`：异步任务和状态机。
- `agent_run_id`：Agent 执行记录。
- `chat_message_id`：用户消息或 AI 回复。
- `candidate_change_set_id`：候选变更。
- `change_log_id`：正式变更日志。
- `version_id`：导图固定版本。

### 6.2 日志检查顺序

1. 从用户时间、用户 ID、接口路径或错误提示定位 `request_id`。
2. 用 `request_id` 找到 Task 和 AgentRun。
3. 查看 Runtime Health 事件，确认是否处于 degraded/unavailable。
4. 查看 Process Runner stdout/stderr 日志引用。
5. 查看 PermissionGate 决策日志。
6. 查看 CandidateChangeSet 是否生成，是否被用户接受。
7. 若正式版本异常，再查看 ChangeLog 和 Version。

### 6.3 告警建议

- API 5xx 错误率超过阈值。
- PostgreSQL 连接池耗尽、锁等待过长、磁盘空间不足。
- Task `pending` 或 `running` 堆积超过 worker 容量。
- Managed CLI 超时率、取消率、解析失败率突增。
- cc-switch 连续失败进入 degraded/unavailable。
- Controlled Workspace 磁盘使用率超过阈值或清理失败。
- 同一用户或同一 AgentProfile 高频触发 PermissionGate 拒绝。

## 7. 备份、恢复与一致性巡检

### 7.1 定期备份计划

- 每日完整 PostgreSQL 备份，保留周期按业务恢复目标执行。
- 高频业务期增加增量备份或 WAL 归档。
- 备份 Prisma schema 和 `apps/api/prisma/migrations/`。
- 备份外部原始文件、导出文件、快照 payload、ShareLink 记录和 cc-switch 配置。
- 记录每次备份的应用版本、schema 版本、备份 ID、开始/结束时间和校验结果。
- 不需要备份缓存、临时 workspace、运行中进程状态和可重建向量索引作为权威事实。

### 7.2 一致性巡检计划

每日：

- 抽样验证导图读取、固定版本读取、SourceRef 追溯。
- 检查 Task 是否存在长时间 `pending/running`。
- 检查 Managed CLI 超时、取消、解析失败趋势。
- 检查 Controlled Workspace 磁盘使用和孤儿目录。

每周：

- 验证备份可恢复到隔离环境。
- 检查 `Snapshot` 覆盖固定版本。
- 检查 `ExportRecord.contentHash` 与文件/inline 内容一致。
- 检查非删除 `Document.storageUri` 外部文件是否可访问。
- 检查 ShareLink 只指向固定 `Version` 或固定 `ExportRecord`。
- 重建或校验 Vector Index 与 PostgreSQL 事实一致。

### 7.3 恢复演练

1. 在隔离环境恢复 PostgreSQL。
2. 校验 Prisma migration history。
3. 恢复快照 payload、外部原始文件和导出文件。
4. 恢复 ShareLink 前确认目标固定版本或固定导出可读。
5. 恢复 cc-switch 配置和 runtime 环境模板。
6. 重建向量索引。
7. 运行一致性检查并记录结果。
8. 抽样验证导图、SourceRef、固定导出和 ShareLink。

## 8. 常见故障速查

| 症状 | 优先检查 | 处理方向 |
| --- | --- | --- |
| 导图无法读取 | API、PostgreSQL、Version/Snapshot | P0，停止写入并准备恢复 |
| AI 聊天失败但导图可读 | cc-switch、Runtime Health、provider 日志 | P2，AI 降级和熔断 |
| Task 大量 pending | worker 容量、队列、数据库锁 | 降低入口并发，恢复 worker |
| Task 大量 timed_out | provider 延迟、CLI 卡死、超时阈值 | 熔断 Managed CLI 或降低并发 |
| Permission denied | PermissionGate、用户授权、workspace 权限 | 区分业务拒绝和系统权限 |
| 输出解析失败 | stdout/stderr、schema errors、AgentProfile | 暂停相关 AgentProfile 并修复契约 |
| workspace 磁盘满 | 孤儿目录、保留策略、清理任务 | 停止新 CLI Task，归档/清理 |
| 分享链接异常 | ShareLink、ExportRecord、Version | 确认目标是固定且可读 |

## 9. 事故收尾

- 记录事故级别、开始/恢复时间、影响范围、根因、处置动作。
- 保存 request_id、task_id、agent_run_id、日志引用和相关备份 ID。
- 确认是否需要补跑一致性检查或恢复演练。
- 对熔断阈值、超时阈值、权限策略、清理策略提出改进项。
- 若涉及数据恢复，更新 `backup-and-restore.md` 或本手册中的实际操作差异。
