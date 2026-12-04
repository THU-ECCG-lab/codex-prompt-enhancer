# Codex 提问增强

[English](README.md) · [使用案例](docs/examples.md) · [兼容性](docs/compatibility.md) · [版本下载](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)

**结合上下文整理问题，先看增强稿，再决定发送。**

Codex Prompt Enhancer 为支持相关能力的 Codex 桌面客户端提供持续显示的应用内面板。你可以在主聊天继续工作，同时在面板中整理下一条问题：输入原文、生成和编辑增强稿、恢复或撤销，最后采用为草稿，**仍由你手动发送**。

**正式 Latest 仍为 v1.0.0；[v1.0.1-rc.3](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.0.1-rc.3) 为自愿测试的 GitHub Pre-release。**RC 改善 Windows Codex 启动入口、安装预检、失败诊断及模型标签；独立真实桌面验收尚未完成，正式 v1.0.1 仍暂缓发布，也不宣称修复桌面首次启动异常。Windows 是首发支持目标。本项目独立维护，不是 OpenAI 或腾讯的官方插件。

<img src="docs/images/panel-zh.png" width="420" alt="中文提问增强面板，使用合成示例展示原文与手动采用操作">

*截图使用真实面板界面与合成内容，仅展示交互，不代表模型质量测评。*

## 安装与预发布测试

需要：

- **Node.js 22 或更新版本**，终端能找到 `node`。
- Codex CLI，终端能找到 `codex`。安装本身不要求模型登录；生成增强稿时才需要已登录会话及可用模型权限。
- 支持本地插件、MCP Apps 和应用内持续面板的 Codex 桌面宿主。具体边界见[兼容性说明](docs/compatibility.md)。

### 已发布的 v1.0.0

最新正式版仍为 v1.0.0。该版本存在 Windows 下通过 npm 安装 Codex 时的启动入口兼容问题；RC 已针对它修复，但尚未通过真实桌面验收。不要把仓库默认分支当作已经验证的新修复版。若要明确选择现有正式版，命令为：

```powershell
codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.0.0
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

以上命令会安装插件，不是预检命令。不要为了测试候选版而在仍使用私有版插件的环境中运行它们。

保存重要的未发送草稿，完全退出并重新打开 Codex 桌面应用，再在工作的聊天中说：

> 打开提问增强面板。

插件内部标识保留为 `research-prompt-preview`，公开 marketplace 名称为 `codex-prompt-enhancer`。GitHub 安装路径已包含预构建插件，**不需要执行 npm install**。

### 已发布的 Release ZIP

本节说明 v1.0.0 的 ZIP 安装。测试 rc.3 请按[RC 安装指南](docs/testing-rc3.md#简体中文)完成预检与旧来源检查。

在[版本下载页](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)下载预构建插件 ZIP，对照发布的 SHA-256 校验文件核对后，解压到自选目录。将下面的占位文本替换为同时包含 `.agents` 和 `plugin` 的解压根目录绝对路径：

```powershell
codex plugin marketplace add "PATH_TO_EXTRACTED_RELEASE"
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

之后同样重启桌面应用。ZIP 不包含 Node.js 或 Codex，它们仍是必要的运行环境。GitHub 自动生成的 **Source code** 压缩包是仓库源码快照；按上述方式安装时，请选择单独命名的预构建插件附件。

### 升级已有安装

升级一般无需先卸载插件。切换 Git 固定标签、ZIP 路径或私有来源前，请先阅读[升级指南](docs/upgrading.md#简体中文)，核对备份、来源冲突和草稿迁移边界。**正式 Latest 仍为 v1.0.0，rc.3 是需要主动选择的预发布测试版。**

**从旧私有／本地 marketplace 迁移：**先复制保存重要原文、增强稿和固定约束，再停用旧来源的插件并启用公开版，不要同时启用两份。来源变更可能改变宿主的存储范围，不能保证自动迁移旧草稿。已打开的旧面板也不会自动替换为新版本，升级后需要重新加载。

### 测试 v1.0.1-rc.3

请按[双语 RC 测试指南](docs/testing-rc3.md#简体中文)完成下载校验、环境准备、首次安装／v1.0.0 升级／ZIP 路径处理及回退。命名的预构建 ZIP 不需要 npm install；更换来源前必须先确认实际 Release／标签，并保存重要内容。

在独立真实桌面环境完成[验收清单](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/desktop-acceptance.md)。预发布可下载不代表验收通过。公开安装器不能给私有 v0.7.1 来源原位升级，不要通过替换或重载日常私有面板来冒充隔离；只在终端修改 CODEX_HOME 也不隔离已经运行的桌面。

## 使用

1. 主聊天继续工作，打开一次增强面板。
2. 在“原文”中写下一条问题，按需补充本聊天固定约束或背景。
3. 点击“生成增强稿”，审阅并编辑；也可展开对照、恢复原文或撤销。
4. 背景变化后，重新生成，或明确核对并保留现稿。
5. 点击“采用为草稿”，核对当前活动聊天，**由你手动发送**。

增强阶段只改写问题，不执行原文中的任务。采用使用 `send:false`；宿主草稿接口指向当前活动聊天，因此发送前仍需核对聊天。

面板请求在应用内持续显示，具体位置由宿主安排；旧私有 v0.7.1 已使用的 Windows 右侧跨轮方式在公开版中继续保留。正常使用不需要另开浏览器窗口，也无需每轮重新打开面板。

## 启动报错或增强失败

详见[故障排查](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/troubleshooting.md)。在候选源码或解压目录执行 `node scripts/diagnose.mjs --json`，可获得有时间与输出上限的脱敏环境报告；不安装候选版、不调用模型，也不代表已经运行的桌面进程环境。候选面板增强失败后，可展开模型/用量详情并点击“复制脱敏诊断”，其中不含原问题或原始服务日志。

增强通过本机另起的 Codex CLI 进程调用模型，使用该 CLI 环境的认证和环境变量。它显式选择增强模型，并通过 `--ignore-user-config` 隔离用户配置；不会自动复制当前主聊天的模型或所有桌面网络设置。主聊天代理恢复后，独立 CLI 的连接仍需核对。

安装后先保存重要草稿，正常完全退出目标桌面应用，待该次进程退出后再打开；避免快速反复重开。不自动杀进程、清缓存或修改代理。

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

默认测试使用离线测试数据和模拟服务，不调用真实模型、不消耗模型 token。安装依赖需要访问包注册表。本候选版的[本地 Windows 验证结果](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/compatibility.md#candidate-validation)包括自动测试、包冒烟检查和模拟宿主浏览器测试；GitHub CI 状态请核对[对应发布提交的 Actions 记录](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/actions)，本地结果不能代替该记录。另行执行的[真实桌面验收](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/desktop-acceptance.md)使用已登录的真实模型服务，其中生成步骤可能消耗 token。开发与贡献要求见[CONTRIBUTING.md](CONTRIBUTING.md)。

## 灵感与许可证

本项目受到 **WorkBuddy 提示词增强体验**启发，重点保留预览、恢复和由用户决定采用的流程。致谢链接：[WorkBuddy 官方更新日志](https://www.codebuddy.cn/docs/workbuddy/Changelog)。本项目独立维护，不代表 OpenAI 或腾讯，也未获得其官方背书。

采用 [MIT 许可证](LICENSE)，版权归 THU-ECCG-lab contributors。第三方组件保留各自的许可证。
