# ADR 0001: Phase 0 技术栈决策

## Status

已接受（Phase 0 初始决策）。

本决策用于指导第一版绿色地实现。后续若早期技术验证推翻关键假设，应新增 ADR 修订，而不是直接覆盖本文件。

## Context

主规格 `docs/superpowers/specs/2026-06-01-ai-mind-map-workbench-design.md` 给出的核心约束：

- 客户端是 PWA，需支持电脑和 Android 浏览器。
- 后端是长期运行在用户服务器上的云端模块化单体。
- PostgreSQL 是正式业务事实来源；向量索引只做语义发现，不作为事实来源。
- AI 不能直接写正式导图，必须通过 `CandidateChangeSet -> ChangeLog -> Version -> Branch`。
- 需要异步任务层承接文档导入、embedding、导出、Managed CLI Runtime 等耗时/可取消工作。
- 原始文档文件需外部存储；文件存储不参与 PostgreSQL 事务，需通过状态与一致性巡检兜底。
- AI Runtime Boundary 必须保持薄边界：第一版常规 AI 能力优先走 `Direct Proxy Runtime -> cc-switch 本地代理`；`Managed CLI Runtime` 仅用于少量高价值或技术验证场景。
- cc-switch 是运行基础设施控制平面，不保存本项目导图业务状态，第一版不直接读写 `cc-switch.db`。
- 测试需覆盖单元、集成、契约、端到端和早期技术验证，P0 重点是 CandidateChangeSet、Version/Branch、Context Builder、ShareLink 权限、AI Runtime 失败隔离、幂等性与版本冲突。

## 已选方案

第一版采用 **TypeScript 全栈 + PostgreSQL + Redis 队列 + S3 兼容对象存储 + PostgreSQL/pgvector 轻量向量索引**。

| 领域 | 已选方案 | 选择理由 |
| --- | --- | --- |
| 前端 | React + TypeScript + Vite + PWA | 适合电脑和 Android 浏览器；生态成熟；便于快速实现导图交互、节点深聊、候选变更预览、文档上传和导出页面。 |
| 前端 UI/状态 | React Query + Zustand（或等价轻量状态层） | 服务端状态与本地交互状态分离，便于处理导图局部编辑、异步任务状态、候选变更确认流。 |
| 导图渲染 | 第一阶段保留适配层，优先评估 React Flow / 自研 SVG-Canvas 混合渲染 | 规格要求 1000 节点级导图性能与 Android 浏览器可用性，具体渲染库需通过 Phase 0 技术验证后锁定。 |
| 后端 | Node.js + TypeScript + NestJS 模块化单体 | 与前端共享 TypeScript 类型和契约；NestJS 模块边界适合导图核心、候选变更、版本、文档、任务、AI Runtime Boundary 等模块化单体结构。 |
| API 风格 | REST + OpenAPI 起步；内部保留契约测试 | 实现成本低，便于 PWA 调用和 Supertest 集成测试；后续若需要实时任务进度可增加 SSE/WebSocket。 |
| 数据库 | PostgreSQL | 明确符合规格“正式业务事实来源”；支持事务、不变量、版本/分支、ChangeLog、OutboxEvent、软删除和恢复策略。 |
| ORM/迁移 | Prisma | TypeScript 体验好，迁移流程清晰，适合 Phase 0 快速建立 schema 与本地迁移命令。复杂查询可局部使用原生 SQL；数据库不变量必须优先落在 PostgreSQL 约束、事务和显式服务层校验中，Prisma 只作为访问与迁移工具。 |
| 任务队列 | Redis + BullMQ | Node/TypeScript 生态成熟；支持异步任务、重试、延迟、并发控制，适合文档解析、embedding、导出、cc-switch/Managed CLI 任务编排。 |
| Outbox | PostgreSQL outbox 表 + BullMQ worker 轮询/派发 | 保证正式事务只写 PostgreSQL 业务事实和 outbox 事件，事务提交后再执行外部副作用；BullMQ job 必须可由 outbox 重建，不能成为正式业务事实来源。 |
| 文件存储 | S3 兼容对象存储接口；本地开发用 MinIO | 与云端部署解耦；原文件、导出文件可统一走对象存储；外部文件异常通过 Document 状态和 SourceRef 降级处理。 |
| 向量索引 | Phase 1 起步使用 pgvector；通过适配层隔离 | 轻量、易备份/恢复、与 PostgreSQL 运维一致；符合“向量索引只做语义发现、可重建、非事实来源”。若规模或性能不足，再替换为 Qdrant/Meilisearch 等独立服务。 |
| AI Runtime Boundary | 薄接口：Direct Proxy Runtime 先接 cc-switch HTTP/本地代理；Managed CLI Runtime 后置验证 | 符合规格：cc-switch 负责 provider/proxy/failover/usage，本项目负责上下文、权限、候选变更和版本。第一版不读写 `cc-switch.db`。 |
| 测试框架 | Vitest（共享/领域单元）+ Supertest（API 集成）+ Playwright（E2E/PWA）+ Testcontainers 或 docker compose 测试依赖 | 覆盖规格要求的单元、集成、契约、端到端；可对 PostgreSQL、Redis、MinIO、pgvector 和 AI Runtime mock 做稳定验证。 |
| 代码质量 | ESLint + Prettier + TypeScript strict | 保持全栈类型和格式一致，为后续任务提供统一质量门禁。 |
| 包管理/工作区 | pnpm workspace | 适合 `apps/web`、`apps/api`、`packages/shared` 的 monorepo 结构，安装快，锁文件稳定。 |

明确结论：**第一版不采用 Python 后端作为主后端**。Python 可作为后续文档解析专项 worker 的候选，但 Phase 0/第一版主路径采用 TypeScript 全栈，避免前后端类型、运行时和部署链路过早分裂。

## 候选方案与取舍

### 前端

- React + Vite PWA（采用）
  - 选择理由：生态成熟、PWA 支持直接、导图库选择多、移动浏览器适配资料丰富。
  - 放弃风险：复杂图形性能不一定最优，因此导图渲染库仍需单独验证。
- Vue / Nuxt
  - 放弃理由：同样可行，但与 TypeScript 全栈共享类型、React 导图库生态和团队默认选择相比没有明显收益。
- Flutter / 原生 Android
  - 放弃理由：规格要求 PWA 覆盖电脑和 Android 浏览器；原生方案会增加发布和跨端复杂度。

### 后端

- Node.js + NestJS（采用）
  - 选择理由：模块化单体天然匹配；TypeScript 可共享 DTO/schema；BullMQ、Prisma、Supertest 生态完整。
- Python + FastAPI
  - 放弃理由：AI/文档解析生态强，但主系统需要大量事务、版本、权限、契约和 PWA API 协同；采用 Python 会带来类型共享和 monorepo 复杂度。可保留为后续独立解析 worker。
- Go / Java / .NET
  - 放弃理由：长期稳定性强，但 Phase 0 交付速度和前后端共享契约收益不如 TypeScript 全栈。

### 数据库与迁移

- PostgreSQL + Prisma（采用）
  - 选择理由：符合事实来源要求；支持事务、约束和 outbox；Prisma 便于 TypeScript 迁移和开发。
- MySQL
  - 放弃理由：可用但规格已明确 PostgreSQL；pgvector 与复杂一致性建模更贴合 PostgreSQL。
- SQLite
  - 放弃理由：适合本地原型，不适合长期云端模块化单体、异步任务和并发版本控制。

### 任务队列

- Redis + BullMQ（采用）
  - 选择理由：适合 Node.js 后端；能覆盖文档解析、embedding、导出、AI Runtime 调用、重试和取消。
- PostgreSQL-only queue
  - 放弃理由：减少依赖但并发、重试、延迟和可观测性能力弱；可作为极简降级方案。
- RabbitMQ / Kafka
  - 放弃理由：对个人长期知识系统过重，第一版不需要复杂消息拓扑。

### 文件存储

- S3 兼容对象存储 + MinIO 本地开发（采用）
  - 选择理由：统一原文件、导出文件、未来附件；云端和本地开发一致；可替换为外部网盘适配层。
- 直接写本地磁盘
  - 放弃理由：部署和备份迁移边界不清，难以适配外部网盘/对象存储。
- 直接绑定某一家网盘 API
  - 放弃理由：供应商耦合过早；第一版先通过对象存储接口抽象。

### 向量索引

- pgvector（采用为第一版起点）
  - 选择理由：轻量、可重建、运维简单；与 PostgreSQL 备份/恢复流程一致；满足“辅助语义发现”。
- Qdrant / Weaviate / Milvus
  - 放弃理由：能力更强但增加服务复杂度；当 pgvector 性能或召回不足时再替换。
- 仅内存索引
  - 放弃理由：不适合长期运行和任务重试，恢复后需完整重建且一致性差。

### AI Runtime

- cc-switch Direct Proxy first（采用）
  - 选择理由：符合规格第一版边界；复用 provider、proxy、failover、用量统计；本项目保持薄 AI Runtime Boundary。
- Managed CLI Runtime default
  - 放弃理由：权限、工作目录、超时、取消、日志追踪和输出结构化成本更高；第一版仅做少量高价值或验证场景。
- 直接集成多个模型 provider SDK
  - 放弃理由：会复制 cc-switch 的运行层职责，增加 provider/failover/usage 复杂度。

### 测试

- Vitest + Supertest + Playwright（采用）
  - 选择理由：TypeScript 全栈统一；覆盖单元、集成、契约和 E2E；便于 mock AI Runtime 和验证 CandidateChangeSet。
- Jest
  - 放弃理由：成熟但在 Vite/现代 TS 项目中速度和配置体验不如 Vitest。
- Cypress
  - 放弃理由：可行，但 Playwright 在多浏览器、移动视口和 PWA 场景更合适。

## 本地开发命令占位

后续任务创建项目骨架后，根目录应提供以下命令占位。具体脚本名可在 `package.json` 中实现，但语义应保持稳定。

```bash
# 安装依赖
pnpm install

# 启动本地基础设施：PostgreSQL、Redis、MinIO，可选 pgvector
pnpm dev:infra

# 启动前端 PWA
pnpm dev:web

# 启动后端 API
pnpm dev:api

# 同时启动前端、后端和 worker
pnpm dev

# 启动异步任务 worker
pnpm dev:worker

# 运行数据库迁移
pnpm db:migrate

# 重置本地数据库（仅开发环境）
pnpm db:reset

# 生成 ORM client / 类型
pnpm db:generate

# 单元测试
pnpm test

# API/数据库/队列集成测试
pnpm test:integration

# 端到端测试
pnpm test:e2e

# 契约测试：AI Runtime 输出、CandidateChangeSet、导出模板
pnpm test:contract

# Lint
pnpm lint

# 格式化
pnpm format

# 格式化检查（CI 使用）
pnpm format:check

# 全量质量门禁（CI 可复用）
pnpm check
```

## 待验证风险

1. **导图渲染性能**：React Flow 或其他方案能否在电脑和 Android 浏览器流畅处理 1000 节点的展开、折叠、搜索、拖拽和选择，需要 Phase 0 性能验证。
2. **Android PWA 交互体验**：触摸拖拽、缩放、长按、虚拟键盘与节点深聊面板是否可用，需要真机/浏览器验证。
3. **cc-switch 长期运行**：目标云服务器上 cc-switch 本地代理能否无桌面长期稳定运行，provider/proxy/failover/usage 能力是否满足 Direct Proxy Runtime，需要烟测。
4. **Managed CLI Runtime 安全边界**：受控工作目录、超时、取消、日志追踪、权限拦截和输出回流到 CandidateChangeSet 的机制仍需验证，不作为默认路径。
5. **PDF/Word 解析质量**：能否稳定生成 `DocumentChunk`、标题层级、页码/段落定位和 SourceRef，需要专项验证；必要时引入 Python worker 或外部解析服务。
6. **pgvector 召回与性能**：作为轻量辅助索引是否能满足第一版语义发现；需验证索引更新、重建和与 PostgreSQL 事实数据的一致性巡检。
7. **Prisma 对复杂版本查询的适配**：Version/Branch/Snapshot/ChangeLog 的读取和重建可能需要原生 SQL 或查询优化。
8. **BullMQ 任务取消与幂等**：AI 调用、文档解析、导出任务的取消、重试和幂等键实现需在集成测试中固定。
9. **对象存储一致性**：PostgreSQL 事务与外部文件状态不一致时，Document 状态机和后台巡检是否足够可靠。
10. **契约稳定性**：AI Runtime 输出 schema、CandidateChangeSet schema 和导出模板需尽早通过契约测试防止实现漂移。

## Decision consequences

- 后续目录结构应按 monorepo 组织：`apps/web`、`apps/api`、`packages/shared`、`infra`、`scripts`。
- 共享类型、DTO、CandidateChangeSet schema、错误类型和导出契约应优先放入 `packages/shared` 或由 API schema 生成。
- 后端必须保持模块化单体边界，不因 NestJS 模块便利而绕过 `PermissionGate`、`CandidateChangeSet`、`ChangeLog`、`OutboxEvent` 等核心不变量。
- AI Runtime Boundary 必须薄；cc-switch 集成只能处理运行层调用，不保存或修改导图业务状态。
- 向量索引、对象存储和 cc-switch 均为可降级外部依赖；正式导图查看和手动编辑不能依赖它们在线。
- 若后续验证发现 Python 对文档解析明显必要，应以独立 worker/服务接入，不改变主 API 的 TypeScript 模块化单体决策，除非新增 ADR 明确推翻本决策。
