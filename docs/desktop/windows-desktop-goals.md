# Windows桌面客户端目标与范围

功能范围以 `docs/desktop/design images/` 下的 11 张设计稿为基准（视图与组件明细见 `windows-desktop-ui.md`）。

## 1. 目标功能

- 作为 Claude Code CLI 的 Windows 桌面客户端，提供图形化入口与会话管理能力。
- 保持与 CLI 的功能等价性：对话、工具调用、登录、权限确认、会话恢复都必须可用。
- 优先替代高频 CLI 操作：新建会话、切换会话、查看输出、复制结果、重新登录、查看错误。
- 支持多会话管理、日志查询、基础文件预览/编辑、配置管理和授权登录（OAuth）。
- 预留扩展能力：多 agent、调试面板、会话导出、插件/工作流接入、更多模型与 provider。

## 2. 设计稿确定的功能清单

按设计稿逐项对应的产品能力：

| 能力 | 设计稿依据 | 说明 |
| :-- | :-- | :-- |
| 会话历史管理 | `主界面.png` | 侧边栏 Pinned（拖拽固定）+ Recents 列表，选中态与超长截断 |
| 主页仪表盘 | `二级目录.png` | "What's up next?" 欢迎页 + 使用统计卡片 + 新会话输入 |
| 对话与 Markdown 渲染 | `主界面.png` | 用户气泡 / 助手正文，完整 Markdown（标题、列表、代码块） |
| Git 集成 | `主界面.png`、`different.png` | 分支徽章（`main <- main`）、diff 统计（`+231 -60`）、`Create PR` 按钮、`main -> working tree` 行级 diff 面板 |
| 面板系统 | `主界面.png`、`Terminal.png`、`preview.png`、`menu&task.png`、`different.png` | Preview（`Ctrl+P`）/ Diff（`Shift+Ctrl+D`）/ Terminal（``Ctrl+` ``）/ Tasks / Plan 五类右侧工作面板 |
| 集成终端 | `Terminal.png` | 项目根目录的 PowerShell 终端，多终端 tab、新建/清除/关闭 |
| Dev server 预览 | `preview.png` | 本地开发服务预览，检查网络请求与日志（首版可只做空态 + Set up 引导） |
| 会话任务清单 | `menu&task.png` | 与会话绑定的 Tasks 面板（对应 CLI Task 工具族） |
| Plan mode | `主界面.png`、`统计-Overview.png` | 输入区常驻 Plan mode 开关 + Plan 面板 |
| 使用统计 | `统计-Overview.png`、`统计-模型使用.png` | Overview 指标网格 + 活跃度热力图；Models 每模型 token 用量与占比；All/30d/7d 过滤 |
| 模型选择 | `主界面.png` | 模型指示器（如 `Opus 4.7 1M · High`）：模型 + 1M 上下文 + effort 切换 |
| 第三方推理配置 | `配置第三方模型.png` | Gateway / Bedrock / Vertex / Foundry 四类 provider；base URL、API key、auth scheme、extra headers、模型列表、多档案、导出 JSON |
| 原生菜单栏 | `二级目录.png`、`menu&task.png` | File / Edit / View / Developer / Help；Developer 含 MCP 日志、配置文件、DevTools、性能追踪等入口 |
| 设置页 | `setting-general.png` | Profile（称呼、职业、个人指令）、Preferences（Color mode、Chat font）、Notifications（响应完成通知） |
| Customize | `setting-customize.png` | 按仓库上下文管理 Skills / Connectors / Personal plugins |
| 定时任务 | `主界面.png` | 侧边栏 `Scheduled` 入口（对应 CLI Cron 工具族，首版可只做列表展示） |
| 工作区指示 | `二级目录.png` | 输入区上下文标签（Local / 项目 / 分支 / worktree）+ 侧边栏底部 `Cowork 3P | Gateway` 切换 |
| 语音输入 | `主界面.png` | 输入区麦克风入口（对应 CLI Voice Mode，可后置） |

## 3. 设计原则

- 先做可用闭环，再做高级能力。
- 优先复用仓库里已经存在的登录、会话、桥接和 deep link 约定。
- 桌面客户端的最小闭环应覆盖：启动 / 登录 / 打开会话 / 展示输出 / 恢复会话 / 退出。
- 设计稿中的完整功能面按 `desktop plan.md` 的三个 Phase 分批落地，不在首版求全。

## 4. 目标边界

- 第一阶段不追求替代所有 CLI 深度能力。
- 不在首版中引入过重的插件系统或复杂工作流编辑器；`Customize`（Skills / Plugins）与 Dev server 预览按设计稿保留入口与空态，实现放后期。
- 不把桌面壳和核心 agent runtime 强耦合，优先把桌面应用视为会话控制器。
- 统计、第三方推理配置等能力优先复用 CLI 已有实现（`src/utils/stats.ts`、`src/utils/model/providers.ts`），桌面端只做展示与写配置，不另建一套数据口径。

## 5. 验收标准

- 用户能够从桌面应用创建并管理多个会话（新建、切换、固定、恢复）。
- 用户能够完成登录、会话恢复与退出。
- 用户能够在桌面应用中查看输出、错误和基础状态。
- 用户可以从 CLI 经由 `/desktop` 平滑切换到桌面应用。
- 主页统计卡片数据与 CLI `stats` 口径一致，Overview / Models 两个 tab 与时间过滤可用。
- Diff / Terminal / Tasks 面板在真实会话中可打开且内容正确（Preview 至少有空态引导）。
- 通过 `Developer > Configure Third-Party Inference...` 配置 gateway 后，会话请求确实走配置的端点，模型选择器显示配置的模型列表。
- 设置页的外观（Color mode / Chat font）与通知设置修改后即时生效并持久化。
