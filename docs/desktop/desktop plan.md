# Windows桌面客户端开发规划

## 0. 现状与边界

- 当前仓库仍然是 **CLI-first**，没有现成的 Tauri / Electron / 独立 WebUI 桌面运行时。
- 现有和"桌面"相关的实现主要在 CLI 侧：`src/commands/desktop/desktop.tsx`、`src/components/DesktopHandoff.tsx`、`src/utils/desktopDeepLink.ts`。
- 现阶段桌面客户端应视为 **新应用**，但可以复用当前仓库里的登录、会话、桥接、日志与 deep link 约定。
- 桌面客户端的最小闭环应先覆盖：启动 / 登录 / 打开会话 / 展示输出 / 恢复会话 / 退出。
- 视觉与功能基准是 `docs/desktop/design images/` 下的 11 张设计稿，覆盖主界面、主页仪表盘、面板系统（Preview / Diff / Terminal / Tasks / Plan）、原生菜单、使用统计、设置页、Customize 与第三方推理配置。

## 1-3. 专题文档索引

这份文件保留总览、实现边界、集成点、落地计划和验收标准；原先的 1 / 2 / 3 已拆成三个独立文档，便于后续单独维护：

- `docs/desktop/windows-desktop-goals.md` — 目标功能与产品范围（含设计稿功能清单）
- `docs/desktop/windows-desktop-ui.md` — UI 设计要点与信息架构（含设计稿索引与逐视图规格）
- `docs/desktop/windows-desktop-tech-stack.md` — 技术选型与架构边界（含设计稿驱动的技术需求）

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
- 主页统计卡片的数据口径可直接复用：
  - `src/utils/stats.ts` / `src/utils/statsCache.ts` 已聚合会话数、消息数、token 总量、活跃天数、连续天数、每日活跃与每模型 token 用量。
- 第三方推理配置对应现有 provider 与兼容层：
  - `src/utils/model/providers.ts`（provider 枚举与优先级）、`src/services/api/openai|gemini|grok/`（协议适配）。
- 如果桌面客户端需要"继续在 CLI 里执行"，可以优先把桌面壳当作会话控制器，而不是重新实现整个 agent runtime。

## 5. 实现模块划分

- 启动管理器模块：负责发现 Claude Code、启动 / 停止 / 重启 CLI 会话、检查版本与协议注册。
- 会话桥接模块：把子进程 stdout / stderr 转换为 UI 可消费的事件流，并维护会话状态机。
- 输入与命令层：负责消息输入、快捷键、历史、发送控制命令、撤销与重试；含 Plan mode 开关、`@` 提及与模型指示器。
- 状态管理模块：维护当前会话列表（Pinned / Recents）、活动会话、登录状态、模型状态和用户设置。
- 登录与授权模块：复用 OAuth PKCE、回调监听、本地 token 存储和重新登录流程。
- 面板系统模块：Preview / Diff / Terminal / Tasks / Plan 五类右侧面板的挂载、切换、快捷键与会话绑定。
- Git 集成模块：分支状态、diff 统计徽章、`main -> working tree` 行级 diff、Create PR。
- 统计模块：消费 CLI 统计缓存，渲染 Overview 指标网格 / 热力图与 Models 用量图表。
- 设置与配置模块：Settings（Profile / Preferences / Notifications）、Customize（Skills / Plugins / Connectors）、第三方推理配置（多档案 + JSON 导出）。
- 日志与诊断模块：记录启动失败、协议失败、权限拒绝、退出码、崩溃和恢复信息；对应 Developer 菜单的日志与 DevTools 入口。

### 功能模块映射

| 功能模块 | 桌面客户端设计实现 | 备注 |
| :-- | :-- | :-- |
| CLI 进程管理 | 启动 Claude Code 子进程，管控生命周期、窗口隐藏、退出清理 | 需要处理 stdin / stdout / stderr 串流 |
| 用户命令输入 | 输入框 + 快捷键 + 历史导航，发送到当前会话 | 要支持多行编辑、粘贴与 `@` 提及 |
| 输出和日志展示 | 事件流渲染、工具调用卡片、状态条、错误面板 | 适合区分普通文本与系统事件 |
| 多会话管理 | 维护多个子进程实例和会话索引（Pinned / Recents） | 需要清晰的 session id 路由 |
| 面板系统 | 右侧 Preview / Diff / Terminal / Tasks / Plan，快捷键 `Ctrl+P` / `Shift+Ctrl+D` / ``Ctrl+` `` | 同一时刻显示一个面板，内容随会话上下文 |
| 集成终端 | ConPTY + xterm.js，多终端 tab，cwd 跟随项目根 | 见 `Terminal.png` |
| Git 集成 | 分支徽章、diff 统计、Create PR、行级 diff 面板 | 见 `主界面.png`、`different.png` |
| 使用统计 | 主页统计卡片（Overview / Models + All/30d/7d 过滤） | 复用 `src/utils/stats.ts` 口径 |
| 配置管理 | 本地配置文件 + Settings / Customize 页面 | 至少支持模型、代理、权限、目录、外观、通知 |
| 第三方推理配置 | `Developer > Configure Third-Party Inference...` 模态：provider 卡片 + gateway 凭据 + 模型列表 + 多档案 + JSON 导出 | 见 `配置第三方模型.png`，写 CLI 共享配置层 |
| 登录认证 | 复用现有 OAuth 流程并同步 token 状态 | 需要区分手动登录与自动回调 |

## 6. 关键流程设计

- 启动桌面应用后，先做环境检查：CLI 是否可用、版本是否满足、协议是否已注册、登录是否有效。
- 未选中会话时显示主页（"What's up next?" + 统计卡片 + 新会话输入）；点击"新会话"或提交首条输入时，创建会话记录，启动对应 CLI 进程，并绑定 stdout / stderr / 权限事件。
- 会话消息流应按以下类型展示：用户输入、模型回复、工具执行中、权限请求、错误、结束。
- 面板打开流程：从会话页右上角菜单或快捷键触发，主内容区压缩；面板内容（终端 cwd、diff 基线、任务列表）与当前会话绑定，切换会话时随之切换。
- 第三方推理配置流程：`Developer` 菜单打开模态 → 选择 provider → 填写凭据与模型列表 → `Apply locally` 写入配置 → 模型选择器与请求出口立即生效；`Export` 导出不含密钥的档案 JSON。
- 当桌面应用调用 `/desktop` 或深链接接管会话时，必须先刷新会话存储，再执行转移或恢复。
- 登录流程要支持自动浏览器回调和手动 code 输入两条路径，不能只依赖单一回调。
- Windows 上的协议打开、浏览器唤起、进程隐藏和安装目录发现都应单独做兼容处理，而不是写死 macOS 逻辑。

## 7. Windows 专项约束

- 安装发现：优先支持 `LOCALAPPDATA\AnthropicClaude\app-*` 版本目录的检测方式。
- 协议注册：需要检查 `claude://` 是否已注册，并处理注册缺失 / 失效的恢复路径。
- 外部打开：浏览器或深链接唤起需要验证 `cmd /c start` 等 Windows 机制在不同环境下的行为。
- 子进程隐藏：桌面壳启动 CLI 时应避免弹出多余控制台窗口；集成终端走 ConPTY。
- 集成终端：默认 PowerShell，需处理执行策略、UTF-8 代码页与中文路径显示。
- 升级兼容：如果桌面应用版本过旧，应提供明确的更新引导，而不是静默失败。

## 8. 本地持久化与数据边界

- 持久化内容应分层：配置、会话索引、最近会话、窗口状态、登录状态、诊断日志。
- 第三方推理档案与 API key 分层存储：档案可导出共享，密钥只留本地凭据存储。
- 会话正文与敏感 token 不应混在同一个存储层里，避免刷新或导出时误泄露。
- 需要明确哪些数据属于"可恢复状态"，哪些属于"临时运行时状态"。
- 如果后续引入 SQLite，优先用于索引、搜索、最近记录和审计，而不是替代所有配置文件。

## 9. 分阶段落地计划

### Phase 1：最小可用桌面壳（已落地，见 `packages/desktop/`）

- ✅ 会话控制器服务：Bun 服务按会话拉起 CLI 子进程（`--print --input-format/--output-format stream-json --permission-prompt-tool stdio`），NDJSON → 事件缓冲 → SSE。
- ✅ Web 壳（React + Vite，按设计稿浅色主题）：侧边栏（Active / Pinned 占位 / Recents）、主页、会话视图、多行输入区。
- ✅ 对话流展示：用户气泡、流式助手输出（partial deltas）、可折叠工具卡片、权限卡片（Allow/Deny → control_response）、结果行、退出诊断（stderr）。
- ✅ 会话恢复：Recents 点击 → `--resume` 拉起 + 服务端读转录 JSONL 预填历史。
- ✅ 输入区基础能力：多行输入、发送、Plan mode 开关（对新会话生效）、模型指示器（只读）、Stop（interrupt control_request）。
- ✅ 登录状态展示（凭据检测）；模型凭据透传 CLI（OAuth / API key / 兼容层）。
- ⏳ 未完成（后续补齐）：`/desktop` 深链接接管、Tauri 原生窗口打包、Pinned 拖拽。

### Phase 2：会话管理与主页

- 多会话切换、会话恢复、会话搜索、Pinned 拖拽固定、基本日志查看。
- 主页仪表盘：统计卡片 Overview / Models 两个 tab + All/30d/7d 过滤 + 活跃度热力图（复用 CLI 统计缓存）。
- 设置页：Profile / Preferences（Color mode、Chat font）/ Notifications；原生菜单栏骨架（含 Developer 菜单的日志与配置文件入口）。
- 更完善的权限请求面板和错误恢复；支持工作目录切换与会话元数据展示。

### Phase 3：面板系统与高阶能力

- 面板系统落地：Terminal（ConPTY + xterm.js）、Diff（`main -> working tree` 行级 diff）、Tasks、Plan；Preview 先交付空态 + Set up 引导。
- Git 集成：分支徽章、diff 统计、Create PR。
- 第三方推理配置模态：provider 卡片、gateway 凭据、模型列表、多档案、`View as JSON` / `Apply locally` / `Export`。
- Customize：Skills / Connectors / Personal plugins（可先空态 + 浏览入口）。
- 更细的设置项：代理、实验功能、自动更新策略；工具调用可视化、调试面板、导出与回放。

## 10. 测试和验收

- 启动多个会话，验证输出、切换、关闭、恢复和错误重试。
- 验证登录 / 刷新 / 注销 / 重新登录流程在自动回调与手动 code 两条路径下都可用。
- 验证 `/desktop` 接管流程：安装检查、版本检查、刷新存储、打开 deep link、正常退出。
- 验证面板系统：五类面板经菜单与快捷键均可打开 / 切换 / 关闭；终端在项目根可执行命令；diff 与 `git diff` 输出一致；任务列表随会话事件更新。
- 验证统计卡片数据与 CLI `stats` 输出一致，tab 与时间过滤切换正确。
- 验证第三方推理配置：切换 provider / 档案后请求出口与模型选择器立即生效；导出 JSON 不含密钥。
- 验证 Windows 特有路径：协议注册缺失、默认浏览器唤起失败、控制台窗口隐藏、版本目录发现失败、终端中文路径显示。
- 验证长会话下无明显资源泄露，日志与状态不会无限增长。
