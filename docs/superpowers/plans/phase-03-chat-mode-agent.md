# Phase 3 Chat Mode Agent Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 打通节点深聊、ModePreset、AgentProfile、Context Builder、Direct Proxy Runtime 和候选变更生成的第一版 AI 闭环。

**Architecture:** 正常节点深聊必须基于已选节点。后端先保存用户 `ChatMessage`，解析用户输入框中的 `@Agent`，组装上下文，创建 `AgentRun`，调用 Direct Proxy Runtime，保存 AI 回复，并将结构化变更写入 `CandidateChangeSet`。AI 回复失败或结构化解析失败只记录到 `AgentRun`，不能污染正式导图。

**Tech Stack:** 依赖 Phase 1 的节点 / 版本能力与 Phase 2 的候选变更能力；依赖 Phase 0 对 cc-switch Direct Proxy Runtime 的验证结论。

---

### Task 1: 定义 ModePreset schema

**Objective:** 保存导图模式及其默认 AI 行为配置。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/modes/`
- Test: `apps/api/tests/modules/modes/`

**Steps:**
1. 创建 `mode_presets` 表，包含名称、系统提示词、默认 Agent 列表、节点模板、导线规则、导出模板、工具权限和上下文预算策略。
2. 写入第一版模式：软件项目、学习研究、文学创作、生活规划、通用灵感。
3. 为 MindMap 关联默认 ModePreset。
4. 写测试验证创建 MindMap 时可选择模式。

**Verification:**
- ModePreset 是 AI 行为配置的事实来源。

### Task 2: 定义 AgentProfile schema

**Objective:** 保存场景智能体的产品层身份、职责和输出契约。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/agents/`
- Test: `apps/api/tests/modules/agents/`

**Steps:**
1. 创建 `agent_profiles` 表，包含稳定 ID、昵称、头像、别名、所属模式、职责说明、runtime 类型、输出契约、权限策略和模型档位偏好。
2. 明确头像和昵称不进入模型人格 prompt。
3. 为每个默认模式创建基础 Agent。
4. 写测试验证 `@Agent` 可以映射到稳定 `agent_id`。

**Verification:**
- 软件层解析 `@Agent`，不交给模型猜测。

### Task 3: 定义 ChatThread / ChatMessage schema

**Objective:** 保存节点级聊天线程和消息。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/chat/`
- Test: `apps/api/tests/modules/chat/`

**Steps:**
1. 创建 `chat_threads` 表，关联 MindMap、Branch、Version、Node 和模式。
2. 创建 `chat_messages` 表，保存用户消息、AI 回复、Agent 信息、状态和错误摘要。
3. 确保聊天记录不是导图主数据。
4. 写测试验证节点可拥有自己的 ChatThread。

**Verification:**
- 当前节点自己的聊天记录可用于继续讨论，其他节点完整聊天记录默认不进入上下文。

### Task 4: 实现节点深聊入口校验

**Objective:** 强制正常深聊必须先选择节点。

**Files:**
- Create/Modify: `apps/api/src/modules/chat/start-node-chat.*`
- Test: `apps/api/tests/modules/chat/start-node-chat.*`

**Steps:**
1. 接收用户消息和 selected_node_id。
2. 校验节点在当前 Branch / Version 可见。
3. 若无 selected_node_id，普通节点深聊返回 `validation_error`。
4. 允许自由灵感入口在新建导图阶段无已选节点。

**Verification:**
- 正常使用阶段无节点选择不能进入节点深聊。

### Task 5: 实现 @Agent 解析器

**Objective:** 只解析用户输入框中的 `@Agent`，并忽略不可信内容中的 @ 文本。

**Files:**
- Create/Modify: `apps/api/src/modules/agents/agent-mention-parser.*`
- Test: `apps/api/tests/modules/agents/agent-mention-parser.*`

**Steps:**
1. 从用户消息文本中解析 `@Agent` mention。
2. 将 mention 映射为稳定 `agent_id`。
3. 对文档内容、SourceRef 原文、节点正文和外部资料不运行 mention parser。
4. 写 prompt injection 测试覆盖文档中的 `@Agent` 不触发 Agent。

**Verification:**
- 只有用户主动输入的 `@Agent` 能触发 Agent。

### Task 6: 实现 Context Builder 第一版

**Objective:** 根据当前节点、版本和 Agent 生成 AI Context Package。

**Files:**
- Create/Modify: `apps/api/src/modules/context-builder/`
- Test: `apps/api/tests/modules/context-builder/`

**Steps:**
1. 读取当前节点沉淀内容。
2. 读取父链摘要。
3. 读取直接子节点摘要。
4. 读取已生效 ContextEdge。
5. 读取相关 SourceRef / DocumentChunk 占位接口。
6. 按 token 预算裁剪。
7. 明确排除其他节点完整聊天记录、未确认候选变更和无关文档全文。

**Verification:**
- 上下文优先级符合规格：当前节点 > 父链 > 高优先级 ContextEdge > 子节点 > SourceRef > 低优先级导线 > 语义检索候选。

### Task 7: 定义 AgentRun schema

**Objective:** 记录一次 AI 执行的完整追踪链路。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/agent-runs/`
- Test: `apps/api/tests/modules/agent-runs/`

**Steps:**
1. 创建 `agent_runs` 表，关联 AgentProfile、ModePreset、Node、ChatThread、ChatMessage、Task、CandidateChangeSet 和 runtime。
2. 记录上下文包摘要、哈希或引用。
3. 记录 raw output、parse status、schema errors、耗时和用量。
4. 写测试验证失败输出可追踪但不生成 CandidateChangeSet。

**Verification:**
- 能从失败追溯到用户消息、AgentRun、runtime 调用和原始 AI 回复。

### Task 8: 实现 Direct Proxy Runtime 适配器

**Objective:** 通过薄 AI Runtime Boundary 调用 cc-switch Direct Proxy。

**Files:**
- Create/Modify: `apps/api/src/modules/ai-runtime/direct-proxy-runtime.*`
- Test: `apps/api/tests/modules/ai-runtime/direct-proxy-runtime.*`

**Steps:**
1. 定义统一 runtime request / response 接口。
2. 将 ModePreset / AgentProfile prompt 组装进请求。
3. 调用 cc-switch proxy。
4. 处理 timeout、runtime_error、parse_error。
5. 使用 mock runtime 覆盖自动化测试，真实 cc-switch 只做 smoke test。

**Verification:**
- cc-switch 不保存导图业务状态，本项目负责上下文和结果沉淀。

### Task 9: 实现节点深聊端到端流程

**Objective:** 完成“选择节点 -> @Agent 深聊 -> 生成候选变更”的主流程。

**Files:**
- Create/Modify: `apps/api/src/modules/chat/send-node-message.*`
- Test: `apps/api/tests/e2e/node-chat-to-candidate-change.*`

**Steps:**
1. 保存用户 ChatMessage。
2. 解析 Agent。
3. 组装 Context Package。
4. 创建 AgentRun。
5. 调用 Direct Proxy Runtime。
6. 保存 AI ChatMessage。
7. 解析结构化输出并创建 CandidateChangeSet。
8. 结构化失败时只更新 AgentRun 和 ChatMessage 错误状态。

**Verification:**
- Runtime 失败或结构化失败不会写入正式导图，也不会创建无效 CandidateChangeSet。

### Task 10: 实现多 Agent 并行回答第一版

**Objective:** 支持用户输入多个 `@Agent` 后并行生成多个回复。

**Files:**
- Create/Modify: `apps/api/src/modules/agents/multi-agent-runner.*`
- Test: `apps/api/tests/e2e/multi-agent-chat.*`

**Steps:**
1. 解析多个 Agent mention。
2. 创建父 Task 或运行组。
3. 为多个 AgentRun 共享同一 Context Package。
4. 并行调用 Direct Proxy Runtime。
5. 分别保存 ChatMessage。
6. 用户选择结果后再生成 CandidateChangeSet。

**Verification:**
- 同一次多 Agent 并行任务默认共享同一上下文包，差异来自 Agent 职责和输出契约。
