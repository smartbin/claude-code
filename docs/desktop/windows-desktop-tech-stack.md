# Windows桌面客户端技术选型与架构边界

## 1. 技术选型

- UI 框架：Tauri 是当前首选，适合 Windows 原生壳 + Web 前端的组合。
- 前端：React 作为主 UI 技术栈，便于与当前仓库的 React 生态和组件思路接轨。
- 后端通信：通过进程管理层启动 / 监控 Claude Code CLI 子进程，并通过 stdin/stdout 进行双向交互。
- 会话协议：优先复用现有 NDJSON / 事件流风格，而不是重新发明一套消息格式。
- 本地持久化：优先使用结构化配置文件，必要时再引入 SQLite 存储会话索引、最近打开列表和缓存。
- Windows 打包与安装：需要考虑自动更新、协议注册、可执行文件发现和权限提示。

## 2. 架构边界

- 桌面应用不应直接复制一份完整的 agent runtime，优先把它定位成会话控制器和界面壳。
- 核心职责是：启动、监控、展示、恢复和转移会话。
- 业务能力尽量复用现有 CLI、OAuth、bridge 和 deep link 约定，而不是重新实现一套平行协议。
- 如果未来需要把一部分运行能力放进桌面应用，也应先定义清晰的消息契约和数据边界。

## 3. 现有仓库可复用的集成点

- `/desktop` 相关 CLI 已经有手off逻辑：
  - `src/components/DesktopHandoff.tsx` 会检查桌面应用是否安装、检查版本、刷新会话存储并打开 deep link。
  - `src/utils/desktopDeepLink.ts` 负责生成 `claude://resume?...` / `claude-dev://resume?...`，并处理 Windows / macOS / Linux 的打开方式。
- 登录能力可以直接对接现有 OAuth 流程：
  - `src/services/oauth/index.ts` 支持自动浏览器回调和手动复制 code 两种模式。
  - `src/cli/handlers/auth.ts` 负责 token 安装、刷新、注销与验证。
- 多会话 / 远程控制 / IPC 设计可以参考 bridge 模型：
  - `src/bridge/sessionRunner.ts` 展示了如何启动子进程、解析 NDJSON stdout、缓存 stderr、转发 permission request。
  - `src/bridge/types.ts` 定义了会话、控制请求和权限事件契约。

## 4. 数据边界

- 持久化内容应分层：配置、会话索引、最近会话、窗口状态、登录状态、诊断日志。
- 会话正文与敏感 token 不应混在同一个存储层里，避免刷新或导出时误泄露。
- 需要明确哪些数据属于“可恢复状态”，哪些属于“临时运行时状态”。
- 如果后续引入 SQLite，优先用于索引、搜索、最近记录和审计，而不是替代所有配置文件。

## 5. Windows 专项约束

- 安装发现：优先支持 `LOCALAPPDATA\\AnthropicClaude\\app-*` 版本目录的检测方式。
- 协议注册：需要检查 `claude://` 是否已注册，并处理注册缺失 / 失效的恢复路径。
- 外部打开：浏览器或深链接唤起需要验证 `cmd /c start` 等 Windows 机制在不同环境下的行为。
- 子进程隐藏：桌面壳启动 CLI 时应避免弹出多余控制台窗口。
- 升级兼容：如果桌面应用版本过旧，应提供明确的更新引导，而不是静默失败。

## 6. 实施建议

- 第一阶段先做“桌面壳 + 会话桥接 + 登录复用”，不要提前引入太多后台服务。
- 第二阶段再加会话索引、搜索、恢复和日志分析。
- 第三阶段再考虑更复杂的能力，例如文件预览、工具调用可视化和自动更新。
- 任何新协议都要尽量保持向后兼容，避免影响现有 CLI 流程。

