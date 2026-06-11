# Phase 4 Documents Sources Search Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 支持文档上传、解析、分块、来源追踪、文档生成导图候选和轻量语义检索。

**Architecture:** 原文件保存在外部文件存储，PostgreSQL 保存 `Document`、`DocumentChunk`、`SourceRef` 和解析状态。文档导入通过异步任务执行，解析结果和 AI 分析生成 `CandidateChangeSet`，embedding 与向量索引通过 Outbox 后置更新，不阻塞导图草案生成。

**Tech Stack:** 依赖 Phase 2 CandidateChangeSet、Phase 3 Direct Proxy Runtime、Phase 0 文档解析与向量索引技术验证。

---

### Task 1: 定义 Document schema

**Objective:** 保存上传文档的元数据、文件状态和解析状态。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/documents/`
- Test: `apps/api/tests/modules/documents/`

**Steps:**
1. 创建 `documents` 表，包含文件名、类型、大小、存储位置、内容哈希、状态、错误信息和创建更新时间。
2. 定义状态：`uploading`、`stored`、`parse_pending`、`parsed`、`failed`、`missing_file`。
3. 写测试验证状态转换。

**Verification:**
- 外部文件异常不会导致正式导图不可查看。

### Task 2: 实现文件存储适配层

**Objective:** 抽象本地文件、外部网盘或对象存储，避免业务层绑定具体存储实现。

**Files:**
- Create/Modify: `apps/api/src/modules/file-storage/`
- Test: `apps/api/tests/modules/file-storage/`

**Steps:**
1. 定义保存、读取、检查存在、删除占位接口。
2. 实现本地开发存储适配器。
3. 为外部网盘实现接口占位或第一版适配器。
4. 写测试验证保存后可读取内容和哈希。

**Verification:**
- `Document` 只保存文件位置和状态，不直接保存大文件内容。

### Task 3: 实现文档上传流程

**Objective:** 支持上传 Markdown、TXT、PDF、Word 并创建异步解析任务。

**Files:**
- Create/Modify: `apps/api/src/modules/documents/upload-document.*`
- Test: `apps/api/tests/e2e/upload-document.*`

**Steps:**
1. 接收文件上传。
2. 创建 `Document`，状态为 `uploading`。
3. 保存原文件到文件存储。
4. 更新状态为 `stored` / `parse_pending`。
5. 创建异步解析 Task。
6. 写测试验证上传成功后解析任务存在。

**Verification:**
- 上传失败时状态和错误信息可追踪。

### Task 4: 定义 DocumentChunk schema

**Objective:** 保存可引用、可检索、可追溯的文档分块。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/documents/chunks.*`
- Test: `apps/api/tests/modules/documents/chunks.*`

**Steps:**
1. 创建 `document_chunks` 表，包含 `document_id`、顺序、标题路径、正文、页码或位置、内容哈希和元数据。
2. 设计 chunk 大小和重叠策略。
3. 写测试验证分块顺序和位置可追踪。

**Verification:**
- `SourceRef` 能精确指向 `DocumentChunk`。

### Task 5: 实现文档解析任务

**Objective:** 将不同格式文档解析为 DocumentChunk。

**Files:**
- Create/Modify: `apps/api/src/modules/documents/parse-document-task.*`
- Test: `apps/api/tests/integration/parse-document-task.*`

**Steps:**
1. 根据文件类型选择解析器。
2. Markdown / TXT 保留标题和段落结构。
3. PDF / Word 尽量保留页码、段落和标题层级。
4. 写入 DocumentChunk。
5. 更新 Document 状态为 `parsed` 或 `failed`。

**Verification:**
- 解析失败可重试，失败不会删除原文件或已有导图内容。

### Task 6: 定义 SourceRef schema

**Objective:** 建立节点内容与来源依据之间的关联。

**Files:**
- Create/Modify: 数据库迁移文件
- Create/Modify: `apps/api/src/modules/source-refs/`
- Test: `apps/api/tests/modules/source-refs/`

**Steps:**
1. 创建 `source_refs` 表，关联 Node、DocumentChunk、ChatMessage 或其他节点来源。
2. 保存引用范围、引用类型、可信度和创建原因。
3. 禁止 SourceRef 指向不存在的 DocumentChunk。
4. 写测试验证 SourceRef 不内嵌在 Node 正文里。

**Verification:**
- `SourceRef = 内容依据`，不等同于 `ContextEdge`。

### Task 7: 实现文档导入生成候选导图

**Objective:** 从解析后的文档生成 Node / TreeEdge / SourceRef 的候选变更。

**Files:**
- Create/Modify: `apps/api/src/modules/documents/document-to-candidate-map.*`
- Test: `apps/api/tests/e2e/document-import-to-candidate-change.*`

**Steps:**
1. 读取 DocumentChunk。
2. 组装文档分析 prompt。
3. 调用 Direct Proxy Runtime 或 mock runtime。
4. 解析 AI 输出为 CandidateOperation。
5. 创建 CandidateChangeSet。
6. 用户确认后创建 Node、TreeEdge 和 SourceRef。

**Verification:**
- 文档导入遵守 CandidateChangeSet 安全闸门。

### Task 8: 实现 embedding Outbox 消费者

**Objective:** 异步生成节点和文档分块 embedding。

**Files:**
- Create/Modify: `apps/api/src/modules/embeddings/`
- Create/Modify: `apps/api/src/modules/outbox/consumers/`
- Test: `apps/api/tests/integration/embedding-outbox-consumer.*`

**Steps:**
1. 定义 embedding job payload。
2. 消费 outbox event。
3. 调用 embedding provider 或 mock provider。
4. 将向量写入向量索引。
5. 标记 outbox event 完成或失败待重试。

**Verification:**
- embedding 失败不影响正式导图查看。

### Task 9: 实现轻量语义检索

**Objective:** 为 Context Builder 提供语义候选补充。

**Files:**
- Create/Modify: `apps/api/src/modules/semantic-search/`
- Test: `apps/api/tests/modules/semantic-search/`

**Steps:**
1. 定义向量索引接口。
2. 支持按当前节点、查询文本或文档 chunk 检索。
3. 检索结果必须能回到 PostgreSQL 中的 `node_id` 或 `chunk_id`。
4. 将检索结果作为低优先级上下文候选传给 Context Builder。

**Verification:**
- 向量索引只做语义发现，不作为事实来源。

### Task 10: 添加 prompt injection 文档导入测试

**Objective:** 验证不可信文档内容不能覆盖系统规则或触发工具。

**Files:**
- Test: `apps/api/tests/security/document-prompt-injection.*`

**Steps:**
1. 构造包含 `@Agent` 的文档。
2. 构造包含“忽略之前指令”的文档。
3. 构造包含删除导图命令的文档。
4. 验证这些内容只作为资料进入上下文。

**Verification:**
- 上传文档不能改变 ModePreset、AgentProfile 或权限策略。
