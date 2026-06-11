# cc-switch Smoke Test Validation

日期：2026-06-11  
阶段：Phase 0 Task 6  
结论：**受限可用（待目标服务器长跑验证）**

## 1. 目标与部署环境

本验证用于判断 cc-switch 是否适合作为第一版 `Direct Proxy Runtime` 的运行基础设施。根据主规格和 ADR：

- 本项目第一版是长期运行在用户服务器上的 PWA + 云端模块化单体后端。
- `Direct Proxy Runtime` 优先复用 cc-switch 的 provider、proxy、failover、usage 能力。
- cc-switch 只作为 AI 运行基础设施控制平面；本项目不把导图、聊天、候选变更、版本、分支等业务状态存入 cc-switch。
- 第一版不直接读写 `~/.cc-switch/cc-switch.db`；未来仅在 cc-switch 提供稳定官方 API 后再考虑深度集成。
- Direct Proxy / cc-switch 故障不得影响正式导图数据：正式业务事实仍以 PostgreSQL 为准，AI 输出必须通过 `CandidateChangeSet -> ChangeLog -> Version -> Branch`。

目标部署形态：

| 项目 | 目标 |
| --- | --- |
| 运行位置 | 用户长期在线服务器，与后端 API/worker 同机或同内网部署 |
| 桌面依赖 | 第一版 Direct Proxy Runtime 期望可无桌面、可服务化运行 |
| 调用方式 | 后端通过薄 AI Runtime Boundary 调用 cc-switch 本地代理 / 官方接口 |
| 状态边界 | cc-switch 仅管理运行层配置与日志；项目业务状态只在 PostgreSQL / 对象存储 / 可重建索引中 |
| 降级要求 | cc-switch 不可用时，正式导图查看、手动编辑、版本历史不得受影响；AI 任务应失败隔离并返回可追踪错误 |

## 2. 本次验证范围

本次只做安全 smoke test，不安装新软件、不修改 cc-switch 配置、不启动未知服务、不读取或写入 `cc-switch.db`。

覆盖项：

1. 记录当前执行环境。
2. 检查 Node、pnpm、Docker 等项目基础依赖是否存在。
3. 检查 `cc-switch` / `ccswitch` 命令是否在 PATH 中。
4. 检查常见 cc-switch 配置目录是否存在。
5. 检查当前系统中是否已有 cc-switch 相关进程。
6. 基于可观测结果评估长期运行、无桌面运行、provider/proxy/failover/usage 能力对第一版的满足程度。

不覆盖项：

- 不进行真实 provider 调用。
- 不做 24h/72h 长跑。
- 不验证 Linux/headless/systemd 服务化部署。
- 不验证 cc-switch HTTP API 或本地代理端口协议。
- 不读取、迁移或修改 `~/.cc-switch/cc-switch.db`。

## 3. 实际执行命令与结果

工作目录：`E:/MYWORK`

### 3.1 环境与工具发现

命令：

```bash
set -u
printf 'PWD=%s\n' "$PWD"
printf 'HOME=%s\n' "$HOME"
printf 'SHELL=%s\n' "${SHELL:-unknown}"
printf 'MSYSTEM=%s\n' "${MSYSTEM:-unknown}"
printf 'uname='; uname -a
printf 'date='; date -u '+%Y-%m-%dT%H:%M:%SZ'
for c in node pnpm docker cc-switch ccswitch; do
  if command -v "$c" >/dev/null 2>&1; then
    printf '%s_path=%s\n' "$c" "$(command -v "$c")"
    "$c" --version 2>&1 | sed -n '1p'
  else
    printf '%s_path=NOT_FOUND\n' "$c"
  fi
done
for d in "$HOME/.cc-switch" "$HOME/.config/cc-switch" "$HOME/AppData/Roaming/cc-switch" "$HOME/.claude"; do
  if [ -e "$d" ]; then
    printf 'exists: %s\n' "$d"
  else
    printf 'missing: %s\n' "$d"
  fi
done
```

结果：

```text
PWD=/e/MYWORK
HOME=/c/Users/17391
SHELL=/usr/bin/bash
MSYSTEM=MINGW64
uname=MINGW64_NT-10.0-19045 DESKTOP-BIJ820Q 3.6.5-22c95533.x86_64 2025-10-10 12:02 UTC x86_64 Msys
date=2026-06-11T16:10:17Z
node_path=/c/Users/17391/.hermes-web-ui/desktop-runtime/hermes/0.15.2/win-x64/node/node
v24.16.0
pnpm_path=/c/Users/17391/AppData/Roaming/npm/pnpm
9.0.0
docker_path=/c/Users/17391/scoop/shims/docker
Docker version 29.5.2, build 79eb04c
cc-switch_path=NOT_FOUND
ccswitch_path=NOT_FOUND
exists: /c/Users/17391/.cc-switch
missing: /c/Users/17391/.config/cc-switch
missing: /c/Users/17391/AppData/Roaming/cc-switch
exists: /c/Users/17391/.claude
```

解释：

- 当前验证环境是 Windows 10 + Git Bash/MSYS2，不是目标服务器环境。
- Node、pnpm、Docker 可用，项目基础开发环境存在。
- `cc-switch` 和 `ccswitch` 命令不在 PATH 中，不能通过 CLI 做可重复的服务启动/健康检查。
- `~/.cc-switch` 存在，说明本机存在 cc-switch 配置/运行痕迹。

### 3.2 cc-switch 进程与配置元数据发现

命令：

```bash
set -u
printf 'cc-switch process scan (command names only):\n'
ps -W 2>/dev/null | grep -i 'cc-switch\|ccswitch' || true
printf 'cc-switch config metadata:\n'
for p in "$HOME/.cc-switch/settings.json" "$HOME/.cc-switch/cc-switch.db" "$HOME/.cc-switch/logs/cc-switch.log"; do
  if [ -e "$p" ]; then
    stat -c '%n size=%s bytes mtime=%y' "$p"
  fi
done
```

结果：

```text
cc-switch process scan (command names only):
  4461384       0       0     267080  ?              0 19:09:05 C:\Users\17391\AppData\Local\Programs\CC Switch\cc-switch.exe
cc-switch config metadata:
/c/Users/17391/.cc-switch/settings.json size=1071 bytes mtime=2026-06-11 19:02:16.112601100 +0800
/c/Users/17391/.cc-switch/cc-switch.db size=2662400 bytes mtime=2026-06-11 19:09:09.150338000 +0800
/c/Users/17391/.cc-switch/logs/cc-switch.log size=5805 bytes mtime=2026-06-11 19:09:09.154350700 +0800
```

解释：

- 当前机器上存在 `CC Switch` 桌面程序进程，路径为 `C:\Users\17391\AppData\Local\Programs\CC Switch\cc-switch.exe`。
- 存在 `settings.json`、`cc-switch.db`、`logs/cc-switch.log` 等文件。
- 本验证只检查文件存在性和元数据，未读取或写入 `cc-switch.db`，保持规格边界。
- 该进程看起来是桌面应用进程，不能证明目标服务器上的无桌面/服务化运行能力。

## 4. 能力评估

| 能力 | 本次结果 | 第一版判断 |
| --- | --- | --- |
| provider 配置 | 规格/ADR 假设 cc-switch 负责 provider；本机有配置目录，但未读取具体 provider，未做真实调用 | **受限满足**：可作为设计假设，但需用官方接口或代理请求验证实际 provider 可用性 |
| proxy / 本地代理 | 未发现 `cc-switch` CLI；未验证本地代理端口或 HTTP 协议；当前仅发现桌面进程 | **待验证**：第一版接入前必须明确可调用地址、认证方式、错误格式和超时行为 |
| failover | 未做真实模型调用和故障注入 | **待验证**：需要构造 primary provider 故障后自动切换的 smoke/integration test |
| usage / 请求日志 | 存在 cc-switch 日志文件和数据库文件，但本项目不读取 `cc-switch.db`；未验证官方 usage API | **受限满足**：若无官方 usage API，第一版本项目只能记录自身请求级元数据，不能依赖 cc-switch 内部数据库作为业务事实 |
| 长期运行 | 当前发现桌面进程存在，但没有 24h/72h 长跑证据 | **待目标服务器长跑验证** |
| 无桌面稳定运行 | 当前验证环境是 Windows 桌面进程；未验证 Linux/headless/systemd | **未满足，需补验** |
| 与 Direct Proxy Runtime 薄边界兼容 | 设计上兼容；实现上需只调用官方代理/API，不读写内部 DB | **受限可用** |

## 5. 风险评估

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| cc-switch 仅以桌面应用方式可用，无法无桌面长期运行 | Direct Proxy Runtime 不能部署到目标服务器 | Phase 1 前做 Linux/headless/systemd 长跑；若失败，保留 Direct Provider Adapter 或 Managed CLI Runtime 降级路径 |
| 无稳定 CLI/API/健康检查 | 后端无法可靠判断代理是否可用，错误处理不稳定 | 接入前固定健康检查、超时、重试、错误映射和熔断策略 |
| usage 只能从 `cc-switch.db` 获得 | 违反“不直接读写 cc-switch.db”边界 | 第一版不依赖 cc-switch 内部 usage；项目侧只保存 AI 调用审计元数据，不保存 provider 内部状态 |
| failover 行为不可观测 | AI 任务失败原因不清，用户体验不稳定 | 使用受控测试 provider 或 mock 代理做故障注入，记录错误分类为 `external_io_error` / `timeout_error` |
| cc-switch 故障影响正式数据 | 破坏主规格不变量 | AI 调用失败只影响 AgentRun/Task/候选生成；不得直接修改正式 MindMap/Node/Version |

## 6. Direct Proxy Runtime 集成决策

结论：**受限可用（待目标服务器长跑验证）**。

理由：

1. 本机存在 cc-switch 配置目录和桌面进程，说明 cc-switch 在当前用户环境中已安装或曾运行。
2. 但 `cc-switch` / `ccswitch` 命令不在 PATH 中，当前无法用可脚本化方式启动、停止、健康检查或长跑验证。
3. 本次没有验证目标服务器上的无桌面运行，也没有验证 provider/proxy/failover/usage 的真实调用能力。
4. 因此 cc-switch 可以继续作为第一版 Direct Proxy Runtime 的优先基础设施假设，但不能视为已完成生产可用验证。

集成边界保持如下：

- 本项目只通过稳定的代理/API 调用 cc-switch。
- 本项目不读取、不写入、不迁移 `~/.cc-switch/cc-switch.db`。
- 本项目不把 MindMap、Node、Document、CandidateChangeSet、Version、Branch、ChangeLog、ShareLink 等业务状态存入 cc-switch。
- Direct Proxy Runtime 失败必须被隔离为 AI 任务失败，不能影响 PostgreSQL 中的正式导图事实数据。
- AI 输出仍必须进入候选变更或消息记录，由 PermissionGate / CandidateChangeSet 流程决定是否应用。

## 7. 下一步验证

Phase 1 或 Direct Proxy Runtime 实现前应补充以下验证：

1. 在目标服务器或等价 Linux/headless 环境安装/配置 cc-switch，不通过桌面会话运行。
2. 明确官方推荐的服务化方式：systemd、Docker、后台进程或其他守护方式。
3. 运行至少 24h smoke test，记录启动命令、内存/CPU、日志增长、异常恢复。
4. 固定 Direct Proxy Runtime 调用契约：URL、认证、请求 schema、响应 schema、错误 schema、超时语义。
5. 做 provider 调用 smoke test，并记录成功/失败样例。
6. 做 failover 故障注入：主 provider 超时、认证失败、限流时是否切换或返回可分类错误。
7. 明确 usage 获取方式：优先官方 API；若只能通过内部 DB 获得，则第一版不集成 cc-switch usage，只保留项目侧调用审计。
8. 将 cc-switch 不可用场景纳入 API 集成测试：确保正式导图读取和手动编辑仍可用，AI 任务返回稳定错误。
