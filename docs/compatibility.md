# Compatibility and boundaries

[English README](../README.md) · [中文说明](../README.zh-CN.md)

## Supported environment

The v1.0.0 desktop support target is **Windows with a compatible Codex desktop host**. Current v1 validation covers offline automated tests, packaged-server checks and a synthetic-host browser harness. It does not establish that v1.0.0 has been installed and used in a real Codex desktop session. The persistent right-side workflow was previously used in the private v0.7.1 Windows version.

Required components:

- Node.js 22 or newer, available as `node`.
- An available, signed-in Codex CLI and access to a supported enhancement model.
- Host support for local plugin marketplaces, MCP Apps, the relevant in-app display and draft interfaces, and local chat reading when automatic context refresh is used.

The terminal commands `codex plugin marketplace` and `codex plugin add` must be available. A Node.js installation alone does not supply those host capabilities.

| Surface | v1.0.0 scope |
| --- | --- |
| Compatible Windows Codex desktop | Initial support target; real-desktop installation of v1.0.0 has not yet been verified |
| Isolated browser with a synthetic host | Automated UI and interaction validation; not a substitute for every real-host check |
| macOS or Linux Codex desktop | Not validated by this release |
| Codex CLI without a graphical host | Backend/development use; does not provide the persistent graphical panel by itself |
| Ordinary ChatGPT web/mobile or another MCP client | No compatibility guarantee; required local chat and draft capabilities may be absent |

The panel requests persistent in-app display. The host decides its exact placement, size and lifecycle. A right-side panel was used in the private v0.7.1 development desktop setup; this is not a promise that every host places it on the right, or proof of a real-host v1.0.0 installation.

## Context and draft targeting

Automatic context refresh requires an explicitly verified local Codex chat binding. While visible, the panel checks recent completed turns at approximately ten-second intervals, and checks again before generating or adopting a rewrite.

It reads recent user text and assistant final replies from that binding, not tool output, reasoning traces, other chats or an unlimited project history. The current implementation retains at most five recent completed turns, subject to text budgets. Long text can be shortened with a coverage notice. Project context is supplied as a relevant snapshot and is not continuously reread from disk.

Without a reliable binding, the panel uses a snapshot and labels it accordingly. A context refresh does not itself call the enhancement model. An interface-language switch does not trigger generation or a context read.

The host's draft interface targets the **currently active chat** and does not let this plugin specify an arbitrary target chat ID. Use the panel associated with your working chat and inspect the target before manually sending. Adoption always requests `send:false`.

## Data and resource boundaries

- Host-local storage can contain original text, rewrites, undo history, standing instructions, supplemental context and model-usage metadata. Preferences are stored separately. The plugin does not encrypt that storage.
- Each enhancement sends the selected text and relevant context to the configured model service through Codex. Local rendering and local storage do not make inference offline.
- Temporary files are used for the enhancement instruction/schema and returned output. Cleanup follows the subprocess lifecycle. If the process exit cannot be confirmed, temporary output may remain for that failure; the panel pauses new related requests and asks you to save your text and reload.
- Result and context caches, queues, retained drafts and undo history have explicit bounds. These are bounds on selected data structures, not a cap on the whole desktop app's process memory.
- Current serialized result/context cache budgets are 4 MiB/2 MiB, with separate entry limits. JavaScript string/object overhead, runtime libraries, browser rendering and Codex subprocesses are additional memory costs.
- Repeated identical requests may reuse a valid result. “No new model call” for a cache hit does not erase the cost of the original generation.
- Inputs or saved records exceeding a limit are reported rather than silently shortened as user drafts. Copy important text before closing if the panel reports it cannot save.
- No telemetry or performance measurement should be interpreted as proof that all future model responses are correct, all resources are released immediately, or long-running memory growth is impossible.

## Models and usage

Model availability is determined by the signed-in Codex environment. A listed model is not evidence that every model/effort combination has been tested. The selected enhancer model is separate from the main chat's model.

The UI distinguishes the requested/configured model, runtime-reported model and service-confirmed model when such evidence is returned. Missing confirmation is not filled in by inference.

Usage is taken from the enhancement result. Input and output form the total; cached-input and reasoning-output breakdowns are subsets, not extra amounts to add again. Unknown usage stays unknown. Saved usage shown after reopening is historical data, not a new call. Costs of the main chat and later work are outside these counters.

## Upgrade and recovery

A private marketplace and the public `codex-prompt-enhancer` marketplace are different installation sources. The internal plugin identifier is retained, but host storage origin/scope can still differ. Before moving to the public distribution, copy original text, candidate drafts and standing instructions you want to keep. Disable the old copy and avoid enabling two copies together.

Existing open panels do not hot-reload after an installation upgrade. Save your work, fully exit and reopen the desktop host, then open the new panel once in the working chat.

For an ordinary connection failure, try the panel's reconnect/context refresh controls. If the panel specifically reports that a subprocess exit could not be confirmed, ordinary retry does not clear that condition: save or copy your draft, then reload the plugin as instructed. Do not start repeated attempts to bypass that stop condition.

## Public compatibility contract

For the v1 release line, the documented installation path, the `research-prompt-preview` plugin identifier and the original → review → manual-draft workflow form the user-facing compatibility contract. The exposed tools are `prompt_open_panel`, `prompt_status`, `prompt_refresh_context`, `prompt_enhance` and `prompt_cancel`; callers should follow the schemas provided by the installed server.

Internal source layout, test fixtures and build artifacts are not a separate stable programming API. Codex host interfaces are external dependencies and can change independently. Releases should document supported-host changes and any required migration instead of silently treating an untested host as supported.

## 中文要点

- 首发支持目标是兼容的Windows Codex桌面环境；v1当前采用离线自动化、发布包及模拟宿主浏览器验证，尚未完成真实桌面会话中的v1安装验收。旧私有v0.7.1已有的右侧使用方式保留，不承诺macOS/Linux、普通ChatGPT网页/移动端或其他MCP宿主可用。
- 自动背景更新须明确绑定本机聊天，只覆盖近期已完成轮次；缺少绑定时是快照模式。
- 原文、候选、历史和背景可能保存在宿主本地存储中；生成时所选内容仍会发送给配置的模型服务。
- 采用只加入当前活动聊天草稿，不自动发送，发送前请核对目标聊天。
- 资源预算不是整个桌面应用的RAM上限。退出无法确认的异常可能保留临时输出，应先保存文本再重载。
- 从旧私有marketplace迁移时先备份文本，不同时启用两份；不能保证旧本地草稿自动迁移。
