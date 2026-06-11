# Phase 0 Foundation Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** 建立项目技术栈、目录结构、本地开发环境、质量门禁和早期技术验证记录。

**Architecture:** 本阶段不实现业务闭环，只建立可持续开发的基础设施。所有后续阶段都依赖统一的前后端启动方式、数据库迁移、测试命令、代码规范和技术验证结论。

**Tech Stack:** 待确认。建议候选：前端 PWA + 后端模块化单体 + PostgreSQL + 异步任务队列 + 对象存储适配层 + cc-switch Direct Proxy。

---

### Task 1: 确认技术栈决策文档

**Objective:** 写下前端、后端、数据库、任务队列、文件存储、向量索引和测试框架的最终选择。

**Files:**
- Create: `docs/superpowers/decisions/0001-tech-stack.md`

**Steps:**
1. 读取主规格 `docs/superpowers/specs/2026-06-01-ai-mind-map-workbench-design.md`。
2. 在决策文档中记录候选方案、选择理由、放弃理由和待验证风险。
3. 明确第一版是否使用 TypeScript 全栈、Python 后端或其他组合。
4. 明确本地开发命令占位：安装、启动、测试、迁移、格式化。

**Verification:**
- `docs/superpowers/decisions/0001-tech-stack.md` 包含“已选方案”和“待验证风险”。

### Task 2: 创建项目目录骨架

**Objective:** 建立前端、后端、数据库、脚本和文档的稳定目录。

**Files:**
- Create: `apps/web/`
- Create: `apps/api/`
- Create: `packages/shared/`
- Create: `infra/`
- Create: `scripts/`
- Create: `docs/superpowers/decisions/`

**Steps:**
1. 按技术栈生成最小应用骨架。
2. 保留模块化单体边界：API 层、领域模块、任务层、运行时边界、文件存储、向量索引适配。
3. 在 `README.md` 写入本地启动和测试入口。

**Verification:**
- 新开发者可以根据 `README.md` 启动空应用。

### Task 3: 配置数据库与迁移流程

**Objective:** 建立 PostgreSQL 本地环境和迁移命令。

**Files:**
- Create/Modify: `infra/` 数据库配置文件
- Create/Modify: `apps/api/` 迁移配置
- Create/Modify: `README.md`

**Steps:**
1. 配置本地 PostgreSQL。
2. 创建空迁移。
3. 编写迁移执行命令。
4. 编写迁移回滚或重建数据库命令。

**Verification:**
- 执行迁移命令后数据库 schema 版本可查询。

### Task 4: 配置测试与质量门禁

**Objective:** 建立单元测试、集成测试、契约测试、Lint 和格式化命令。

**Files:**
- Modify: `README.md`
- Modify: 项目根配置文件
- Create: `apps/api/tests/` 或对应测试目录
- Create: `apps/web/tests/` 或对应测试目录

**Steps:**
1. 添加后端单元测试样例。
2. 添加前端组件或基础渲染测试样例。
3. 添加格式化命令。
4. 添加 Lint 命令。
5. 添加 CI 可复用的检查脚本。

**Verification:**
- 测试命令、Lint 命令和格式化检查命令均可运行。

### Task 5: 建立错误类型与请求追踪基础

**Objective:** 提前统一错误分类和追踪 ID 结构，避免后续模块各自发明错误格式。

**Files:**
- Create: `apps/api/src/shared/errors.*`
- Create: `apps/api/src/shared/request-context.*`
- Test: `apps/api/tests/shared/errors.*`

**Steps:**
1. 定义错误类型：`validation_error`、`conflict_error`、`permission_error`、`runtime_error`、`external_io_error`、`parse_error`、`timeout_error`、`cancelled_error`、`internal_error`。
2. 为错误附加 `retryable`、`user_fixable`、`affects_official_data` 等元信息。
3. 定义 `request_id` 传递方式。
4. 写测试验证错误序列化结构稳定。

**Verification:**
- 错误对象可以稳定序列化并被 API 层返回。

### Task 6: 完成 cc-switch 早期验证

**Objective:** 验证 cc-switch 是否适合作为 Direct Proxy Runtime 的运行基础设施。

**Files:**
- Create: `docs/superpowers/validation/cc-switch-smoke-test.md`

**Steps:**
1. 记录目标部署环境。
2. 验证 cc-switch 能否长期运行。
3. 验证本地代理是否能无桌面稳定工作。
4. 记录 provider、proxy、failover 和用量能力是否满足第一版。

**Verification:**
- 验证文档包含结论：可用、受限可用或暂不采用。

### Task 7: 完成导图交互性能验证

**Objective:** 验证 PWA 在电脑和安卓浏览器上渲染与交互 1000 节点导图的可行性。

**Files:**
- Create: `docs/superpowers/validation/mind-map-rendering-1000-nodes.md`

**Steps:**
1. 选择导图库或渲染方案。
2. 构造 1000 节点测试数据。
3. 验证展开、折叠、搜索、拖拽和节点选择。
4. 记录安卓浏览器表现。

**Verification:**
- 验证文档包含性能数据和是否进入第一版的结论。

### Task 8: 完成文档解析验证

**Objective:** 验证 Markdown、TXT、PDF、Word 解析质量是否足够支撑文档导入。

**Files:**
- Create: `docs/superpowers/validation/document-parsing-quality.md`

**Steps:**
1. 准备 Markdown、TXT、PDF、Word 样例文件。
2. 验证正文、标题层级、页码或段落定位、表格的解析质量。
3. 评估是否能生成可靠 `DocumentChunk`。
4. 记录无法精确引用时的降级策略。

**Verification:**
- 验证文档给出解析库选择建议和第一版限制。
