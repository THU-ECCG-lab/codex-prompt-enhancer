# Compatibility and boundaries

[English README](../README.md) · [中文说明](../README.zh-CN.md)

## Supported environment

The desktop support target is **Windows with a compatible Codex desktop host**. The latest stable release is v1.0.0; this checkout is the **v1.0.1-rc.3 pre-release candidate** distributed for independent testing. The candidate addresses Windows npm launcher handling and adds installation preflight. Stable v1.0.1 remains on hold pending acceptance in an independent real desktop environment. Offline automated tests, packaged-server checks and a synthetic-host browser harness do not establish real desktop installation or operation. The persistent right-side workflow was previously used in the private v0.7.1 Windows version.

Required components:

- Node.js 22 or newer, available as `node`.
- An available Codex CLI. Installation itself does not require model login; generating a rewrite requires a signed-in session and access to a supported enhancement model.
- Host support for local plugin marketplaces, MCP Apps, the relevant in-app display and draft interfaces, and local chat reading when automatic context refresh is used.

The terminal commands `codex plugin marketplace` and `codex plugin add` must be available. A Node.js installation alone does not supply those host capabilities.

| Surface | Public v1 scope |
| --- | --- |
| Compatible Windows Codex desktop | Initial support target; candidate real desktop acceptance has not been completed |
| Isolated browser with a synthetic host | Automated UI and interaction validation; not a substitute for every real-host check |
| macOS or Linux Codex desktop | Not validated by this release |
| Codex CLI without a graphical host | Backend/development use; does not provide the persistent graphical panel by itself |
| Ordinary ChatGPT web/mobile or another MCP client | No compatibility guarantee; required local chat and draft capabilities may be absent |

The panel requests persistent in-app display. The host decides its exact placement, size and lifecycle. A right-side panel was used in the private v0.7.1 development desktop setup; this is not a promise that every host places it on the right, or proof of a real-host v1.0.0 installation.

## Candidate validation

Current rc.3 passed 231 offline tests (229 passed, 2 POSIX-only skipped), 12 isolated synthetic-host browser checks and packaged offline MCP smoke. Model display was visually inspected in Chinese and English, including changing the next model while retaining earlier evidence and tokens. No real model calls or chat reads/sends were made. Independent real desktop installation, upgrade and draft restoration remain unverified.

This update adds no dependency, persistent process or model request. The bundled panel is 3,110 bytes larger than rc.2; this is a file-size comparison, not a RAM measurement. Storage keys and schema are unchanged. See the [upgrade guide](upgrading.md).

### Earlier rc.2 validation

The following rc.2 results were verified locally on Windows with Node.js 26.3.1. GitHub CI and independent real desktop acceptance were not run. No real model, chat read or chat send was used.

| rc.2 check | Observed result | Boundary |
| --- | --- | --- |
| Build and generated package inventory | Passed; 103 runtime content files | No installation into the working desktop |
| Full offline suite | 225 tests: 223 passed, 2 POSIX-only skipped, 0 failed | Includes retry versus terminal failure, final-error priority, diagnostic privacy and panel request cancellation |
| Synthetic-host browser | 11 checks passed in an isolated headless Chrome instance | Includes actual UI state to safe diagnostic copy, exact original restore, undo, cross-turn context and unsent adoption; not real Codex desktop |
| Packaged MCP server smoke | Passed for 1.0.1-rc.2 | No model calls or real chats |
| Initial browser attempt | Not run: expected Playwright browser binary was absent | Recovered using already-installed Chrome; no browser download or personal profile used |
| Independent real desktop and friend's runtime cause | Not verified | Publication remains on hold |

The rc.2 changes add classified failure diagnostics, panel-transport cancellation and an explicit read-only diagnostic command. See [Troubleshooting](troubleshooting.md) for the host startup exception and the independent CLI/network boundary. Earlier rc.1 evidence below is historical and is not relabelled as rc.2 installation acceptance.

### Earlier rc.1 validation

The following results are from **local Windows validation of v1.0.1-rc.1**. They are not GitHub CI results or evidence of a real desktop installation. GitHub CI was **not rerun** for this candidate.

| Check | Observed result | Boundary |
| --- | --- | --- |
| Build | Passed | Generates the candidate runtime; does not install it in a desktop |
| Isolated CLI installation | Native and npm routes installed and enabled v1.0.1-rc.1; installed-cache smoke passed | Separate empty configuration homes; `--check` preserved configuration and left zero installed plugins before installation; no desktop UI was used |
| `node --test` | 196 tests: 194 passed, 2 POSIX-only skipped, 0 failed | Offline test suite on Windows; skipped tests are not passes |
| Packaged-plugin smoke | Passed for 1.0.1-rc.1 | Offline server/package fixture, not real desktop use |
| Synthetic-host browser suite | 10 checks passed | Restore/undo, IME, context-change review, `send:false`, service-restart recovery, themes/narrow layout and long-input safeguards; simulated host and model |
| Official npm Codex 0.173.0 | Environment preflight passed; npm-only PATH launch passed | Signed out; model access and desktop host remained untested |
| Native Codex 0.171.0-alpha.13.2 | Environment preflight passed | Signed out; model access and desktop host remained untested |
| Independent real desktop acceptance | Not completed | Publication of the fix remains on hold |

These checks made **zero real model calls and zero real chat reads/writes**. CLI version/help/login-status and plugin-inventory probes are distinct from reading chat contents or running inference. A preflight login warning is compatible with `canInstall: true`: it means installation prerequisites passed, not that generation will work before sign-in. The single idle process-memory observation is described [below](#data-and-resource-boundaries); it is not a desktop memory benchmark.

## Installation preflight

Run from the candidate root after its prebuilt plugin has been generated, or from the extracted candidate package. The prebuilt candidate ZIP includes the preflight dependencies and does not require `npm install`:

```powershell
node scripts/install.mjs --check
node scripts/install.mjs --check --json
```

These are alternative human-readable and JSON invocations; running both is not required. `--check` inspects the environment, verifies the bundled file inventory and detects conflicting plugin sources. It does not register a marketplace, install a plugin, run model inference or start an app-server service. Its Codex probes use version/help, login status and plugin/marketplace listing commands; Codex itself may perform its normal CLI housekeeping.

For environment checks without package/install-conflict checks, use `node scripts/preflight.mjs --json` (`--check` is also accepted). Neither command is a desktop acceptance test.

The environment report includes `schemaVersion: 1`, `checkOnly: true`, `nodeVersion`, `launcherKind`, `cliVersion`, `canInstall`, `login.status` (`authenticated`, `not-authenticated` or `unknown`), `modelAccess: 'not-tested'`, `desktopHost: 'not-tested'` and individual `checks`. The installer JSON normally contains that report under `report` and an `outcome` of `checked`, `blocked`, `installed` or `already-installed`. Its `installation.marketplaceAdded` and `installation.pluginInstalled` are both false during `--check`. An exception, including an invalid package, can instead return `outcome: 'error'` with an `error` object and no environment report.

Exit code **0** means the check or requested installation succeeded; **1** means a blocking requirement, package/conflict check or operation failed; **2** means an unknown argument. Installation does not require model login, so exit code 0 alone does not mean authentication or inference has been tested. Read the report instead of relying only on the exit code.

To install, run `node scripts/install.mjs` only after preflight passes and an independent real desktop environment has been established. All installation checks run before registration/install operations. Copy no private configuration, auth file, chat history or browser storage into a public package. Never disable the working private plugin merely to clear a candidate preflight conflict.

### Codex launcher selection

The candidate supports a native Codex executable or the verified official npm `@openai/codex` package's declared `bin/codex.js`. On Windows, npm shims are resolved to that entry and run with the current Node executable, with `shell:false`. The resolver does not execute or interpret `.cmd`, `.bat` or `.ps1` contents and does not bypass the official JavaScript launcher's platform-selection behavior.

If necessary, set `PROMPT_CODEX_BIN` to the absolute path of a native executable or the official `bin/codex.js`. It must identify one file, without command arguments. An invalid explicit override fails rather than selecting another Codex installation. Automatic resolution uses bounded PATH metadata reads and does not search the project working directory for a package.

This fixes launch selection; it does not prove that a given Codex version, account or desktop host supports the required interfaces. Preflight checks relevant CLI capabilities but never sends a model request.

Observed candidate launcher validation used the actual official npm Codex **0.173.0**, with PATH restricted to the npm shim directory, Node and Windows system directories. No native Codex executable was on PATH, and `PROMPT_CODEX_BIN` was unset. The resolver selected `kind: npm` and successfully ran `--version`; the required exec/plugin/app-server flag checks passed. This verifies that launcher path and CLI capability discovery, not authentication, inference, context synchronization or real desktop operation.

### Independent desktop acceptance

A terminal `CODEX_HOME` override or `--profile` configuration layer is not evidence that the desktop app's browser storage or existing drafts are isolated. The installer inherits `CODEX_HOME`; it does not create an independent desktop environment. The plugin's context reader also inherits the server environment, so a test CLI home must correspond to the test desktop's actual chat storage for context synchronization to be meaningful.

Independent real-desktop acceptance has not been completed. The rc.3 Pre-release is available for external testing; installation into the working private-plugin environment was not performed during publication, and stable v1.0.1 promotion remains deferred. Follow the [desktop acceptance checklist](desktop-acceptance.md) only after establishing independence. A renamed plugin, new chat, mock host or separate CLI alone does not satisfy that condition.

## Context and draft targeting

Automatic context refresh requires an explicitly verified local Codex chat binding. While visible, the panel checks recent completed turns at approximately ten-second intervals, and checks again before generating or adopting a rewrite.

It reads recent user text and assistant final replies from that binding, not tool output, reasoning traces, other chats or an unlimited project history. The current implementation retains at most five recent completed turns, subject to text budgets. Long text can be shortened with a coverage notice. Project context is supplied as a relevant snapshot and is not continuously reread from disk.

Without a reliable binding, the panel uses a snapshot and labels it accordingly. A context refresh does not itself call the enhancement model. An interface-language switch does not trigger generation or a context read.

The host's draft interface targets the **currently active chat** and does not let this plugin specify an arbitrary target chat ID. Use the panel associated with your working chat and inspect the target before manually sending. Adoption always requests `send:false`.

## Data and resource boundaries

The rc.2 diagnostic fields are a small fixed record attached to the latest call, with no new history or persistent diagnostic cache. Raw CLI output remains bounded; safe copies use an allowlist. The explicit diagnostic command runs finite probes (30-second probe budget plus cleanup, at most 128 KiB retained output per probe) and adds no watcher or permanent process. These are code limits, not measured peak RAM; the pre-existing Codex child processes still dominate potential transient cost.

- Host-local storage can contain original text, rewrites, undo history, standing instructions, supplemental context and model-usage metadata. Preferences are stored separately. The plugin does not encrypt that storage.
- Each enhancement sends the selected text and relevant context to the configured model service through Codex. Local rendering and local storage do not make inference offline.
- Temporary files are used for the enhancement instruction/schema and returned output. Cleanup follows the subprocess lifecycle. If the process exit cannot be confirmed, temporary output may remain for that failure; the panel pauses new related requests and asks you to save your text and reload.
- Result and context caches, queues, retained drafts and undo history have explicit bounds. These are bounds on selected data structures, not a cap on the whole desktop app's process memory.
- Current serialized result/context cache budgets are 4 MiB/2 MiB, with separate entry limits. JavaScript string/object overhead, runtime libraries, browser rendering and Codex subprocesses are additional memory costs.
- The candidate's npm path preserves the official JavaScript launcher's selection behavior. The tradeoff is a temporary Node wrapper for the lifetime of a Codex command, including model or context-reader calls. In one isolated Windows sample of an idle app-server, with no requests sent, the wrapper had a **65,970,176-byte working set (about 62.9 MiB)** and **24,752,128 private bytes (about 23.6 MiB)** approximately 1.5 seconds after startup. These are different memory metrics and must not be added together. They describe the wrapper only, not the Codex native process, plugin server, desktop host or total plugin RAM, and are not a measured incremental difference against a native-launch baseline.
- After closing that isolated app-server through the lifecycle handler, the wrapper, native Codex process and console helper were all observed to exit. This is one cleanup observation, not a long-running leak test. There is only a single idle sample: peak usage, overlapping calls and long-term behavior have not been benchmarked. The resolver adds no permanent service, watcher or cache; preserving the official npm entry incurs temporary process memory rather than bypassing its launch behavior.
- Repeated identical requests may reuse a valid result. “No new model call” for a cache hit does not erase the cost of the original generation.
- Inputs or saved records exceeding a limit are reported rather than silently shortened as user drafts. Copy important text before closing if the panel reports it cannot save.
- No telemetry or performance measurement should be interpreted as proof that all future model responses are correct, all resources are released immediately, or long-running memory growth is impossible.

## Models and usage

Enhancement starts a separate local `codex exec` process with an explicit `--model` and `--ignore-user-config`; it inherits environment variables and that CLI environment’s authentication, but does not automatically reuse the active desktop chat’s model, provider configuration or every desktop proxy setting. Model discovery currently uses a separately started app-server with the ordinary configuration path and requests the OpenAI model directory; a listed model is not proof that the isolated generation path has identical connectivity. Configuration isolation remains in place so user tool/MCP/instruction settings are not silently enabled in the editor.

Model availability is determined by the signed-in Codex environment. A listed model is not evidence that every model/effort combination has been tested. The selected enhancer model is separate from the main chat's model.

The UI separately shows the next request model and the model requested for the displayed record. A readable name is presentation only; exact model IDs remain visible in details and request arguments do not change. “CLI reported” is weaker evidence than the “Service returned” model field. A successful rewrite or token count does not fill in a missing service model ID. Changing model or effort keeps previous usage labelled as historical.

Usage is taken from the enhancement result. Input and output form the total; cached-input and reasoning-output breakdowns are subsets, not extra amounts to add again. Unknown usage stays unknown. Saved usage shown after reopening is historical data, not a new call. Costs of the main chat and later work are outside these counters.

## Upgrade and recovery

A private marketplace and the public `codex-prompt-enhancer` marketplace are different installation sources. The internal plugin identifier is retained, but host storage origin/scope can still differ. Before moving to the public distribution, copy original text, candidate drafts and standing instructions you want to keep. Disable the old copy and avoid enabling two copies together.

Existing open panels do not hot-reload after an installation upgrade. Save your work, fully exit and reopen the desktop host, then open the new panel once in the working chat.

For an ordinary connection failure, try the panel's reconnect/context refresh controls. If the panel specifically reports that a subprocess exit could not be confirmed, ordinary retry does not clear that condition: save or copy your draft, then reload the plugin as instructed. Do not start repeated attempts to bypass that stop condition.

## Public compatibility contract

For the v1 release line, the documented installation path, the `research-prompt-preview` plugin identifier and the original → review → manual-draft workflow form the user-facing compatibility contract. The exposed tools are `prompt_open_panel`, `prompt_status`, `prompt_refresh_context`, `prompt_enhance` and `prompt_cancel`; callers should follow the schemas provided by the installed server.

Internal source layout, test fixtures and build artifacts are not a separate stable programming API. Codex host interfaces are external dependencies and can change independently. Releases should document supported-host changes and any required migration instead of silently treating an untested host as supported.

## 中文要点

- 最新正式版仍为 v1.0.0；当前 v1.0.1-rc.3 是供独立测试的 GitHub 预发布候选版，保留 Windows npm 启动与安装预检修复，并补充失败分类、面板通信取消和脱敏诊断。首次启动宿主异常未宣称修复，朋友的具体超时原因仍待其本机诊断。首发支持目标仍是兼容的 Windows Codex 桌面环境；真实独立桌面验收未完成，正式发布暂缓。旧私有 v0.7.1 右侧使用方式保留，不承诺其他平台或宿主可用。
- 本地 Windows 已完成构建、离线包冒烟检查、10 项模拟宿主浏览器检查；`node --test` 共 196 项，194 通过、2 项 POSIX 专用跳过、0 失败。实际模型调用和聊天读写均为 0，这次未重跑 GitHub CI，不等于真实桌面验收。
- 候选包先运行 `node scripts/install.mjs --check`，需要 JSON 可加 `--json`；预构建 ZIP 不需 `npm install`。预检不安装、不注册、不调用模型；返回成功不代表已登录或通过真实桌面验收。安装本身不要求模型登录，生成增强稿才需要。没有独立环境时不动现有插件与草稿。
- 仅设置 `CODEX_HOME` 或使用配置 profile 不足以证明桌面存储隔离。真实官方 npm Codex 0.173.0 在 PATH 无原生 Codex、无手工入口覆盖时已通过启动与所需 CLI 参数检查；这不是模型调用或桌面验收。
- npm 路径保留官方 JS 启动逻辑，代价是调用期间增加 Node 包装进程。一次无请求的隔离 app-server 在启动约 1.5 秒后，该包装进程工作集约 62.9 MiB、私有字节约 23.6 MiB；两者不可相加，也不代表整个插件 RAM。关闭后观察到包装进程、Codex 本体与控制台辅助进程退出。只有这次空闲单点采样，尚未做峰值、并发重叠或长期基准，没有新增常驻服务。
- 自动背景更新须明确绑定本机聊天，只覆盖近期已完成轮次；缺少绑定时是快照模式。
- 原文、候选、历史和背景可能保存在宿主本地存储中；生成时所选内容仍会发送给配置的模型服务。
- 采用只加入当前活动聊天草稿，不自动发送，发送前请核对目标聊天。
- 资源预算不是整个桌面应用的RAM上限。退出无法确认的异常可能保留临时输出，应先保存文本再重载。
- 从旧私有marketplace迁移时先备份文本，不同时启用两份；不能保证旧本地草稿自动迁移。
