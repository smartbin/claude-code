# Windows桌面客户端技术选型与架构边界

## 1. 技术选型

- UI 框架：Tauri 是当前首选，适合 Windows 原生壳 + Web 前端的组合。
- 前端：React 作为主 UI 技术栈，便于与当前仓库的 React 生态和组件思路接轨。
- 后端通信：通过进程管理层启动 / 监控 Claude Code CLI 子进程，并通过 stdin/stdout 进行双向交互。
- 会话协议：优先复用现有 NDJSON / 事件流风格，而不是重新发明一套消息格式。
- 本地持久化：优先使用结构化配置文件，必要时再引入 SQLite 存储会话索引、最近打开列表和缓存。
- Windows 打包与安装：需要考虑自动更新、协议注册、可执行文件发现和权限提示。

## 2. 设计稿驱动的技术需求

设计稿（见 `windows-desktop-ui.md` 第 0 节索引）确定的功能对技术栈提出以下具体要求：

| 设计能力 | 技术方案 | 备注 |
| :-- | :-- | :-- |
| 原生菜单栏（File/Edit/View/Developer/Help） | Tauri Menu API 构建原生菜单；`Developer` 菜单项绑定 MCP 日志、配置文件、DevTools 等命令 | `二级目录.png` 中菜单为 Windows 原生样式，不用 Web 模拟 |
| 集成终端面板 | PTY（如 `portable-pty` / ConPTY）+ 前端 xterm.js；每个终端 tab 对应一个 PTY 会话，cwd 跟随项目根 | Windows 默认 shell 为 PowerShell；注意隐藏多余控制台窗口 |
| Diff 面板 | 桌面壳内调用 `git diff`（或复用 CLI 侧 git 集成）产出结构化 diff，前端按文件折叠渲染行级红绿高亮 | 基线为 `main -> working tree`，需支持刷新 |
| Preview 面板 | Tauri webview / iframe 嵌入本地 dev server，配合网络请求与日志检查 | 首版可只做空态 + Set up 引导 |
| Tasks / Plan 面板 | 订阅会话事件流中的任务与计划事件（对应 CLI TaskCreate/TaskUpdate/TaskList 工具与 Plan mode 产出） | 与 bridge 的事件契约对齐 |
| 使用统计卡片 | 复用 `src/utils/stats.ts` 的统计口径（`ClaudeCodeStats`：sessions、messages、tokens、activeDays、streaks、每日活跃、每模型 token）；图表用轻量库（如 Recharts）或手绘 SVG | 热力图 + 堆叠柱状图均为蓝色单色梯度，样式简单，不必引入重型图表库 |
| Git 上下文徽章 / Create PR | 读取当前分支、diff 统计；Create PR 走 `gh` CLI 或 git host API | `主界面.png` 输入区上方徽章行 |
| 第三方推理配置 | 写入与 CLI 共享的配置层：provider 对应 `src/utils/model/providers.ts` 枚举（firstParty/bedrock/vertex/foundry...），gateway 凭据对应 `ANTHROPIC_BASE_URL` / API key / auth scheme / extra headers 等现有约定；支持多档案与 JSON 导出 | 桌面端只做配置 UI，生效逻辑复用 CLI 的 provider 选择优先级 |
| 模型选择器（1M / effort） | 复用 CLI 的模型映射与 1M 上下文切换逻辑；未配置模型列表时通过 `/v1/models` 发现 | `Opus 4.7 1M · High` 指示器 |
| 语音输入 | 复用 Voice Mode（需 Anthropic OAuth）；桌面端仅提供麦克风入口与状态 | 可后置 |
| Skills / Plugins（Customize） | 复用 CLI 的 SkillTool 与插件安装/卸载/启用能力，按仓库上下文（如 `instructkr/claw-code`）隔离配置 | 首版空态即可 |

## 3. 架构边界

- 桌面应用不应直接复制一份完整的 agent runtime，优先把它定位成会话控制器和界面壳。
- 核心职责是：启动、监控、展示、恢复和转移会话。
- 业务能力尽量复用现有 CLI、OAuth、bridge 和 deep link 约定，而不是重新实现一套平行协议。
- 统计与模型配置也遵循同一原则：桌面端读写 CLI 已有的数据与配置层，不建立第二套口径。
- 如果未来需要把一部分运行能力放进桌面应用，也应先定义清晰的消息契约和数据边界。

## 4. 现有仓库可复用的集成点

- `/desktop` 相关 CLI 已经有 handoff 逻辑：
  - `src/components/DesktopHandoff.tsx` 会检查桌面应用是否安装、检查版本、刷新会话存储并打开 deep link。
  - `src/utils/desktopDeepLink.ts` 负责生成 `claude://resume?...` / `claude-dev://resume?...`，并处理 Windows / macOS / Linux 的打开方式。
- 登录能力可以直接对接现有 OAuth 流程：
  - `src/services/oauth/index.ts` 支持自动浏览器回调和手动复制 code 两种模式。
  - `src/cli/handlers/auth.ts` 负责 token 安装、刷新、注销与验证。
- 多会话 / 远程控制 / IPC 设计可以参考 bridge 模型：
  - `src/bridge/sessionRunner.ts` 展示了如何启动子进程、解析 NDJSON stdout、缓存 stderr、转发 permission request。
  - `src/bridge/types.ts` 定义了会话、控制请求和权限事件契约。
- 统计数据：
  - `src/utils/stats.ts` / `src/utils/statsCache.ts` 已实现会话/消息/token/连续天数/每模型用量的聚合与缓存，桌面统计卡片直接消费。
- 模型与 provider：
  - `src/utils/model/providers.ts` 定义 provider 枚举与选择优先级（modelType 参数 > 环境变量 > 默认 firstParty）。
  - OpenAI / Gemini / Grok 兼容层（`src/services/api/*`）为第三方推理配置提供现成的协议适配。

## 5. 数据边界

- 持久化内容应分层：配置、会话索引、最近会话、窗口状态、登录状态、诊断日志。
- 第三方推理档案（gateway base URL、auth scheme、extra headers、模型列表）与 API key 分开存储：档案可导出 / 共享（`View as JSON` / `Export`），密钥只落本地凭据存储，不进入导出物。
- 会话正文与敏感 token 不应混在同一个存储层里，避免刷新或导出时误泄露。
- 需要明确哪些数据属于"可恢复状态"，哪些属于"临时运行时状态"。
- 如果后续引入 SQLite，优先用于索引、搜索、最近记录和审计，而不是替代所有配置文件。

## 6. Windows 专项约束

- 安装发现：优先支持 `LOCALAPPDATA\\AnthropicClaude\\app-*` 版本目录的检测方式。
- 协议注册：需要检查 `claude://` 是否已注册，并处理注册缺失 / 失效的恢复路径。
- 外部打开：浏览器或深链接唤起需要验证 `cmd /c start` 等 Windows 机制在不同环境下的行为。
- 子进程隐藏：桌面壳启动 CLI 时应避免弹出多余控制台窗口；集成终端使用 ConPTY 而非直接继承控制台。
- 终端环境：集成终端默认 PowerShell，需处理执行策略、代码页（UTF-8）与中文路径。
- 升级兼容：如果桌面应用版本过旧，应提供明确的更新引导，而不是静默失败。

## 7. 实施建议

- 第一阶段先做"桌面壳 + 会话桥接 + 登录复用"，不要提前引入太多后台服务。
- 第二阶段再加会话索引、搜索、恢复、主页统计与设置页。
- 第三阶段再考虑面板系统（Terminal / Diff / Preview）、第三方推理配置 UI、Customize（Skills / Plugins）与自动更新。
- 任何新协议都要尽量保持向后兼容，避免影响现有 CLI 流程。
