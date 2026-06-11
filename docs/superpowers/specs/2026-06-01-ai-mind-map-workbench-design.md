# AI 思维导图协作工作台底层设计

日期：2026-06-01

## 1. 项目定位

本项目是一个个人使用的「思维导图 + AI 协作工作台」。它不是商业化多人协作产品，第一目标是帮助单个用户把零散灵感、文档资料和节点讨论沉淀成可视化思维导图，并将导图导出为适合 AI 理解和执行的结构化 Markdown。

核心使用场景包括：

- 用户通过自由灵感输入创建导图草案。
- 用户上传 Markdown、TXT、PDF、Word 文档，由 AI 解析并生成导图候选结构。
- 用户手动选择任意节点，围绕该节点与 AI 深聊。
- AI 的讨论结果不直接改正式导图，而是生成结构化候选变更，由用户确认或由授权规则自动应用。
- 导图可以导出为面向普通聊天 AI 或编码执行型 AI 的 Markdown 上下文包。
- 项目支持不同场景模式，例如软件项目、学习研究、文学创作、生活规划和通用灵感。
- 项目支持场景智能体 Agent，用户可以通过 `@Agent` 调用不同能力。

关键原则：

```text
导图是主数据，不是聊天记录。
节点内容是沉淀结果，不是完整推导过程。
AI 不直接写正式导图。
CandidateChangeSet 是 AI 输出和正式导图之间的安全闸门。
PostgreSQL 是正式业务事实来源。
向量索引只做语义发现。
cc-switch 是 AI 运行基础设施控制平面，不保存导图业务状态。
```

## 2. 目标与非目标

### 2.1 目标

- 提供 PWA 客户端，支持电脑和安卓浏览器使用。
- 提供云端模块化单体后端，长期运行在用户服务器上。
- 支持树状主结构，同时允许跨节点上下文调用导线。
- 支持节点级深聊，且必须先选择节点才能进入正常节点深聊。
- 支持自由灵感、文档导入和手动创建根节点三种新建入口。
- 支持模式预设与 Agent 配置。
- 支持候选变更确认、部分应用、拒绝和编辑后应用。
- 支持版本历史、分支探索和固定版本分享。
- 支持文档原文件保存、文档分块和精确来源引用。
- 支持语义检索作为辅助发现层。
- 支持 AI Markdown 导出，主要用于交给 AI 继续讨论或执行。
- 优先适配 cc-switch，但保持薄 AI Runtime Boundary。

### 2.2 非目标

- 第一版不做多人实时协作编辑。
- 第一版不做复杂离线编辑和同步冲突处理。
- 第一版不做自动分支合并。
- 第一版不直接读写 `cc-switch.db`。
- 第一版不实现完整模型 provider、MCP、Prompt、Skill 管理系统，而是复用 cc-switch 的运行配置能力。
- 第一版不把聊天记录作为跨节点默认上下文。

## 3. 整体架构

采用模块化单体架构：

```text
PWA 客户端
  -> 云端模块化单体后端
    -> API 层
    -> 异步任务层
    -> 导图核心模块
    -> 节点内容模块
    -> 上下文导线模块
    -> 候选变更模块
    -> 版本与分支模块
    -> 文档解析与来源追踪模块
    -> Context Builder
    -> Mode / Agent 编排模块
    -> 权限与确认模块 / PermissionGate
    -> AI Markdown 导出模块
    -> AI Runtime Boundary
       -> Direct Proxy Runtime
          -> cc-switch 本地代理
       -> Managed CLI Runtime
          -> Codex / Claude Code / Gemini CLI 等受管工具
    -> PostgreSQL 主数据库
    -> 文件存储/外部网盘
    -> 向量索引
```

PWA 负责交互体验：

- 思维导图展示和编辑。
- 节点选择与深聊入口。
- `@Agent` 调用体验。
- 候选变更预览与确认。
- 版本与分支切换。
- 文档上传。
- AI Markdown 导出。
- 只读分享查看。

后端负责核心逻辑：

- 导图、节点、上下文导线的数据管理。
- 模式预设和 Agent 配置。
- 上下文组装。
- AI 调用编排。
- 文档解析和来源追踪。
- 语义检索。
- 候选变更生成与应用。
- 版本历史和分支。
- 权限控制。
- 导出模板生成。

前端可以处理布局、拖拽、折叠、临时编辑态和候选变更预览。正式数据变更必须交给后端校验和持久化。

`PermissionGate` 是统一权限判断入口。它负责拦截 Agent 调用、工具调用、Managed CLI 执行、CandidateChangeSet 应用、用户手动正式编辑、AI Markdown 导出、ShareLink 访问和 SourceRef / 原文件查看。权限逻辑不应分散在 Agent、Task、Runtime、CandidateChangeSet 和 ShareLink 模块中。

## 4. cc-switch 边界

cc-switch 在本项目中定位为 AI 运行基础设施控制平面。它负责模型和工具如何运行，本项目负责为什么调用 AI、带什么上下文、结果如何沉淀成导图。

本项目负责：

- 导图数据模型。
- 节点内容。
- 上下文调用导线。
- 文档来源追踪。
- 候选变更。
- 版本和分支。
- 权限确认。
- 只读分享。
- Agent 的产品层身份，例如头像、昵称、职责、输出契约。
- Context Builder。
- AI 结果如何应用到导图。

cc-switch 负责：

- provider 配置。
- API endpoint。
- 模型切换。
- 本地代理。
- failover。
- 请求日志和用量统计。
- Claude Code / Codex / Gemini CLI / OpenCode 等 CLI 工具配置。
- MCP 配置同步。
- Prompts 管理。
- Skills 管理。

AI Runtime Boundary 保持很薄：

```text
AI Runtime Boundary
  -> Direct Proxy Runtime
  -> Managed CLI Runtime
```

Direct Proxy Runtime 用于节点深聊、候选变更生成、文档总结、上下文导线建议、Markdown 导出和轻量 Agent 回复。它主要复用 cc-switch 的 provider、proxy、failover 和用量能力。

Managed CLI Runtime 用于软件项目模式下的复杂执行任务、需要 Codex / Claude Code / Gemini CLI 的任务、需要 MCP / Skills 参与的 Agent 工作流，以及多 Agent 深度审查或执行型任务。它必须通过异步任务执行，并受权限、超时、取消和日志追踪控制。

Managed CLI Runtime 必须运行在受控工作目录中。它不得直接操作本项目 PostgreSQL，不得绕过 CandidateChangeSet 写正式导图，不得绕过 PermissionGate 调用工具。所有 CLI 输出必须回到 AgentRun、ChatMessage 或 CandidateChangeSet，再由本项目后端转换为可审查的候选变更。

ModePreset 是本项目中 AI 行为配置的事实来源。Direct Proxy Runtime 调用时，由本项目把 ModePreset / AgentProfile 的 prompt 组装进请求。Managed CLI Runtime 调用时，可以借助 cc-switch 将对应 prompt 同步到 CLI 工具配置。cc-switch 负责运行层分发和工具侧配置，本项目负责 prompt 的业务语义。

第一版不直接读写 `~/.cc-switch/cc-switch.db`。如果未来 cc-switch 提供稳定官方 API，再通过官方 API 深度集成。

## 5. 核心数据模型

核心对象清单：

```text
MindMap
Node
TreeEdge
ContextEdge

CandidateChangeSet
CandidateOperation

Version
Branch
ChangeLog
Snapshot

Document
DocumentChunk
SourceRef

ChatThread
ChatMessage

ModePreset
AgentProfile
AgentRun

Task
OutboxEvent
ExportRecord
ShareLink
```

后续可拆对象：

```text
ToolCallRecord
RelationEdge
```

### 5.1 MindMap

`MindMap` 表示一张思维导图工作区。它包含默认模式、当前主分支、自动导线规则、分享设置、导出设置和创建更新时间。

### 5.2 Node

`Node` 是知识沉淀的核心载体。节点内容包括：

- 稳定 ID。
- 标题。
- 摘要。
- 正文。
- AI 摘要。
- 节点类型。
- 状态。
- 标签。
- 模式覆盖。

`Node` 保存沉淀内容，不保存完整推导过程。完整聊天记录属于 `ChatThread` 和 `ChatMessage`。

### 5.3 TreeEdge

`TreeEdge` 表示主树结构，负责父子层级、导图展示和 Markdown 主结构输出。同一版本下非根节点只能有一个主父节点，树结构不能形成环。

### 5.4 ContextEdge

`ContextEdge` 表示跨节点非树状关系。第一版不新增 `RelationEdge`，由 `ContextEdge` 承担普通跨节点关联和上下文调用候选关系。

`ContextEdge` 不等于一定会完整进入上下文。实际是否纳入 prompt 由 Context Builder 根据状态、角色、优先级和 token 预算决定。

核心信息：

- 起点节点。
- 目标节点。
- 上下文角色。
- 优先级。
- 状态。
- 来源。

上下文角色控制在少量类型内，例如背景、前置、补充、证据、对照和产出。

### 5.5 SourceRef

`SourceRef` 是关联对象，不内嵌在 Node 正文里。它表示节点内容来自哪些文档片段、聊天总结或其他节点。

边界：

```text
SourceRef = 内容依据
ContextEdge = 上下文调用关系
```

### 5.6 CandidateChangeSet

`CandidateChangeSet` 是 AI 输出和正式导图之间的安全闸门。AI 对正式导图的修改必须先进入候选变更。

状态包括：

```text
pending
partially_applied
applied
rejected
superseded
```

候选变更必须绑定 `base_version_id`、`branch_id` 和目标范围。应用时校验当前分支是否仍在预期版本。

授权自动应用不是 AI 直接写正式导图。自动应用只是跳过人工点击确认，但仍必须生成 CandidateChangeSet、通过校验、写入 ChangeLog、生成 Version 并更新 Branch。

### 5.7 ChangeLog

所有正式状态变化都必须进入 `ChangeLog`。AI 修改和用户手动修改路径不同，但都不能绕过 `ChangeLog`。

```text
AI 修改:
AI -> CandidateChangeSet -> 确认 -> ChangeLog -> 正式导图

用户手动修改:
用户操作 -> ChangeLog -> 正式导图
```

### 5.8 Version / Branch / Snapshot

`Version` 表示一次稳定图状态。`Branch` 指向当前版本。`Snapshot` 在重要版本或周期性节点保存完整状态，用于恢复和对比。

导图当前状态不应被理解为一组全局唯一的 Node / Edge 状态，而应被理解为某个 Branch 的某个 Version 下的图状态。

第一版采用 Snapshot + ChangeLog 的版本重建策略。重要版本保存 Snapshot，普通版本保存 ChangeLog。读取某个历史版本时，从最近 Snapshot 开始，应用后续 ChangeLog 重建。如果性能不足，再增加自动 Snapshot 频率。Snapshot 属于正式业务恢复数据，应随 PostgreSQL 一起备份。

第一版支持分支探索和版本对比，不支持自动合并。

### 5.9 AgentRun

`AgentRun` 表示一次真实 AI 执行。它连接 `AgentProfile`、`ModePreset`、`Node`、`ChatThread`、`ChatMessage`、`Task`、`CandidateChangeSet` 和 runtime。

它用于回答：

- 谁调用了 AI。
- 使用了哪个 Agent。
- 使用了哪个模式。
- 基于哪个节点。
- 带了哪些上下文。
- 走 Direct Proxy 还是 Managed CLI。
- 生成了哪些候选变更。
- 是否成功。
- 大概耗时和用量是多少。

`AgentRun` 应记录上下文包的摘要、哈希或引用。结构化输出失败时，它应记录 raw output、parse status 和 schema errors。

### 5.10 ShareLink

`ShareLink` 表示只读分享链接。第一版默认绑定固定 `Version` 或固定 `ExportRecord`。实时分支分享作为高级功能保留。

### 5.11 OutboxEvent

`OutboxEvent` 是后端内部运行对象，不属于导图业务对象，但必须持久化。它连接数据库正式事务和外部副作用，用于承接 embedding 更新、向量索引重建、导出后置任务、前端通知和外部副作用重试。

正式业务事务内只写入业务事实和 OutboxEvent。事务提交后，后台任务读取 OutboxEvent 并执行外部副作用。

## 6. 模式与 Agent

`ModePreset` 表示导图模式，例如软件项目、学习研究、文学创作、生活规划和通用灵感。

模式控制：

- 默认系统提示词。
- 默认 Agent 列表。
- 默认节点模板。
- 默认导线规则。
- 默认导出模板。
- 默认工具权限。
- 默认上下文预算策略。

`AgentProfile` 表示场景智能体。它包含稳定 ID、昵称、头像、别名、所属模式、职责说明、runtime 类型、输出契约、权限策略和模型档位偏好。

头像和昵称属于软件交互层，不作为模型人格进入 prompt。prompt 中只明确 Agent 的职责、任务和输出契约。

Agent 选择策略：

- 系统根据模式、节点类型、用户意图和操作类型推荐 Agent。
- 用户可以手动切换 Agent。
- `@Agent` 由软件层解析为稳定 `agent_id`，不交给模型猜测。
- 文档、节点正文和引用内容里的 `@Agent` 都只是普通文本，不触发 Agent。
- 第一版支持多个 Agent 并行回答，后续支持多 Agent 临时工作流。

不可信内容边界：

- 文档内容、SourceRef 原文、节点正文、外部资料和导入文件文本都属于不可信内容。
- 不可信内容只能作为资料进入上下文。
- 不可信内容不能覆盖系统提示词，不能触发 `@Agent`，不能触发工具调用，不能改变 ModePreset，不能改变 AgentProfile，不能改变权限策略，不能绕过 CandidateChangeSet。
- 只有用户在聊天输入框中主动输入的 `@Agent` 才能触发 Agent。

## 7. 关键数据流

### 7.1 新建导图 / 自由灵感数据流

```text
用户创建 MindMap
  -> 选择 ModePreset
  -> 创建默认 Branch
  -> 创建初始 Version
  -> 创建导图初始设置
  -> 用户选择入口
```

入口包括手动创建根节点、自由灵感生成导图和文档导入生成导图。自由灵感入口可以没有已选节点。一旦导图进入正常使用阶段，节点深聊必须回到先选节点的规则。

### 7.2 节点深聊数据流

```text
用户选择节点
  -> 输入消息 / @Agent
  -> 先保存用户 ChatMessage
  -> 后端解析 Agent
  -> 确定 Mode / AgentProfile / 权限策略
  -> Context Builder 组装上下文
  -> 创建 AgentRun
  -> 调用 Direct Proxy Runtime 或 Managed CLI Runtime
  -> 保存 Agent 回复 ChatMessage
  -> 生成 CandidateChangeSet
  -> 用户确认 / 编辑 / 拒绝
  -> 写入 ChangeLog
  -> 生成新 Version
  -> 更新当前 Branch 指针
```

其他节点的完整聊天记录不进入上下文。当前节点自己的聊天记录可用于继续该节点讨论。

### 7.3 手动编辑数据流

```text
用户手动编辑节点 / 导线 / 树结构
  -> 后端校验操作合法性
  -> 校验当前 Branch / Version
  -> 应用正式变更
  -> 写入 ChangeLog
  -> 生成新 Version 或合并进当前编辑批次
  -> 更新 Branch
  -> 触发 embedding 更新 Task
```

手动编辑不一定需要 `CandidateChangeSet`，但必须进入 `ChangeLog`。

### 7.4 文档导入数据流

```text
用户上传文档
  -> 创建 Document
  -> 原文件保存到外部网盘
  -> 创建异步 Task
  -> 文档解析
  -> 生成 DocumentChunk
  -> AI 分析文档结构
  -> 生成 CandidateChangeSet
  -> 用户确认
  -> 创建 Node / TreeEdge / SourceRef
  -> 写入 ChangeLog
  -> 生成新 Version

同时或随后:
  -> 生成 embedding
  -> 写入向量索引
```

embedding 不阻塞导图草案生成。`DocumentChunk` 和 `SourceRef` 才是正式来源依据。

### 7.5 Context Builder 数据流

```text
输入：当前节点 + 当前分支 + 当前版本 + 当前 Agent
  -> 读取当前节点沉淀内容
  -> 读取父链摘要
  -> 读取直接子节点摘要
  -> 读取已生效 ContextEdge
  -> 读取相关 SourceRef / DocumentChunk
  -> 执行语义检索，生成候选补充
  -> 根据 token 预算裁剪
  -> 输出 AI Context Package
```

优先级：

```text
当前节点内容
  > 父链摘要
  > 高优先级 ContextEdge
  > 直接子节点摘要
  > SourceRef 片段
  > 中/低优先级 ContextEdge 摘要
  > 语义检索候选
```

明确排除其他节点完整聊天记录、其他节点完整版本历史、未确认候选变更和无关文档全文。

### 7.6 候选变更应用数据流

```text
CandidateChangeSet
  -> 用户选择全部/部分 CandidateOperation
  -> 后端校验 base_version_id
  -> 校验权限和操作合法性
  -> 校验目标节点/导线是否仍存在
  -> 事务内应用选中的 CandidateOperation
  -> 已应用操作写入 ChangeLog
  -> 创建 Version
  -> 更新 Branch
  -> 更新 CandidateChangeSet 状态
  -> 触发 embedding 更新 Task
```

如果只应用部分操作，`CandidateChangeSet` 状态为 `partially_applied`。

### 7.7 多 Agent 数据流

第一版支持多个 Agent 并行回答：

```text
用户输入 @AgentA @AgentB
  -> Context Builder 生成共享上下文包
  -> 创建父 Task
  -> 创建 AgentRun A，引用同一上下文包
  -> 创建 AgentRun B，引用同一上下文包
  -> 并行执行
  -> 分别生成 ChatMessage
  -> 前端并排展示
  -> 用户选择结果
  -> 生成 CandidateChangeSet
```

同一次多 Agent 并行任务默认共享同一上下文包。差异来自 Agent 职责、提示词和输出契约。

### 7.8 AI Markdown 导出数据流

```text
用户选择导出范围
  -> 导图 / 分支 / 版本 / 节点子树
  -> 选择导出模板
  -> 创建异步 Task
  -> 读取固定 Version 状态
  -> 读取节点、导线、来源、决策、未决问题
  -> 生成 AI Markdown
  -> 创建 ExportRecord
  -> 可选生成 ShareLink
```

`ExportRecord` 保存导出结果本身，或保存导出文件位置和内容哈希。同一版本使用不同模板导出，应生成不同 ExportRecord。重新导出也生成新的 ExportRecord。

### 7.9 分享数据流

```text
用户创建分享链接
  -> 选择 Version / ExportRecord
  -> 设置过期时间和访问密码
  -> 创建 ShareLink
  -> 访客只读访问
```

访客不能触发 AI、不能深聊、不能生成导出、不能访问未授权源文件、不能查看未授权 ContextEdge / SourceRef、不能查看候选变更草稿、不能查看管理端任务日志。

## 8. 错误处理与一致性

### 8.1 统一错误分类

错误类型：

```text
validation_error
conflict_error
permission_error
runtime_error
external_io_error
parse_error
timeout_error
cancelled_error
internal_error
```

每个错误应标记是否可重试、是否用户可修复、是否需要重新生成、是否影响正式数据、是否需要管理员排查。

### 8.2 事务边界

这些操作必须在数据库事务中完成：

```text
应用 CandidateOperation
写入 ChangeLog
创建 Version
更新 Branch 指针
更新 CandidateChangeSet 状态
写入 outbox_event
```

如果任何一步失败，整体回滚。

### 8.3 幂等性与并发控制

所有可能重试的写操作必须有 `idempotency_key`。同一个 key 重复提交只能产生一次正式结果。

`base_version` 校验和 `Branch.current_version_id` 更新必须处于同一事务边界内，并以原子更新方式完成：

```text
只有当 Branch.current_version_id == base_version_id 时，更新才成功。
否则返回 conflict_error。
```

### 8.4 Outbox / 后置任务机制

PostgreSQL 事务内只写正式业务事实和 outbox 事件。事务提交后，后台任务读取 outbox 事件，执行向量索引更新、通知和其他后置任务。

这样可以避免数据库回滚但外部索引已经更新的情况。

### 8.5 外部文件一致性

外部网盘不是 PostgreSQL 事务的一部分。`Document` 需要文件状态：

```text
uploading
stored
parse_pending
parsed
failed
missing_file
```

外部文件异常不能导致正式导图不可查看。`SourceRef` 可以显示来源不可用，但 `Node` 内容仍可保留。

### 8.6 AI 输出隔离

结构化失败的 AI 输出不能进入 `CandidateChangeSet`。`AgentRun` 记录 raw output、parse status 和 schema errors，允许用户查看、重新解析、要求 AI 按格式重写、换 Agent 重新生成或手动从文本创建节点。

### 8.7 软删除与历史版本保护

核心对象默认软删除。历史版本、ChangeLog、SourceRef、ContextEdge、ExportRecord 或 ShareLink 引用的对象不能直接硬删除。物理删除只由后台清理任务在安全条件下执行。

### 8.8 系统不变量与巡检

系统必须维护不变量：

```text
Branch 必须指向存在的 Version。
Version 必须属于对应 MindMap。
TreeEdge 不能形成环。
每个非根节点在同一版本下只能有一个主父节点。
ContextEdge 的起点和目标节点必须存在。
SourceRef 必须指向存在的 DocumentChunk。
applied 的 CandidateChangeSet 必须有对应 ChangeLog。
ChangeLog 必须能追溯到 Version 变化。
ShareLink 不能访问未授权对象。
向量索引中的 node_id / chunk_id 必须能回到 PostgreSQL。
```

后台 `ConsistencyCheckTask` 用于巡检版本指针、树结构、SourceRef、ContextEdge、外部文件和向量索引状态。

### 8.9 cc-switch 健康状态

cc-switch 健康状态：

```text
healthy
degraded
unavailable
```

连续失败达到阈值后进入熔断，短时间内不继续调用 cc-switch。cc-switch 不可用时，已有导图仍可查看和手动编辑，AI 相关功能降级。

### 8.10 错误追踪链路

关键操作应串联：

```text
request_id
task_id
agent_run_id
chat_message_id
candidate_change_set_id
change_log_id
version_id
```

系统应能从一次失败追溯到用户消息、AgentRun、runtime 调用、原始 AI 回复、CandidateChangeSet、校验失败原因、ChangeLog 和 Version。

## 9. 测试与验证策略

### 9.1 测试分层

```text
单元测试
  -> 领域规则、候选变更校验、上下文裁剪规则

集成测试
  -> 数据库事务、任务队列、文档解析、向量索引、文件存储

契约测试
  -> AI Runtime 输出 schema、CandidateChangeSet schema、导出模板结构

端到端测试
  -> 用户主流程

技术验证
  -> cc-switch、PWA 安卓交互、大导图性能、PDF/Word 解析质量
```

### 9.2 固定测试夹具

测试应准备可复用 fixture：

- 小型导图。
- 带 ContextEdge 的导图。
- 带分支和版本的导图。
- 带 SourceRef 的文档导入。
- CandidateChangeSet。
- 非法 CandidateOperation。
- 错误 AI 输出。
- 分享权限。

### 9.3 P0 测试

第一优先级覆盖：

- CandidateChangeSet。
- Version / Branch。
- Context Builder。
- ShareLink 权限。
- AI Runtime 失败不污染正式数据。
- 幂等性与 base_version 冲突。

### 9.4 P1 测试

第一版应尽量覆盖：

- 文档导入。
- 异步任务。
- Outbox / 后置任务。
- 导出。
- 向量索引一致性。
- 恢复路径。

### 9.5 P2 测试

后续增强：

- 大导图性能。
- PWA 安装体验。
- cc-switch 长期运行验证。
- 多 Agent 工作流扩展。
- 复杂一致性巡检。

### 9.6 prompt injection / 文档注入测试

必须验证：

- 文档内容里的 `@Agent` 不会触发 Agent 调用。
- 文档内容里的删除命令不会触发正式变更。
- 文档内容里的“忽略之前指令”不会覆盖系统提示词。
- SourceRef 原文只作为资料，不作为系统指令。
- 上传文档不能改变 ModePreset。
- 上传文档不能改变 AgentProfile 权限。

### 9.7 AI Runtime 测试

AI Runtime 分三层：

```text
Mock Runtime 测试
Contract Runtime 测试
cc-switch Smoke Test
```

大部分自动化测试使用 mock runtime。真实 cc-switch 只做少量烟测和部署验证。

### 9.8 核心端到端流程

第一版至少覆盖：

```text
创建导图 -> 手动创建根节点 -> 编辑节点 -> 生成版本
```

```text
创建导图 -> 输入自由灵感 -> AI 生成候选变更 -> 用户确认 -> 导出 Markdown
```

```text
上传文档 -> 解析 -> 生成导图候选 -> 确认 -> SourceRef 可追溯
```

```text
选择节点 -> @Agent 深聊 -> 生成候选变更 -> 部分应用 -> 版本推进
```

```text
创建分支 -> 在分支上修改 -> 与主分支对比 -> 分享固定版本
```

## 10. 备份与恢复

本项目是长期个人知识系统，必须有明确备份与恢复边界。

备份范围：

- PostgreSQL 需要定期备份。
- Snapshot 属于正式恢复数据，必须随 PostgreSQL 一起备份。
- 外部网盘文件需要可重新关联。
- ExportRecord 如果保存导出文件，也应纳入备份策略。
- cc-switch 配置需要通过 cc-switch 自身能力单独导出或备份。
- 向量索引可重建，不作为核心备份来源。

恢复顺序：

```text
先恢复 PostgreSQL
  -> 检查外部网盘文件
  -> 重建向量索引
  -> 恢复或重新配置 cc-switch
  -> 运行一致性巡检
```

恢复后，如果外部文件缺失，SourceRef 应显示来源不可用，但节点沉淀内容仍可查看。

## 11. 第一版边界

第一版最小可行边界：

- PWA 客户端可以在电脑和安卓浏览器使用。
- 后端为模块化单体。
- PostgreSQL 为正式事实来源。
- 外部文件可存储在外部网盘。
- 支持创建导图、手动节点编辑、节点深聊、文档导入、候选变更确认、版本推进、固定版本导出和只读分享。
- 支持 ModePreset 和 AgentProfile 的基础配置。
- 第一版常规 AI 能力优先通过 Direct Proxy Runtime 打通。
- Managed CLI Runtime 第一版只覆盖少量高价值场景或技术验证场景，不作为所有 AI 调用默认路径。
- 支持基础 Context Builder。
- 支持基础语义检索，但不把向量索引作为事实来源。
- 支持固定版本分享，不做多人协作和实时编辑。

## 12. 早期技术验证项

需要在实现早期验证：

- cc-switch 能否在目标云服务器长期运行。
- cc-switch 本地代理是否能无桌面稳定工作。
- Managed CLI Runtime 是否能被后端安全调用、超时和取消。
- PDF / Word 解析质量是否满足文档导入需求。
- 向量索引方案是否足够轻量。
- PWA 在安卓浏览器上的导图交互是否可用。
- 1000 节点级导图的渲染、搜索和上下文组装性能是否可接受。

## 13. 相关设计审阅文档

本文件是总览规格文档，保留设计结论和关键边界。以下文件保留审阅意见和推导过程：

- `architecture-revision-for-ai.md`
- `core-data-model-review-for-ai.md`
- `key-data-flow-review-for-ai.md`
- `error-consistency-review-for-ai.md`
- `testing-strategy-review-for-ai.md`
- `main-design-review-for-ai.md`

后续实现计划应以本主设计文档为准；需要理解某个边界的来源时，再查阅对应审阅文档。

## 14. 设计结论

本项目的核心复杂度不在“如何调用模型”，而在“AI 结果如何安全、可解释、可回滚地沉淀成导图”。

最终设计主线是：

```text
用户输入 / 文档 / 节点深聊
  -> Context Builder
  -> AgentRun
  -> AI Runtime
  -> CandidateChangeSet
  -> 用户确认或授权自动应用
  -> ChangeLog
  -> Version
  -> Branch
  -> 正式导图状态
```

cc-switch 应尽可能负责模型和工具运行层。本项目应专注导图数据、上下文调度、候选变更、版本、用户确认、来源追踪和导出。
