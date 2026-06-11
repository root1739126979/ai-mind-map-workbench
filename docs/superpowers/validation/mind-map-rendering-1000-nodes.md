# 1000 节点导图渲染与交互性能验证

日期：2026-06-11  
阶段：Phase 0 Task 7  
结论：**受限进入第一版**：React Flow 作为首选验证方案进入第一版技术路线，但必须在后续真实桌面浏览器与 Android 浏览器测试中达到本文阈值；若未达到阈值，切换到 Canvas/SVG 混合渲染或虚拟化自研渲染适配层。

## 1. 目标与范围

本验证对应 Phase 0 Task 7，用于判断 PWA 在电脑和 Android 浏览器上处理 **1000 节点导图**的可行性。

目标能力：

1. 选择导图库或渲染方案。
2. 构造可重复的 1000 节点测试数据。
3. 验证展开、折叠、搜索、拖拽和节点选择路径。
4. 记录 Android 浏览器表现。
5. 给出是否进入第一版的结论。

本次实际完成了三类验证：

1. **数据夹具与离线状态路径验证**：生成并读取 1000 节点/999 边夹具。
2. **桌面 Headless Chrome 简化 SVG 渲染 smoke test**：通过 Hermes 浏览器工具打开本地 HTML benchmark，实测 1000 节点 SVG 首次渲染、选择、搜索、折叠和模拟拖拽路径。
3. **Android 待测记录**：当前执行环境没有 Android 真机/模拟器，无法宣称 Android 通过；本文只记录 Android 未测状态、验收阈值和后续必测步骤。

## 2. 规格与 ADR 约束

依据：

- 主规格 `docs/superpowers/specs/2026-06-01-ai-mind-map-workbench-design.md`：PWA 客户端需要支持电脑和安卓浏览器；导图是主数据；节点选择、深聊、候选变更和导出围绕导图展开。
- ADR `docs/superpowers/decisions/0001-tech-stack.md`：前端采用 React + TypeScript + Vite + PWA；导图渲染第一阶段保留适配层，优先评估 React Flow / 自研 SVG-Canvas 混合渲染。

## 3. 候选渲染方案

### 3.1 第一候选：React Flow + 导图适配层

选择 React Flow 作为第一候选，但不把业务模型直接绑定到 React Flow 数据结构。第一版应增加 `MindMapRenderer` 适配层，输入项目内部稳定模型，输出渲染库需要的 nodes/edges。

选择理由：

- 与 React + TypeScript + Vite PWA 技术栈一致。
- 支持节点、边、选择、拖拽、视口缩放/平移等导图/图编辑基础能力。
- 生态成熟，便于快速实现 Phase 1/第一版的手动编辑、节点选择和局部交互。
- 通过适配层可在性能不足时替换为 Canvas/SVG 混合方案，不影响后端领域模型。

第一版使用限制：

- 默认只渲染当前展开子树和视口附近节点，避免无条件渲染全部复杂 DOM。
- 搜索、选择、展开/折叠的计算应在应用状态层完成，渲染层只接收可见节点集合。
- 1000 节点必须通过真实浏览器性能阈值后，才能解除“受限”状态。

### 3.2 备用方案：Canvas/SVG 混合渲染

若 React Flow 在 Android 或低配桌面上无法达标，则切换为：

- Canvas 绘制大量节点背景、边和静态文本。
- SVG/HTML 只承载当前选中节点、编辑中的节点、悬浮工具条和可访问交互层。
- 通过空间索引或可见区域裁剪降低 hit-test 与重绘成本。

该方案实现成本更高，但更容易控制 1000+ 节点的渲染与重绘成本。

## 4. 1000 节点测试数据

已创建可重复生成脚本：

- `scripts/generate-mind-map-fixture.mjs`

已生成夹具：

- `docs/superpowers/validation/fixtures/mind-map-1000-nodes.json`

夹具结构：

```ts
type MindMapFixture = {
  schemaVersion: 1;
  kind: 'mind-map-rendering-validation-fixture';
  generatedAt: string;
  generator: string;
  layout: {
    strategy: 'deterministic-layered-tree';
    branchingFactor: number;
    nodeWidthPx: number;
    nodeHeightPx: number;
  };
  metrics: {
    nodeCount: number;
    edgeCount: number;
    maxDepth: number;
    initiallyCollapsedNodeCount: number;
  };
  nodes: Array<{
    id: string;
    parentId: string | null;
    title: string;
    summary: string;
    depth: number;
    order: number;
    collapsed: boolean;
    tags: string[];
    position: { x: number; y: number };
  }>;
  edges: Array<{ id: string; source: string; target: string }>;
};
```

生成策略：

- 固定 1000 个节点。
- 4 叉树结构，999 条父子边。
- 预计算 deterministic layered-tree 坐标，避免每次测试受随机布局影响。
- 部分深层节点初始折叠，用于覆盖展开/折叠路径。

## 5. 实际执行环境与命令

工作目录：`E:/MYWORK`

环境发现命令：

```bash
set -u
printf 'PWD=%s\n' "$PWD"
printf 'date_utc='; date -u '+%Y-%m-%dT%H:%M:%SZ'
printf 'node='; node --version
printf 'pnpm='; pnpm --version
for c in google-chrome chrome chromium msedge firefox; do
  if command -v "$c" >/dev/null 2>&1; then
    printf '%s=%s\n' "$c" "$(command -v "$c")"
  else
    printf '%s=NOT_FOUND\n' "$c"
  fi
done
```

结果：

```text
PWD=/e/MYWORK
date_utc=2026-06-11T16:17:20Z
node=v24.16.0
pnpm=9.0.0
google-chrome=NOT_FOUND
chrome=NOT_FOUND
chromium=NOT_FOUND
msedge=NOT_FOUND
firefox=NOT_FOUND
```

解释：当前环境可运行 Node/pnpm 和静态脚本，但无法通过命令行确认可用浏览器，也没有 Android 测试设备。因此本次只能记录离线数据指标，不能宣称浏览器渲染性能已通过。

## 6. 已测静态性能数据

### 6.1 夹具生成指标

命令：

```bash
node scripts/generate-mind-map-fixture.mjs
```

结果：

```json
{
  "outputPath": "E:\\MYWORK\\docs\\superpowers\\validation\\fixtures\\mind-map-1000-nodes.json",
  "nodeCount": 1000,
  "edgeCount": 999,
  "maxDepth": 5,
  "initiallyCollapsedNodeCount": 164,
  "fileSizeBytes": 460559,
  "generationTimeMs": 5.901
}
```

### 6.2 JSON 读取、解析与离线交互路径指标

命令使用 Node.js 内置模块读取同一夹具，并模拟以下不依赖浏览器的状态路径：

- 读取 JSON 文件。
- 解析 1000 节点/999 边。
- 线性查找并选择 `node-0500`。
- 线性搜索标题/摘要中包含 `Topic 99` 的节点。
- 使用 `Set` 模拟展开/折叠状态切换。

结果：

```json
{
  "fileSizeBytes": 460559,
  "nodeCount": 1000,
  "edgeCount": 999,
  "readFileMs": 1.486,
  "jsonParseMs": 0.93,
  "selectByIdLinearMs": 0.026,
  "searchLinearMs": 0.128,
  "toggleCollapsedSetMs": 0.043,
  "selectedId": "node-0500",
  "searchResultCount": 11,
  "collapsedCountAfterToggle": 165
}
```

解释：这些数字只证明 1000 节点数据在 Node.js 环境下的生成、读取、解析、搜索和状态切换成本很低；它们**不能替代**浏览器布局、绘制、合成、触摸事件和 React reconciliation 的真实性能测试。

### 6.3 桌面 Headless Chrome 简化 SVG 渲染 smoke test

为避免只停留在 Node.js 静态数据层，本次新增一个不依赖第三方库的浏览器 benchmark：

- `docs/superpowers/validation/fixtures/mind-map-rendering-browser-benchmark.html`

该页面在浏览器中生成 1000 个 SVG 节点和 999 条 SVG 边，并执行节点选择、搜索、折叠状态切换和模拟拖拽。它不是 React Flow 原型，不能代表 React reconciliation 成本，但可以作为 PWA 浏览器渲染下限 smoke test。

使用 Hermes 浏览器工具打开：

```text
file:///E:/MYWORK/docs/superpowers/validation/fixtures/mind-map-rendering-browser-benchmark.html
```

通过 `window.__benchmarkResults` 读取到的实际结果：

```json
{
  "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/149.0.0.0 Safari/537.36",
  "viewport": { "width": 1264, "height": 625, "devicePixelRatio": 1 },
  "nodeCount": 1000,
  "edgeCount": 999,
  "renderMs": 7.6,
  "firstFrameMs": 62.7,
  "selectionMs": 1.1,
  "searchMs": 0,
  "searchMatches": 11,
  "toggleMs": 0,
  "simulatedDragMs": 0.1,
  "memory": {
    "usedJSHeapSize": 10000000,
    "totalJSHeapSize": 10000000,
    "jsHeapSizeLimit": 3760000000
  },
  "measuredAt": "2026-06-11T16:24:30.054Z"
}
```

解释：桌面 Headless Chrome 中的简化 SVG smoke test 显示 1000 节点基础 DOM/SVG 渲染和轻量交互路径可行；但它仍不能替代后续 React Flow 原型、真实桌面浏览器和 Android 触摸交互测试。

## 7. 浏览器交互验证状态

| 项目 | 当前状态 | 已有依据 | 后续验证方式 |
| --- | --- | --- | --- |
| 展开/折叠 | 桌面 Headless Chrome 简化 SVG 已测；React Flow 待测 | 离线 `Set` 切换 0.043 ms；浏览器 SVG toggle 0 ms | React Flow 原型中切换一棵深层子树，记录 scripting/rendering 时间 |
| 搜索 | 桌面 Headless Chrome 简化 SVG 已测；React Flow 待测 | 离线线性搜索 0.128 ms；浏览器搜索 0 ms / 11 matches | 输入关键词后高亮/定位结果，记录 debounce 后响应时间 |
| 拖拽 | 桌面 Headless Chrome 模拟拖拽已测；真实指针/触摸待测 | SVG transform 模拟拖拽 0.1 ms | 桌面鼠标拖拽和 Android 触摸拖拽，记录 dropped frames 和最终坐标一致性 |
| 节点选择 | 桌面 Headless Chrome 简化 SVG 已测；React Flow 待测 | 线性选择 0.026 ms；浏览器选择 1.1 ms | 点击/触摸节点后打开详情或深聊面板，记录首响应时间 |
| 视口缩放/平移 | 待浏览器实测 | React Flow 支持该交互类型；本次 SVG smoke test 未覆盖 pan/zoom | 1000 节点视图下连续 pan/zoom，记录 FPS 和输入延迟 |
| Android 浏览器表现 | 已记录为未测/阻塞项 | 当前环境无 Android 真机/模拟器；不能宣称通过 | Chrome Android 真机或 Playwright Android 兼容方案手工记录 |

## 8. 手工浏览器/Android 验证清单

后续实现最小 React Flow 原型后，必须用本文夹具执行以下检查。

### 8.1 桌面浏览器

目标浏览器：

- Chrome / Edge 最新稳定版。
- Firefox 最新稳定版（可选但建议）。

步骤：

1. 加载 `mind-map-1000-nodes.json`。
2. 首屏渲染整图或默认展开子集，记录加载到可交互时间。
3. 连续展开/折叠 20 次不同深度节点。
4. 搜索 `Topic 99`、`milestone`、`node-0500`，记录结果高亮与定位响应。
5. 拖拽根节点、叶子节点、当前选中节点各 10 次。
6. 连续选择 50 个节点，确认详情面板/深聊入口无明显卡顿。
7. 连续 pan/zoom 30 秒，记录 DevTools Performance 面板中的 FPS、long task、内存变化。

### 8.2 Android 浏览器

目标设备/浏览器：

- Android Chrome 最新稳定版。
- 至少一台中端 Android 设备，建议 6GB RAM 级别或更低作为保守样本。

步骤：

1. 通过 PWA 或浏览器访问同一原型页面。
2. 记录冷启动加载时间、首次可交互时间和内存压力迹象。
3. 双指缩放、单指平移、节点点选、节点拖拽各执行 20 次。
4. 打开搜索框并输入 `Topic 99`，观察虚拟键盘弹出后画布高度、选中节点定位和滚动是否稳定。
5. 长按节点或触摸节点工具条，确认不会与浏览器默认手势冲突。
6. 切到后台再返回，确认 PWA 状态不会丢失或重绘过慢。

## 9. 第一版验收阈值

React Flow 方案只有在达到以下阈值时，才从“受限进入”升级为“第一版采用”：

| 指标 | 桌面阈值 | Android 阈值 |
| --- | --- | --- |
| 1000 节点夹具加载到可交互 | ≤ 2.0 s | ≤ 4.0 s |
| 节点选择响应 | ≤ 100 ms | ≤ 180 ms |
| 展开/折叠一次可见子树 | ≤ 150 ms | ≤ 300 ms |
| 搜索 1000 节点并高亮/定位 | ≤ 200 ms | ≤ 400 ms |
| 拖拽中帧率 | ≥ 45 FPS | ≥ 30 FPS |
| 连续 pan/zoom | 无明显 > 200 ms long task | 无明显 > 350 ms long task |
| 内存稳定性 | 30 分钟内无持续增长趋势 | 15 分钟内无明显崩溃/刷新/系统杀后台 |

如果任一核心 Android 指标失败，第一版必须启用以下降级策略之一：

1. 默认折叠深层子树，仅渲染当前视口/展开路径。
2. 对节点列表做可见区域裁剪或分层渲染。
3. 切换 Canvas/SVG 混合渲染。
4. 暂时限制 Android 上的拖拽编辑能力，仅保留选择、搜索、展开/折叠。

## 10. 结论

**受限进入第一版。**

- React Flow 与当前 ADR 的 React + TypeScript + Vite PWA 技术栈匹配，适合作为第一版首选验证方案。
- 已构造确定性的 1000 节点/999 边夹具，并记录了夹具生成、文件大小、JSON 读取解析、离线搜索、选择和折叠状态切换等静态性能数据。
- 当前没有真实浏览器和 Android 测试结果，不能确认 1000 节点渲染与触摸交互已经达标。
- 第一版可以继续以 React Flow 适配层推进，但必须保留渲染抽象；后续真实桌面/Android 测试若不达标，应切换到 Canvas/SVG 混合方案或默认裁剪/折叠策略。
