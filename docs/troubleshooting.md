# Troubleshooting startup and enhancement timeouts

[English README](../README.md) · [中文说明](../README.zh-CN.md)

The diagnostic command is included in the **v1.0.1-rc.3 pre-release candidate**. It is not present in the public v1.0.0 package. Running the extracted candidate's diagnostic does not install or replace a plugin. A local diagnostic is evidence about the machine and terminal where it ran; it does not establish what happened on another machine or inside an already-running desktop app.

## 1. Desktop startup: `Connection for host ID local not found`

A dialog headed `A JavaScript error occurred in the main process`, with `getConnection`, `createAppHost`, `IpcMainImpl` and `Session` in the stack, identifies a failure in the desktop host's connection lookup. It does not, by itself, identify the plugin, npm launcher, model or network as the cause. One successful reopen is evidence that the failure can be transient, not proof that its cause has been fixed.

Similar user reports exist in the [official Codex repository](https://github.com/openai/codex/issues/62722), including [the same MSIX version](https://github.com/openai/codex/issues/64186). These reports are corroborating observations, not confirmation that every instance has one cause.

Record the exact desktop version, whether the dialog appeared before a panel was opened, and whether it recurs after an ordinary manual exit and reopen. Preserve drafts before exiting, fully quit the intended desktop instance and wait for it to finish exiting before opening again; avoid repeated rapid relaunches. Do not delete configuration, reinstall the app, disable working plugins or change proxy settings merely to suppress the dialog. The plugin cannot repair the desktop application's main-process host registry. A repeatable host failure needs a sanitized host report, including reproduction steps and the relevant error stack, rather than full chat or authentication logs.

## 2. What an enhancement actually calls

The default enhancement backend launches a **separate local Codex CLI process**. It uses that process's local environment and authentication. It does not borrow the already-running main chat's live model connection, and the main chat's selected model is not automatically the enhancement model.

Enhancement explicitly selects the panel's model or its configured default and uses `--ignore-user-config`, a temporary working directory and restricted tool settings. This isolates the text editor from unrelated user instructions, tools and providers. It also means settings in ordinary CLI user configuration are not automatically inherited by enhancement. Process environment variables are inherited from the plugin server; an already-running server may have different variables from a newly opened terminal.

Consequently, a desktop chat that works after a Clash Verge or system-proxy adjustment does **not** establish that a child Codex CLI uses the same route. The diagnostic reports only whether common proxy environment variables are present. Their absence does not prove no proxy is used, and their presence does not prove the endpoint works. It neither reads desktop proxy settings nor changes a proxy. It does not add or select a third-party model API.

## 3. Run a bounded, redacted local diagnostic

From the extracted repair candidate or its source root:

```powershell
node scripts/diagnose.mjs --json
```

No `npm install` is needed for this command. For a compact human-readable report, omit `--json`. There is no installation step and no application restart. Keep the candidate folder separate from the working installation.

The command uses only CLI version/help/login-status probes. It does not start an app-server, request a model, probe an external network endpoint, read chats, read configuration/authentication files directly, access panel draft storage, register a marketplace or install a plugin. The CLI can perform its normal logs/cache housekeeping; this is **not** a guarantee of zero filesystem writes.

Each subprocess has a maximum five-second response timeout and 128 KiB combined-output limit. The sequence has a 30-second probe budget; stopping an expired subprocess can add up to the existing three-second cleanup window. Probes run serially. No daemon, file watcher, retained cache or retry loop is added. Raw command output is discarded from the report; paths, account names, proxy URLs, API keys and arbitrary model/configuration strings are not exported.

| Report field | What it establishes | What it does not establish |
| --- | --- | --- |
| `environment.launcherKind` | This terminal resolved a native or official npm CLI | That an already-running plugin resolved the same executable |
| `environment.cliVersion` | Recognized version reported by that CLI | Desktop version or model availability |
| `environment.loginStatus` | CLI reports signed in, signed out or unknown | Identity matches the desktop, model permission or a successful network request |
| `environment.prerequisitesPassed` | CLI capabilities passed local checks | Successful enhancement or desktop acceptance |
| `settings.*Present` | Whether a relevant environment override exists | Its content, validity or use by the desktop |
| `executionPolicy` | The enhancer's separate CLI/configuration policy | The panel's selected model or a service-confirmed runtime model |
| `notTested` | Explicit gaps left by this diagnostic | A pass or failure for those gaps |

Exit code 0 means CLI prerequisites passed, 1 means a local check was blocked, and 2 means an invalid argument. An authenticated login or exit code 0 is not a model/network test. No inference tokens are used by this script.

An npm result flags the known public v1.0.0 Windows launch compatibility risk. It is **not a diagnosis of every timeout**. A launch failure, stalled connection, unsupported model, permissions issue, transport retry and slow response require different evidence.

## 4. Interpret an enhancement failure

In the repair candidate, expand the panel model/usage details after a failure and choose **Copy safe diagnostics / 复制脱敏诊断**. Only allowlisted fields are copied; the record lives in the latest in-memory result, not persisted draft history. Copy it before reloading the panel. The bounded generation diagnostic accompanies inference metadata when available. It records the stage (`preparing`, `starting-cli`, `session-started`, `turn-started`, `receiving-output`, `turn-completed` or `reading-output`), elapsed time, launcher kind, event count, whether a retry was observed, and a classified failure. It does not retain the prompt or raw stderr. A stage records the last observed event, not proof that a particular network hop or model completed.

| Observation | Useful next distinction |
| --- | --- |
| Panel response timeout / connection failure | This is the host-to-plugin transport, not proof of a model timeout. The panel attempts to cancel its own request; acknowledgment does not prove process exit |
| No CLI launch / explicit launcher error | Installation, PATH or npm compatibility; do not classify it as a model timeout |
| CLI starts, then network/proxy/TLS evidence | Compare the child CLI environment with the working desktop route; do not disable certificate verification |
| Authentication/model-configuration/model-unavailable evidence | Check CLI login and the panel's selected model/effort; a model appearing in a list is not a completed inference test |
| `turn.failed` | A terminal model/transport error should be reported without waiting for a generic deadline |
| Retry observed before the deadline | The CLI was retrying; this does not identify which proxy or network component failed |
| Timeout with no classified evidence | Cause remains unknown; do not label it a network or context problem solely from elapsed time |
| Generation completed but output processing failed | Schema/output validation, distinct from inability to reach a model |
| `PROCESS_EXIT_UNCONFIRMED` | Save the original, stop repeated attempts and follow the plugin's recovery instructions |

Context refresh and generation are separate operations. A context-refresh failure does not by itself prove the model is unreachable, and a generation timeout does not prove the history was too long. On an independent test desktop, compare a short non-private test question in a new test chat, without optional project context, with the same question after a few completed turns. Preserve the selected model/effort and timing when comparing. A short question that fails identically reduces, but does not eliminate, the case for input size as the cause.

For public v1.0.0, detailed classified diagnostics may not be available. Preserve its exact visible error and approximate wait time; do not change its source to turn a failed release test into an apparent pass.

## 5. A minimal report to share

Share only:

- Windows version and Codex desktop version; public plugin/candidate version being tested.
- Startup dialog timing and whether a normal reopen clears it.
- Whether the main chat responds at the same time, and whether a proxy change affected only the main chat or also enhancement.
- The redacted `diagnose.mjs --json` report, clearly labeled as a terminal check.
- Panel-selected model/effort, exact visible error, approximate elapsed time and safe classified generation metadata if present.
- Short synthetic input versus contextual input outcome. Do not include the real question, chat history, proxy endpoints, credentials, full local paths or complete logs.

A repair candidate is not a formal release. Full acceptance still requires an independent real desktop environment: persistent panel, context refresh, enhancement, exact original restoration, undo, cancellation and adoption as an **unsent** draft. No publication or live-plugin replacement follows automatically from a successful diagnostic.

## 中文操作要点

- 启动弹窗 `Connection for host ID local not found` 指向 Codex 桌面主进程的本地宿主连接查询。截图不能单独证明是插件、npm 或网络导致；重开成功也不等于根因已修复。
- 增强通过独立的本机 Codex CLI 调用，使用它的本地认证环境。主聊天当前模型、已建立的连接或桌面代理设置不会自动变成增强的设置。增强使用面板模型/配置默认值，并保留 `--ignore-user-config` 与工具禁用，避免把原问题当任务执行。
- Clash Verge 调整后主聊天正常、增强仍超时，说明应核对桌面与子进程的连接条件；不能直接认定代理就是原因。不要为了排查取消 TLS 校验、修改代理或接入第三方模型 API。
- 候选包可独立解压后运行 `node scripts/diagnose.mjs --json`，不必安装或替换现用插件。脚本只查 CLI 版本、帮助能力和登录状态，不调用模型、不读聊天/草稿，不输出账号、原文、密钥、代理地址和路径。CLI 自身可能产生正常日志/缓存。
- 单项最长 5 秒、总探测预算 30 秒，结束进程最多另加现有 3 秒窗口；输出最多 128 KiB/项、顺序执行，无新增常驻进程或缓存。内存主要是短时 CLI 进程，npm 路径另有临时 Node 包装层；这不是插件整体峰值内存上限。
- `authenticated` 或退出码 0 只说明本地检查结果，不证明网络、模型权限、真实桌面或朋友电脑已经通过。诊断必须在朋友的电脑运行，且终端环境仍可能与已经打开的插件不同。
- 候选面板失败后可展开模型/用量详情，点击“复制脱敏诊断”；其中不含原文、代理地址或服务原始日志，仅在当前内存记录中保留，刷新面板前复制。
- 提供 Windows/Codex/插件版本、弹窗时机、主聊天是否正常、超时等待时间、面板模型及脱敏诊断即可。不要提供真实问题、完整聊天日志、代理链接、认证文件或密钥。候选版仍须独立真实桌面验收，不能凭诊断成功直接发布。
