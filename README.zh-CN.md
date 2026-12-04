# Codex 提问增强

[English](README.md) · [使用案例](docs/examples.md) · [兼容性](docs/compatibility.md) · [版本下载](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)

**结合上下文整理问题，先看增强稿，再决定发送。**

Codex Prompt Enhancer 为支持相关能力的 Codex 桌面客户端提供持续显示的应用内面板。你可以在主聊天继续工作，同时在面板中整理下一条问题：输入原文、生成和编辑增强稿、恢复或撤销，最后采用为草稿，**仍由你手动发送**。

当前稳定正式版为 **v1.0.0**，Windows 是首发支持目标。已完成离线自动化、发布包和模拟宿主测试；外部 Windows 试用已反馈启动弹窗和增强超时，完整真实桌面验收仍未完成。请先阅读下方首次使用检查与已知问题，不能把本版本视为所有电脑都能即装即用。本项目独立维护，不是 OpenAI 或腾讯的官方插件。

**自愿测试入口：**[v1.0.1-rc.3 预发布测试版](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.0.1-rc.3)包含 Windows npm 启动修复、环境预检、诊断和模型证据显示优化；独立真实桌面验收尚未完成。测试前请阅读[新安装与旧版处理指南](docs/testing-rc3.md#简体中文)。下方命令仍固定安装正式 v1.0.0，main 仍保留正式版程序。

<img src="docs/images/panel-zh.png" width="420" alt="中文提问增强面板，使用合成示例展示原文与手动采用操作">

*截图使用真实面板界面与合成内容，仅展示交互，不代表模型质量测评。*

## 安装

需要：

- **Node.js 22 或更新版本**，终端能找到 `node`。
- 插件进程可找到并启动的兼容 Codex CLI；生成增强稿还要求该 CLI 环境已认证、所选模型可用且网络连通。安装注册本身不等于模型已经可用。
- 支持本地插件、MCP Apps 和应用内持续面板的 Codex 桌面宿主。具体边界见[兼容性说明](docs/compatibility.md)。

### 首次使用前检查

插件 ZIP 不包含 Node.js 或 Codex CLI，也不会自动安装 CLI、登录账号或修复代理。已有可用 CLI 和认证时，可以复用，不需要重复安装或登录；是否可复用桌面自带运行时，取决于插件能否找到兼容的启动入口，不能只凭“桌面主聊天能回复”判断。

先在终端检查：

```powershell
node --version
codex --version
codex login status
```

- 找不到 `node` 或版本低于 22：先准备 [Node.js](https://nodejs.org/en/download)。
- 找不到 `codex`：按 [Codex 官方 CLI 安装说明](https://learn.chatgpt.com/docs/codex/cli)准备可用入口。安装桌面应用不保证任意终端或插件进程都能直接找到 `codex`。
- CLI 明确显示未登录：由用户执行 `codex login` 并完成官方认证，再检查 `codex login status`。已有有效认证时不要重复登录。认证问题参考[官方认证说明](https://learn.chatgpt.com/docs/auth)；不要分享认证文件、验证码或密钥。
- 登录检查通过只表明 CLI 能读取认证状态，不证明所选模型的权限、额度、实际网络请求或桌面面板已通过验收。终端环境与已启动的插件进程也可能不同。

**Windows npm 已知限制：**v1.0.0 的后台启动方式对仅通过 `codex.cmd` 提供命令的 npm 安装存在兼容问题。PowerShell 中 `codex --version` 成功，仍不能证明插件后台能启动它。不要用反复重装或不断点击增强代替诊断；对应修复已提供 v1.0.1-rc.3 预发布版，供独立测试，尚不是正式版。上述基础检查不会消除这个已知限制。

v1.0.0 初次连接会执行 `codex login status`；找不到 CLI 或检查返回未认证时，通常显示服务未就绪/未连接并禁用“生成增强稿”，而不是等待生成超时。但成功状态会被缓存，后续认证失效仍可能在生成时才暴露。登录检查通过后的重连、模型请求或结果处理失败也可能被显示为笼统超时。因此，超时不能直接归因于“没有安装”或“没有登录”，也不能据此排除插件适配问题。

增强由独立的本机 CLI 进程完成，不借用主聊天已经建立的模型连接。它使用面板选择的模型及 `--ignore-user-config` 隔离配置；普通用户 `config.toml` 中的网络/提供商设置未必进入增强进程。主聊天代理恢复后，增强链路仍需单独核对。[官方参数与认证行为](https://learn.chatgpt.com/docs/non-interactive-mode)

**版本边界：**环境预检、Windows npm 修复和更详细的脱敏诊断已包含在 v1.0.1-rc.3 预发布版中。公开 v1.0.0 不包含 `scripts/preflight.mjs` 或 `scripts/diagnose.mjs`，也没有完整的面板首次配置向导。这里更新的是使用说明，不是已发布运行包的修复。

### 安装插件

在终端执行：

```powershell
codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.0.0
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

保存重要的未发送草稿，正常完全退出目标 Codex 桌面实例，等待它退出完成后再打开，避免连续快速重开。然后在工作的聊天中说：

> 打开提问增强面板。

插件内部标识保留为 `research-prompt-preview`，公开 marketplace 名称为 `codex-prompt-enhancer`。GitHub 安装路径已包含预构建插件，**不需要执行 npm install**。

### 从 Release ZIP 安装

本节说明 v1.0.0 的 ZIP 安装。测试 rc.3 请按[RC 安装指南](docs/testing-rc3.md#简体中文)完成预检与旧来源检查。

在[版本下载页](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)下载预构建插件 ZIP，对照发布的 SHA-256 校验文件核对后，解压到自选目录。将下面的占位文本替换为同时包含 `.agents` 和 `plugin` 的解压根目录绝对路径：

```powershell
codex plugin marketplace add "PATH_TO_EXTRACTED_RELEASE"
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

之后同样重启桌面应用。ZIP 不包含 Node.js 或 Codex，它们仍是必要的运行环境。GitHub 自动生成的 **Source code** 压缩包是仓库源码快照；按上述方式安装时，请选择单独命名的预构建插件附件。

### 升级已有安装

升级一般无需先卸载插件。切换 Git 固定标签、ZIP 路径或私有来源前，请先阅读[升级指南](docs/upgrading.md#简体中文)，核对备份、来源冲突和草稿迁移边界。**稳定 Latest 仍为 v1.0.0；v1.0.1-rc.3 是预发布测试版，不是正式 v1.0.1。**

**从旧私有／本地 marketplace 迁移：**先复制保存重要原文、增强稿和固定约束，再停用旧来源的插件并启用公开版，不要同时启用两份。来源变更可能改变宿主的存储范围，不能保证自动迁移旧草稿。已打开的旧面板也不会自动替换为新版本，升级后需要重新加载。

## Windows 首次启动错误弹窗

可能出现 `A JavaScript error occurred in the main process`，关键错误为 `Connection for host ID local not found`，堆栈包含 `getConnection`、`createAppHost`。有用户第二次打开就正常，也有持续失败的报告。

报错位置是 Codex 桌面主进程查找本地宿主连接的环节，不是本插件主动生成的提示。安装后出现不等于已经证明由插件导致；插件/视图恢复或额外进程是否间接影响启动时序仍需对照验证。也不能凭同一个报错推断与增强超时同因。

相关问题和讨论：

- [openai/codex #62722：快速重开后的同类异常](https://github.com/openai/codex/issues/62722)。
- [#64186：同类会话卡顿及重开异常，含安装包版本 26.1120.6357.0](https://github.com/openai/codex/issues/64186)。
- [#62918：新聊天无法发送及首次重开异常](https://github.com/openai/codex/issues/62918)。

**截至 2026-12-04，在上述问题及讨论中未找到维护者确认的修复版本或官方支持的通用规避办法。**官方仓库中的用户建议不等于官方修复；本项目也不宣称已解决桌面主进程异常。

目前可以尝试的临时办法是：保存草稿，正常完全退出目标桌面实例，等待该实例及其退出中的辅助进程自然结束，再打开。参见[报告有效的用户对照](https://github.com/openai/codex/issues/62722#issuecomment-7054637686)；另有[用户报告等待也不可靠](https://github.com/openai/codex/issues/62722#issuecomment-7195863383)，所以不能保证有效。不要为了处理此弹窗删除认证/聊天状态、清空缓存，或强制结束所有 Codex/CLI 任务。

如果仍失败，记录桌面版本、退出与再次打开的时间、错误发生在面板出现前还是后，以及第二次启动结果。增强失败另行记录所选模型、等待时间和精确提示；不要提交完整聊天、认证文件、代理订阅链接或密钥。等待退出或主聊天代理恢复不能作为增强功能验收通过的证明。

## 使用

1. 主聊天继续工作，打开一次增强面板。
2. 在“原文”中写下一条问题，按需补充本聊天固定约束或背景。
3. 点击“生成增强稿”，审阅并编辑；也可展开对照、恢复原文或撤销。
4. 背景变化后，重新生成，或明确核对并保留现稿。
5. 点击“采用为草稿”，核对当前活动聊天，**由你手动发送**。

增强阶段只改写问题，不执行原文中的任务。采用使用 `send:false`；宿主草稿接口指向当前活动聊天，因此发送前仍需核对聊天。

面板请求在应用内持续显示，具体位置由宿主安排；旧私有 v0.7.1 已使用的 Windows 右侧跨轮方式在公开版中继续保留。正常使用不需要另开浏览器窗口，也无需每轮重新打开面板。

## 功能

- **保留原文与撤销：**候选绑定生成时的精确输入。直接修改原文即可开始下一问，无需强制先点“新问题”。
- **结合相关聊天：**可靠绑定本机 Codex 聊天后，面板可见时更新近期已完成轮次，生成和采用前重新检查；无法绑定时明确显示快照模式。
- **本聊天固定约束：**把持续适用的边界与动态对话背景分开保留。
- **辅助审阅：**增强稿可编辑，提供文字对照、假设和本地意图变化提示；提示不能代替你判断改写是否准确。
- **外观与语言：**支持浅色、深色、跟随系统，以及中英文界面。增强稿跟随原文语言；切换界面不翻译你的内容，也不调用模型。
- **模型与用量：**从可用目录选择增强模型及受支持的推理强度，查看返回的实际模型证据和单次 token。

## 案例与截图

增强应帮助表达清楚，而不是擅自扩大任务：

> **原文：**按我们已经确认的要求，看看这个工作流有什么问题。不要改文件。
>
> **示例增强稿：**请依据当前对话中已确认的要求，审查现有工作流，说明发现的不一致之处；若缺少影响判断的信息，请明确指出。不要修改文件。

此处为示意改写，不是效果基准，也不承诺每次增强都优于原问题。更多情境见[使用案例](docs/examples.md)。

<details>
<summary>英文界面与深色对照</summary>

<img src="docs/images/panel-en.png" width="420" alt="英文提问增强面板，使用合成示例">
<img src="docs/images/panel-dark.png" width="540" alt="深色主题下原文与合成增强稿的对照">

</details>

## 数据、隐私与模型消耗

面板在宿主浏览器的本地存储中保存草稿和偏好。草稿记录可能包含原文、候选、撤销历史、固定约束及已提供背景，应按敏感本地数据对待；插件不提供加密保险库。

**界面在本地运行，不等于模型推理离线。**生成增强稿时，所选原文和相关上下文会通过已登录的 Codex 会话发送到配置的模型服务。不需要另接第三方 API；模型服务原有的账号、配额及数据处理条款仍适用。

自动更新仅针对明确绑定的本机聊天，读取近期已完成轮次中的用户文字和助手正式回复；不会读取全部项目聊天、工具输出或思考记录，也不会持续重扫项目文件。长上下文受预算限制，完整性重要时请查看覆盖与裁短提示。

模型设置只影响增强器，不改变主聊天。目录可选或已请求某型号，不等于服务确认由该型号处理：面板区分配置、运行时报告和服务确认。用量只统计增强调用，不包含主聊天或后续正式任务；未返回的用量为**未知**，不记作零。取消无法退回已消耗的 token。

存储、资源上限和恢复边界见[兼容性说明](docs/compatibility.md#data-and-resource-boundaries)，安全问题请使用[私密报告渠道](SECURITY.md)。

## 开发

```powershell
npm ci
npm run build
npm test
```

默认测试使用离线测试数据和模拟服务，不调用真实模型、不消耗模型 token。安装依赖需要访问包注册表。开发与贡献要求见[CONTRIBUTING.md](CONTRIBUTING.md)。

## 灵感与许可证

本项目受到 **WorkBuddy 提示词增强体验**启发，重点保留预览、恢复和由用户决定采用的流程。致谢链接：[WorkBuddy 官方更新日志](https://www.codebuddy.cn/docs/workbuddy/Changelog)。本项目独立维护，不代表 OpenAI 或腾讯，也未获得其官方背书。

采用 [MIT 许可证](LICENSE)，版权归 THU-ECCG-lab contributors。第三方组件保留各自的许可证。
