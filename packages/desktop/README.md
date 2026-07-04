# @claude-code-best/desktop

Claude Code 桌面客户端 — **Phase 1 最小可用桌面壳**（见 `docs/desktop/desktop plan.md` §9）。

当前形态是"会话控制器服务 + Web 壳"：Bun 服务负责以 headless stream-json 模式拉起 / 管理 Claude Code CLI 子进程，Web UI（React + Vite，浅色主题，按 `docs/desktop/windows-desktop-ui.md` 设计稿实现）通过 REST + SSE 消费会话事件。后续 Phase 将把该 Web 壳包进 Tauri 原生窗口。

## 运行

```bash
# 1. 构建 Web UI（一次性；开发时也可用 vite dev server）
cd packages/desktop && bun run build:web

# 2. 启动桌面服务（默认端口 5620，自动用仓库内 CLI）
bun run desktop          # 在仓库根目录

# 3. 打开 http://localhost:5620/
```

开发模式（前端热更新）：

```bash
bun run desktop                        # 终端 1：API 服务 :5620
cd packages/desktop && bun run dev:web # 终端 2：Vite :5621（/api 代理到 5620）
```

### 环境变量

| 变量 | 说明 |
| :-- | :-- |
| `CLAUDE_DESKTOP_PORT` | 服务端口（默认 5620） |
| `CLAUDE_DESKTOP_CLI` | 自定义 CLI 命令（如 `claude`）；默认用仓库内 `src/entrypoints/cli.tsx` |
| `CLAUDE_DESKTOP_CWD` | 新会话默认工作目录 |

模型凭据沿用 CLI 的全部方式（OAuth 登录、`ANTHROPIC_API_KEY`、OpenAI/Gemini/Grok 兼容层环境变量），由服务进程透传给 CLI 子进程。

### 离线开发（无凭据）

`scripts/mock-openai.ts` 提供一个脚本化的 OpenAI 兼容端点（流式文本 + 一条 Bash tool call 用于演示权限流）：

```bash
bun run packages/desktop/scripts/mock-openai.ts   # :5623

CLAUDE_CODE_USE_OPENAI=1 \
OPENAI_BASE_URL=http://127.0.0.1:5623/v1 \
OPENAI_API_KEY=mock OPENAI_MODEL=mock-gpt \
bun run desktop
```

## 架构

```
web/ (React + Vite)  ── REST + SSE ──  src/ (Bun server)
                                         │ spawn per session
                                         ▼
              claude CLI --print --input-format stream-json
                         --output-format stream-json
                         --permission-prompt-tool stdio
```

- **`src/sessionManager.ts`** — 每会话一个 CLI 子进程；解析 NDJSON stdout 进事件环形缓冲；`can_use_tool` control_request 登记为待决权限；stdin 写入用户消息 / control_response / interrupt。
- **`src/server.ts`** — REST API + 每会话 SSE 事件流（重放缓冲 + 实时）+ 静态托管 `web/dist`。
- **`src/history.ts`** — `--resume` 模式下 CLI 在首条新消息前静默，服务端直接读转录 JSONL（复用 `src/utils/sessionStoragePortable.ts`）预填历史。
- **`src/cliCommand.ts`** — CLI 命令解析：`CLAUDE_DESKTOP_CLI` > 仓库内 dev CLI（注入与 `scripts/dev.ts` 相同的 MACRO defines / feature flags）> `claude`。
- **Recents** 列表复用 `src/utils/listSessionsImpl.ts`（与 CLI `/resume` 同一数据源）。

### API

| 方法 | 路径 | 说明 |
| :-- | :-- | :-- |
| GET | `/api/status` | 登录状态 / cwd / CLI 命令 |
| GET | `/api/recents` | 最近会话（转录存储） |
| GET | `/api/live` | 活动会话列表 |
| POST | `/api/sessions` | 创建会话 `{cwd?, permissionMode?, resume?}` |
| GET | `/api/sessions/:id/events?since=` | SSE 事件流 |
| POST | `/api/sessions/:id/messages` | 发送用户消息 `{text}` |
| POST | `/api/sessions/:id/permission` | 权限决定 `{requestId, behavior}` |
| POST | `/api/sessions/:id/interrupt` | 中断当前轮 |
| DELETE | `/api/sessions/:id` | 结束会话进程 |

## Phase 1 范围（已实现）

- 主页（"What's up next?" + 新会话输入 + 上下文 pill）
- 侧边栏：Active / Pinned（占位）/ Recents、登录状态
- 会话视图：用户气泡、流式助手输出（partial deltas）、工具卡片（可折叠、含输出）、权限卡片（Allow/Deny）、结果行、进程退出诊断
- 输入区：多行、Enter 发送、Plan mode 开关（对新会话生效）、模型指示、Stop（interrupt）
- 会话恢复：Recents 点击 → `--resume` + 历史预填

Phase 2/3（统计卡片、设置页、右侧面板系统、Tauri 壳等）见 `docs/desktop/desktop plan.md`。
