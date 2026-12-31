# Compatibility and boundaries

[English README](../README.md) · [中文说明](../README.zh-CN.md)

## Supported environment

v1.2.0 is the current release. **Only local Codex sessions in the ChatGPT desktop app are supported.** Windows is the initial target platform. Automated validation is complete for the checks described below; real-desktop installation, upgrades and draft restoration have not been comprehensively verified across supported environments.

Required components:

- Node.js 22 or newer, available as `node`.
- A compatible local Codex CLI. Installation does not require model login; generating a rewrite requires usable authentication and access to the selected model.
- Host support for local plugin marketplaces, MCP Apps, persistent in-app display and draft interfaces. Automatic context refresh also requires local chat-reading support.

The CLI must provide `codex plugin marketplace` and `codex plugin add`. Node.js alone does not provide these capabilities.

| Surface | Scope |
| --- | --- |
| ChatGPT desktop app on Windows, local Codex mode only | Initial support target; host-specific behavior still needs verification |
| Browser with a synthetic host | Automated UI validation, not evidence of real-desktop integration |
| Other operating systems | Not validated by this release |
| Codex CLI without a graphical host | Backend/development use; no persistent graphical panel by itself |
| Chat, Work, Codex Cloud, web, mobile and other MCP clients | Outside the supported environment for this release |

The panel requests persistent in-app display. Its exact placement, size and lifecycle are controlled by the host. The intended workflow is to keep the main chat active while using a persistent side panel, without opening a separate browser window.

## Validation results

Completed automated checks cover:

- The offline test suite, including launch resolution, consecutive Windows context reads, diagnostics, cancellation, request identity and draft state.
- Build output, package inventory and SHA-256 integrity.
- Packaged MCP server smoke checks using synthetic inputs.
- Synthetic-host browser checks for context refresh, original restoration, undo, language and theme settings, model evidence and unsent draft adoption.
- Interaction checks for selected terms, history isolation across chats, keyboard model search, context review and feedback after the host acknowledges a draft.

These checks do not use real model inference or real chat content. They are not a comprehensive real-desktop installation or upgrade test. Check the exact release commit in [GitHub Actions](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/actions) for CI status.

CLI launcher checks have exercised official npm Codex 0.173.0 and native Codex 0.171.0-alpha.13.2. The npm-only PATH route was also checked. These observations establish launch and command-capability behavior for those tested versions, not model permissions, network connectivity or every later CLI version.

Use the [desktop verification checklist](desktop-acceptance.md) to record host-specific results.

## Installation preflight

From the extracted prebuilt package root, run either:

```powershell
node scripts/install.mjs --check
node scripts/install.mjs --check --json
```

The prebuilt package requires no `npm install`. These commands check the environment, package inventory and conflicting sources without registering or installing a plugin, invoking a model or starting an app-server. Codex may perform normal CLI log/cache housekeeping.

For environment checks without package/source-conflict checks, use `node scripts/preflight.mjs --json`. A successful check is not evidence of successful inference or desktop compatibility.

The environment report includes `canInstall`, `login.status`, `modelAccess: 'not-tested'`, `desktopHost: 'not-tested'` and individual checks. The installer report also identifies its outcome and whether registration/installation occurred.

- Exit code **0**: the requested check or operation succeeded.
- Exit code **1**: a requirement, package/source check or operation failed.
- Exit code **2**: invalid command arguments.

Authentication is not required to install, so exit code 0 alone does not mean generation is ready. Resolve reported failures before installing, and follow the [upgrade guide](upgrading.md) when an existing source is registered.

### Codex launcher selection

Native Codex executables and the official npm `@openai/codex` package's declared `bin/codex.js` are supported. On Windows, npm shims are resolved to that entry and launched with Node and `shell:false`. The resolver does not execute or interpret `.cmd`, `.bat` or `.ps1` contents.

If needed, set `PROMPT_CODEX_BIN` to one absolute native executable or official `bin/codex.js` path, without extra arguments. An invalid explicit override fails instead of silently choosing another installation. Automatic resolution uses bounded PATH metadata reads and does not search the project working directory.

This fixes launch selection; it does not guarantee that a CLI version, account or desktop host supports every required interface.

## Context and draft targeting

An explicitly verified local chat binding is required for automatic context refresh. While visible, the panel checks recent completed turns approximately every ten seconds and checks again before generating or adopting a rewrite.

It reads recent user text and assistant final replies from that chat, excluding tool output, reasoning traces, other chats and unlimited project history. At most five recent completed turns are retained within text budgets. Shortened coverage is labelled. Project context is a supplied snapshot, not a continuous disk scan.

Without a reliable binding, the panel labels its snapshot fallback. Context refresh and interface-language changes do not call the enhancement model.

The host draft interface targets the **currently active chat**. Check that chat before sending. Adoption requests `send:false`; it does not send the message or execute the original task.

## Data and resource boundaries

- Host-local storage can contain originals, rewrites, undo history, standing instructions, context and usage metadata. It is not encrypted by the plugin.
- Enhancement sends selected text and context to the configured model service through Codex; local rendering/storage does not make inference offline.
- Temporary instruction/schema/output files follow the subprocess lifecycle. If process exit cannot be confirmed, output may remain and the panel pauses related requests until recovery.
- Result/context caches have serialized-data budgets of 4 MiB/2 MiB, with separate entry limits. Queues, retained drafts and undo history are bounded. These are not limits on total process memory.
- Latest-call diagnostics use fixed fields and no persistent diagnostic history. Safe copies exclude raw stderr, questions, credentials, proxy URLs and paths.
- The explicit diagnostic command uses serial probes, a 30-second probe budget, a five-second response limit and 128 KiB output limit per probe; termination may add a cleanup window. It adds no permanent process or watcher.
- The npm route retains the official launcher and therefore adds a temporary Node wrapper. One isolated idle sample measured about **62.9 MiB working set** and **23.6 MiB private bytes** for that wrapper alone. These are different metrics, not additive values, not total plugin RAM and not a measured difference from a native-launch baseline.
- That sample's wrapper and child processes exited after cleanup. Peak, overlapping-call and long-running memory behavior have not been benchmarked.
- A cache hit adds no new model request, but does not erase the original generation's usage. Unknown usage is never treated as zero.

Copy important text before closing if storage fails. No finite sample or cache budget establishes that all future responses are correct or that memory growth is impossible.

## Models, latency and usage

Enhancement starts a separate local `codex exec` with explicit `--model` and `--ignore-user-config` settings. It inherits the plugin server's environment and that CLI environment's authentication; it does not automatically copy the main chat's model or desktop network settings. Model discovery uses a separate app-server with the ordinary configuration path. A listed model is not proof of inference permission or identical connectivity.

The default generation deadline is **90 seconds**. Higher reasoning settings such as `high`, `xhigh` and `max` can take longer and use more tokens. For routine rewriting, start with `low`; try `medium` when needed. Longer originals and more context may also add processing time; this is a possible contributor, not proof of the cause of a timeout. Shorten or split the original, keep relevant context only, or try another model available to your account. See [OpenAI model guidance](https://learn.chatgpt.com/docs/models) and [latency/effort tradeoffs](https://developers.openai.com/api/docs/guides/deployment-checklist).

The UI separates the next selected model, the recorded request model, the CLI-reported model and the service-returned model. Readable labels do not replace exact IDs. Successful output or token usage does not establish a missing service model ID. Changing model/effort keeps earlier usage labelled as historical.

Input and output form total token usage. Cached input and reasoning output are subsets, not additional amounts. Unreported values remain unknown. Main-chat usage and subsequent tasks are outside these counters.

## Upgrade and recovery

Different marketplaces are different installation sources even when they contain the same plugin name. Copy important text and settings before switching sources, avoid enabling duplicate copies, and do not assume cross-source storage migration. The [upgrade guide](upgrading.md) explains source conflicts.

Open panels do not hot-reload after installation. Save work, normally exit and reopen the desktop host, then open the updated panel in the intended chat.

For ordinary connection failures, use reconnect or context refresh. If the context status shows “Connection closing”, wait briefly and use “Refresh context”. If the panel reports an unconfirmed process exit, copy the original and rewrite, quit the desktop app completely, then relaunch and open the panel in the same Codex chat.

## Public compatibility contract

The v1 user-facing contract is the documented installation path, plugin identifier `research-prompt-preview` and original → review → manual-draft workflow. Tools are `prompt_open_panel`, `prompt_status`, `prompt_refresh_context`, `prompt_enhance` and `prompt_cancel`; use the installed server's schemas.

Internal source layout and fixtures are not a stable programming API. Host interfaces can change independently.

## 中文要点

- 当前正式版为 **v1.2.0**，首先面向 Windows。**目前仅支持 ChatGPT 桌面端的 Codex 本地模式。** Chat、Work 和 Codex 云端会话暂不支持。自动化、包完整性与模拟宿主检查已完成；真实桌面安装、升级和草稿恢复尚未全面验证。
- 需要 Node.js 22+、兼容的本机 Codex CLI 和宿主接口。安装可先完成，增强前需要可用认证与模型权限；预检通过不代表网络或模型调用成功。
- 在解压包根目录运行 `node scripts/install.mjs --check`，已有安装按[升级指南](upgrading.md#简体中文)处理。不同来源可能改变存储范围，先备份，不同时启用重复副本。
- 保留主聊天与持续侧栏方式，自动更新已绑定聊天的近期背景；只增强、不执行原问题，保留原文和撤销，采用后仍由用户手动发送。
- 生成默认限时 **90 秒**。`high`、`xhigh`、`max` 等较高／最高推理档通常更慢、用量更高；日常增强先用 `low`，需要时尝试 `medium`。长原文和较多上下文也可能增加耗时；可精简、拆分或换另一个可用模型，但不能仅凭超时断定原因。
- 诊断只导出允许字段，不复制原文、密钥、代理地址或原始日志。缓存预算不等于总内存上限；npm 启动器有临时 Node 进程开销，尚无峰值及长期内存结论。
- Codex 桌面首次启动异常未由本插件修复，临时处理与证据边界见[故障排查](troubleshooting.md)。
