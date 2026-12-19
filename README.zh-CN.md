# ChatGPT Desktop Prompt Enhancer｜桌面提问增强

[English](README.md) · [安装](docs/installation.md#简体中文) · [升级](docs/upgrading.md#简体中文) · [版本下载](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)

**目前仅支持 ChatGPT 桌面端的 Codex 本地模式。** 暂不支持 Chat、Work 或 Codex 云端会话。

主聊天继续对话，右侧面板用来整理下一条提问。面板会根据当前绑定会话的近期内容生成增强稿。你可以对照修改、恢复原文或撤销操作。点击「采用为草稿」后，**仍由你手动发送**。插件只改写提问，不执行原问题。

**[下载 v1.1.1](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.1.1)** · [面板操作](docs/panel-interactions.md) · [兼容性说明](docs/compatibility.md#validation-results)

插件原名 **Codex Prompt Enhancer**，仓库名和插件标识保持不变。由 THU-ECCG-lab 独立开发，与 OpenAI 没有隶属或背书关系。

<img src="docs/images/panel-zh.png" width="420" alt="中文提问增强面板，使用合成示例展示原文与手动采用操作">

*截图使用真实面板界面与合成内容，仅展示交互，不代表模型质量测评。*

## 安装或升级

需要 **Node.js 22+**、插件能够启动的兼容本机 Codex CLI，以及支持本地插件、MCP Apps 和持续面板的桌面端。生成增强稿需要你自己的 CLI 有效认证、可用模型权限和网络连接；主聊天正常不能单独证明这些条件已满足。

首次安装按[安装指南](docs/installation.md#简体中文)下载命名的预构建 ZIP、校验 SHA-256、运行只读预检，再执行安装；预构建包不需要 `npm install`。已有安装按[升级指南](docs/upgrading.md#简体中文)处理固定标签、ZIP 路径和来源冲突，一般不用先卸载插件。更新或重开前保存重要草稿。

安装后重开 ChatGPT 桌面端，切换至 **Codex**，在**本地会话**中输入 **「打开提问增强面板」**。插件内部标识为 `research-prompt-preview`，公开 marketplace 为 `codex-prompt-enhancer`。

## 生成慢或出现错误

模型支持的 `high`／`xhigh`／`max` 或界面最高推理档，结合长原文、大上下文，可能增加耗时并触发默认 **90 秒生成期限**。可用低／中档、精简背景或拆分问题，也可换另一个可用模型。这是风险提示，不能据此认定每次超时的原因。[官方推理强度说明](https://learn.chatgpt.com/docs/models)

详见[故障排查](docs/troubleshooting.md)。可在包根目录运行 `node scripts/diagnose.mjs --json`，或在面板中复制脱敏诊断；这些检查不调用模型，也不自动修复配置。增强通过独立本机 CLI 进程执行，显式选择模型并使用 `--ignore-user-config`，不会借用主聊天已有的模型连接或全部桌面网络设置。

## 使用

1. 在 Codex 本地会话中输入 **「打开提问增强面板」**，同一会话中只需打开一次。
2. 在“原文”中写下一条问题，按需补充本聊天固定约束或背景。
3. 点击“生成增强稿”，审阅并编辑；也可展开对照、恢复原文或撤销。
4. 背景变化后，重新生成，或明确核对并保留现稿。
5. 点击“采用为草稿”，核对当前活动聊天，**由你手动发送**。

增强阶段只改写问题，不执行原文中的任务。采用使用 `send:false`；宿主草稿接口指向当前活动聊天，因此发送前仍需核对聊天。

面板在应用内持续显示，具体位置由宿主安排；主聊天继续对话时，同一面板跨轮可用并更新绑定聊天的背景。正常使用不需要另开浏览器窗口，也无需每轮重新打开面板。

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

默认测试使用离线测试数据和模拟服务，不调用真实模型、不消耗模型 token；安装依赖需要访问包注册表。验证依据见[检查结果](docs/compatibility.md#validation-results)、对应发布提交的 [GitHub Actions](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/actions)，以及单独的[桌面验收清单](docs/desktop-acceptance.md)。真实模型检查可能消耗 token。贡献要求见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 灵感与许可证

本项目受到 **WorkBuddy 提示词增强体验**启发，重点保留预览、恢复和由用户决定采用的流程。致谢链接：[WorkBuddy 官方更新日志](https://www.codebuddy.cn/docs/workbuddy/Changelog)。本项目独立维护，不代表 OpenAI 或腾讯，也未获得其官方背书。

采用 [MIT 许可证](LICENSE)，版权归 THU-ECCG-lab contributors。第三方组件保留各自的许可证。
