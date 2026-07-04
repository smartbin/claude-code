# Windows桌面客户端 UI 设计要点

本文基于 `docs/desktop/design images/` 目录下的 11 张设计稿整理，作为桌面客户端 UI 的规格说明。设计稿是唯一视觉基准；文中所有区域、组件、文案与快捷键均以设计稿为准。

## 0. 设计稿索引

| 设计稿 | 视图 | 说明 |
| :-- | :-- | :-- |
| `主界面.png` | 会话主界面 | 侧边栏 + 对话流 + 输入区 + 面板切换菜单（Preview / Diff / Terminal / Tasks / Plan） |
| `二级目录.png` | 主页 + 原生菜单 | 顶部 File/Edit/View/Developer/Help 菜单展开 Developer 子菜单；主页统计卡片 |
| `Terminal.png` | 终端面板 | 右侧集成 PowerShell 终端（多终端 tab、增删控制） |
| `preview.png` | 预览面板 | Dev server 预览的空态与 Set up 引导 |
| `menu&task.png` | 任务面板 | 右侧 Tasks 面板空态（"No tasks."）+ Developer 菜单 |
| `different.png` | Diff 面板 | `main -> working tree` 按文件折叠的行级 diff |
| `setting-general.png` | 设置页 General | Profile / Preferences / Notifications 三段式设置 |
| `setting-customize.png` | Customize 页 | Skills / Connectors 导航 + Personal plugins + 空态引导 |
| `统计-Overview.png` | 使用统计 Overview | 指标网格 + 活跃度热力图 + 趣味对比文案 |
| `统计-模型使用.png` | 使用统计 Models | 按日期堆叠柱状图 + 每模型 token 用量图例 |
| `配置第三方模型.png` | 第三方推理配置 | Provider 选择卡片 + Gateway 凭据 + 模型列表的模态对话框 |

## 1. 设计目标

- 整体风格应保持轻量、克制、可快速扫描信息，避免重型 SaaS 控件堆叠。
- 重点不是炫技，而是让用户能迅速看懂当前会话、当前状态和下一步操作。
- UI 需要服务于高频工作流：输入、查看输出、确认权限、切换会话、定位错误。
- 与 Claude 官方桌面端体验对齐：浅色为主的界面、克制的品牌色点缀、以排版为核心的信息呈现。

## 2. 全局布局与信息架构

设计稿确定的三段式布局（自左向右）：

- **左侧边栏（固定宽度）**：应用导航 + 会话历史，全高度纵向排列。
- **中间主内容区**：主页仪表盘或会话对话流，底部锚定输入区。
- **右侧面板区（可开关）**：Preview / Diff / Terminal / Tasks / Plan 五类工作面板，打开时压缩主内容区宽度（约占右侧 1/3）。

窗口级元素：

- **标题栏**：Windows 标准最小化 / 最大化 / 关闭控件；左上角为侧边栏折叠、搜索、前进后退导航图标。
- **原生菜单栏**：`File`、`Edit`、`View`、`Developer`、`Help`（见 `二级目录.png`、`menu&task.png`）。

### 2.1 左侧边栏

- 顶部应用标识：`</> Code`。
- 导航入口（自上而下）：
  - `+ New session` — 新建会话
  - `Scheduled`（时钟图标）— 定时/计划任务
  - `Customize`（滑杆图标）— 自定义（Skills / Plugins / Connectors）
  - `More`（下箭头）— 更多入口
- `Pinned` 分区：支持拖拽固定会话，空态显示 `Drag to pin`。
- `Recents` 分区：可滚动的最近会话列表，条目为会话标题（自动生成，支持中英文，超长省略号截断）。选中项以浅灰底 + 左侧蓝色竖条标识。
- 底部状态栏：工作区/网关指示，如 `Cowork 3P | Gateway`，点击可切换工作区上下文。

### 2.2 主页（新会话 / 仪表盘视图）

见 `二级目录.png`、`统计-Overview.png`：

- 标题：橙色星形图标 + `What's up next?`。
- 中央为**使用统计卡片**（详见第 6 节）。
- 底部为新会话输入区，上方带上下文标签（pill）：
  - `Local`（运行环境）、`claw-code`（项目目录）、`main`（git 分支）、`worktree`（工作树）、刷新图标。
- 输入框 placeholder：`Describe a task or ask a question`；右上角站立像素风橙色小螃蟹吉祥物。
- 输入区底部工具条：左侧 `Plan mode` 开关、`+`（附件/上下文）；右侧模型指示 `Opus 4.7 1M · High`。

### 2.3 会话页（对话视图）

见 `主界面.png`：

- 顶部会话标签：文件夹图标 + `项目名 / 会话标题`（下拉可切换），右侧面板与关闭控制。
- 对话流按消息类型区分：
  - **用户消息**：浅蓝色气泡，右对齐语义。
  - **助手消息**：白底正文，完整渲染 Markdown（标题、列表、代码块）。
  - 工具执行、权限等待、错误、系统事件需有独立视觉样式（可折叠卡片 / 状态条）。
- 输入区上方为 **git 上下文徽章行**：
  - 分支状态 `main <- main`、diff 统计 `+231 -60`（绿色新增 / 红色删除）、`Create PR`（带下拉的分裂按钮）。
- 输入区底部工具条（会话态）：`Plan mode`、停止按钮、`+`、Skill 入口（橙色 S 图标）、输入法指示、麦克风（语音输入）、快捷键提示、AI 辅助入口；右侧模型指示 `Opus 4.7 1M · High` 与刷新图标。

## 3. 右侧面板系统

面板通过会话页右上角的切换菜单打开（`主界面.png` 中的浮层菜单），每个面板带快捷键：

| 面板 | 快捷键 | 内容与状态 |
| :-- | :-- | :-- |
| `Preview` | `Ctrl+P` | Dev server 预览。空态文案："Run your dev server to inspect network requests, debug with logs, and see changes live."，主按钮 `Set up`（黑底白字）；头部含最小化、`Views` 分屏切换、关闭 |
| `Diff` | `Shift+Ctrl+D` | 头部 `main -> working tree` + 文件/刷新/更多/关闭控制；按文件折叠区块，标题含路径与 `+N -N` 统计；行级 diff：删除行浅红底 + 红色左边框，新增行浅绿底 + 绿色左边框，含行号 |
| `Terminal` | ``Ctrl+` `` | 集成终端（Windows 默认 PowerShell），工作目录为项目根；头部 `Terminal 1` 下拉（多终端）、`+` 新建、垃圾桶清除、`...` 更多、`x` 关闭 |
| `Tasks` | — | 会话任务清单；空态为剪贴板插画 + "No tasks."；头部含勾选、更多、关闭 |
| `Plan` | — | 计划视图，展示 Plan mode 产出的执行计划 |

面板通用规则：

- 打开面板时主内容区自适应压缩，与面板之间以 1px 浅灰分隔线区隔。
- 同一时刻只显示一个面板；面板均可通过头部 `x` 关闭。
- 面板内容与当前会话绑定（终端 cwd、diff 基线、任务列表均随会话上下文变化）。

## 4. 原生菜单栏

菜单：`File`、`Edit`、`View`、`Developer`、`Help`。`Developer` 菜单已在设计稿中定稿（`二级目录.png`）：

- `Open MCP Log File...`
- `Reload MCP Configuration`
- `Configure Third-Party Inference...`（打开第 7 节的配置对话框）
- `Extensions >`（二级菜单）
- `Open App Config File...`
- `Open Developer Config File...`
- `Show Dev Tools`（`Alt+Ctrl+I`）
- `Show All Dev Tools`
- `Enable Main Process Debugger`
- `Record Performance Trace`
- `Write Main Process Heap Snapshot`
- `Record Memory Trace (auto-stop)`

## 5. 输入区要求

- 支持多行输入、历史记录、快捷键、粘贴大段文本、发送前确认。
- 对长输入和代码片段应提供清晰的编辑体验，不要把输入区设计成单行命令框。
- 支持 `@` 引用文件 / 上下文提及（设计稿输入框内显示 `@` 触发符）。
- 输入区需要明确区分普通发送和快捷操作，例如重新登录、清空、切换会话。
- `Plan mode` 开关常驻输入区左下角；模型指示（模型名 + 上下文规格 + effort，如 `Opus 4.7 1M · High`）常驻右下角并可点击切换。
- 支持语音输入入口（麦克风图标）与输入法状态指示。

## 6. 使用统计卡片

统计卡片嵌入主页，数据可复用 CLI 侧 `src/utils/stats.ts` 的统计口径。

### 6.1 通用结构

- 左上 tab 切换：`Overview` / `Models`（选中态为白色 pill + 轻投影）。
- 右上时间过滤：`All` / `30d` / `7d`（选中态同上）。

### 6.2 Overview tab（`统计-Overview.png`）

- 2×4 指标网格：
  - `Sessions`（如 16）、`Messages`（如 1,085）、`Total tokens`（如 57.5M）、`Active days`（如 10）
  - `Current streak`（如 0d）、`Longest streak`（如 2d）、`Peak hour`（如 5 PM）、`Favorite model`（如 MiniMax-M2.7-...，超长截断）
- GitHub 风格活跃度热力图：蓝色梯度方块，hover 显示深色 tooltip（`Jun 25 — 0` 格式：日期 + 数值）。
- 底部趣味对比文案，如 "You've used ~2614× more tokens than The Little Prince."。

### 6.3 Models tab（`统计-模型使用.png`）

- 按日期的堆叠柱状图：Y 轴 token 量（`0` ~ `60.0M` 梯度），X 轴日期（如 `Jun 2` ~ `Jul 3`）。
- 图例列表按用量降序，每行包含：
  - 颜色方块（蓝色单色梯度，用量越高颜色越深）
  - 模型名（如 `MiniMax-M2.7-highspeed`、`MiniMax-M3`、`MiniMax-M2.7`、`Opus 4.7`）
  - in/out token 明细（如 `53.0M in · 406.8k out`）
  - 占比（如 `92.9%`）

## 7. 第三方推理配置对话框

见 `配置第三方模型.png`。以模态对话框覆盖主窗口，从 `Developer > Configure Third-Party Inference...` 进入。

### 7.1 结构

- **头部**：标题 `Configure third-party inference`；右侧配置档案切换 chip（绿色状态点 + 档案名，如 `gogoapi`，带下拉）。
- **左侧导航**：顶部 `Search settings` 搜索框；分类项：
  - `Connection`（默认选中）
  - `Sandbox & workspace`
  - `Connectors & extensions`
  - `Telemetry & updates`
  - `Usage limits`
  - `Plugins & skills`
  - `Egress Requirements`
- **主内容区（Connection 页）**：
  - 副标题："Choose where Claude Desktop sends inference requests."
  - **Provider 选择卡片（2×2 单选）**：`Gateway / Anthropic-compatible`、`Bedrock / AWS`、`Vertex / Google Cloud`、`Foundry / Azure AI`。选中卡片为浅蓝底 + 蓝色边框 + 蓝色 radio。对应 CLI 侧 `src/utils/model/providers.ts` 的 provider 枚举。
  - **GATEWAY CREDENTIALS 段**：
    - `Gateway base URL`（`Required` 徽章）："Full URL of the inference gateway endpoint."
    - `Gateway API key`（`Required` 徽章 + 锁图标）：默认掩码显示，眼睛图标可切换可见性。
    - `Gateway auth scheme`：下拉，默认 `bearer`（发送 `Authorization: Bearer`）；`x-api-key` 用于直连 Anthropic API，URL 为 `*.anthropic.com` 时自动选择。
    - `Gateway extra headers`：多条 `Name: Value`，用于租户路由、org ID 等，带 `Learn more` 链接。
  - **IDENTITY & MODELS 段**：
    - `Model list`：条目列表（首条为选择器默认值；接受 `sonnet`、`opus` 等别名；对 gateway 可选 — 设置后模型选择器只显示该列表而非 `/v1/models` 自动发现；1M 上下文开关只对确实支持扩展窗口的模型打开）。条目尾部 `x` 可删除，`+ Add` 虚线按钮追加。
    - `Organization UUID`。
- **底部操作栏（sticky）**：左侧 `{ } View as JSON`；右侧 `Apply locally` + `Export`（黑底主按钮，分裂下拉）。

### 7.2 行为要点

- 配置支持多档案（profile）管理，头部 chip 切换当前生效档案。
- `View as JSON` 提供与配置文件对等的文本视图，`Export` 支持导出共享。
- 对话框打开时主窗口降级为非焦点态（视觉弱化）。

## 8. 设置页

### 8.1 Settings（`setting-general.png`）

全屏页面（非模态），左上角 `<- Settings` 返回。左侧导航分两组：

- 主组：`General`（选中）、`Privacy`、`Capabilities`、`Connectors`、`Claude Code`、`Cowork`
- `Desktop app` 组：`General`、`Extensions`、`Developer`

General 页内容分三段：

- **Profile**：`Avatar`（圆形占位）、`Full name`、`What should Claude call you?`、`What best describes your work?`（下拉 `Select`）、`Instructions for Claude`（多行文本域，placeholder "e.g. when learning new concepts, I find analogies particularly helpful"，附 Anthropic guidelines 说明与 "These won't apply to Cowork or Code" 提示）。
- **Preferences**：`Color mode`（三段式：系统 / 浅色 / 深色，图标为显示器 / 太阳 / 月亮）、`Chat font`（下拉，默认 `Anthropic Serif`）。
- **Notifications**：`Response completions` 开关 — "Get notified when Claude has finished a response. Useful for long-running tasks."

桌面级设置还应覆盖（放入 `Desktop app` 组）：会话恢复、日志级别、代理、自动更新、协议注册状态。

### 8.2 Customize（`setting-customize.png`）

从侧边栏 `Customize` 进入，左上角 `<- Customize` 返回。

- 左侧上下文选择器：GitHub 图标 + 仓库名（如 `instructkr/claw-code`），Skills/Connectors 配置随仓库上下文切换。
- 导航项：`Skills`（选中）、`Connectors`。
- `Personal plugins` 分区：`+` 添加、说明 "Give Claude role-level expertise with plugins"、`Browse plugins` 描边按钮。
- Skills 空态：灯泡插画 + "Add skills to extend Claude's capabilities." + `Learn more` 链接 + `Add skill` 黑底主按钮。

## 9. 消息与状态展示

- 会话区要明显区分：用户输入、模型回复、工具执行中、权限等待、失败与重试。
- 工具调用建议使用可折叠卡片，显示工具名、摘要、耗时和状态。
- 错误状态要可操作，至少提供复制错误、重试、查看详情三类动作。
- 对长会话应保留清晰的滚动锚点和"回到底部"提示。
- 权限请求需以显著样式打断消息流，但不弹阻塞式系统对话框。

## 10. 视觉原则

- **主题**：浅色为默认主题（设计稿全部为浅色），同时通过 `Color mode` 支持系统 / 浅色 / 深色三态；深色模式沿用项目的温暖深色表面（非冷蓝黑）。
- **背景**：主内容区纯白 `#FFFFFF`；侧边栏与卡片使用极浅暖灰；分隔以 1px 浅灰描边（约 `#E5E5E5`），不用重投影。
- **品牌色**：Claude Orange `#D77757` 仅用于点睛（星形图标、像素吉祥物、Skill 入口）；数据可视化（热力图、柱状图）统一使用蓝色单色梯度；diff 使用标准红（删除 `#FFEBE9` 底）/ 绿（新增 `#E6FFEC` 底）。
- **强调操作**：主按钮为黑底白字（`Set up`、`Add skill`、`Export`），次按钮为白底描边。
- **选中态**：侧边栏选中项 = 浅灰底 + 左侧蓝色竖条；tab/过滤器选中 = 白色 pill + 轻投影。
- 避免渐变、玻璃态、炫光风格和过强的视觉噪声；让"信息密度高但不混乱"成为默认体验。
- 复用 `.impeccable.md` 的设计上下文与排版原则。

## 11. 交互验收

- 用户能快速找到会话、看懂状态并完成输入。
- 权限请求和错误提示不会淹没在普通消息流中。
- 多会话切换、查看日志、重新登录这些操作都能在不离开主界面的情况下完成。
- Preview / Diff / Terminal / Tasks / Plan 五个面板可通过菜单与快捷键（`Ctrl+P`、`Shift+Ctrl+D`、``Ctrl+` ``）打开、切换与关闭，主内容区布局不抖动。
- 统计卡片的 tab（Overview/Models）与时间过滤（All/30d/7d）切换即时生效，热力图 hover 有 tooltip。
- 第三方推理配置对话框内完成 provider 切换、凭据填写、模型列表编辑并 `Apply locally` 后，模型选择器与请求出口立即生效。
- 设置页的 Color mode、Chat font、通知开关变更即时生效并持久化。
