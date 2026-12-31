# Changelog

## 1.2.0 — 2026-12-31

- Add **Keep term**, a two-entry History preview with reversible text restoration, and shortcuts for panel sections.
- Add model search, arrow-key navigation and Escape to dismiss. Selecting a model leaves previous usage evidence intact.
- Keep the editor tab animation and in-button progress bars. Add context review prompts, clearer cancellation and draft feedback, and one-shot copy feedback that follows the system motion preference.
- Bundle 15 selected Kubai icons. Keep existing plugin IDs, storage keys, local Codex context refresh and manual sending.

### 中文

- 新增「保留原词」、历史稿预览与可撤销的文字恢复，以及面板快捷入口。
- 支持搜索模型，用方向键选择、Esc 收起。选择模型不会改写上次调用记录。
- 保留原文与增强稿滑动和按钮内进度条，补充背景变化、取消等待、采用未发送及复制成功反馈，支持系统减少动态效果。
- 内置 15 枚 Kubai 图标。插件标识、存储键、Codex 本地会话自动刷新与手动发送流程保持不变。

## 1.1.1 — 2026-12-19

- Rename the plugin to **ChatGPT Desktop Prompt Enhancer**. The repository, marketplace and plugin identifiers are unchanged.
- Clarify the supported environment in English and Chinese. Only local Codex sessions in the ChatGPT desktop app are supported.
- Keep the same panel interactions, draft storage keys and manual sending behavior. No Work adapter is included.

### 中文

- 插件更名为 **ChatGPT Desktop Prompt Enhancer**，仓库名、插件标识和草稿存储键保持不变。
- 更新中英文介绍、安装与升级说明。目前仅支持 ChatGPT 桌面端的 Codex 本地模式。
- 保留跨轮侧栏、原文恢复、撤销和手动发送流程。此版本不含 Work 实验代码。

## 1.1.0 — 2026-12-15

- Give the editor more space and group auto-enhance and draft diagnostics in Appearance & model.
- Add spring transitions to tabs and expandable sections with reduced-motion support.
- Show in-button progress during generation and adoption. Only successful results fill the bar.
- Preserve manual sending, undo, original text, context refresh and the existing plugin ID.

## 1.0.3 — 2026-12-10

- Track App Server process exit separately from stdio closure. On Windows the process can exit normally before its pipes close, which could still pause the panel after the v1.0.2 fix.
- Wait for the pipes before reusing the reader. If closure takes longer than the wait, keep the previous context and let refresh recover as soon as the connection closes. Process-tree termination failures still show recovery instructions.
- Cover delayed close, queue recovery and model discovery with regression tests.

## 1.0.2 — 2026-12-09

- Allow the local Codex App Server to close normally after context reads and model discovery. This fixes a Windows race that could mark a clean exit as unconfirmed and block later refreshes.
- Use a short shutdown grace period before checking forced cleanup. If process exit is still unconfirmed, the panel preserves the original and rewrite and shows the full desktop restart steps in both interface languages.
- Cover consecutive context reads, the case where reopening reuses an unavailable background service, and recovery after service replacement.

Offline Windows and Ubuntu tests, package checks and simulated panel checks validate this fix. The [desktop checklist](docs/desktop-acceptance.md) covers the remaining host-specific verification.

## 1.0.1 — 2026-12-04

- Fix Windows Codex launcher selection for native executables and the official npm `@openai/codex` entry. Launch without interpreting command-shell shims, and reject invalid explicit overrides.
- Add installation preflight for required CLI capabilities, package integrity and source conflicts. Authentication and model access remain distinct from installation readiness.
- Classify CLI, authentication, model, quota, proxy/TLS and network failure signals. Report terminal CLI failures promptly and distinguish generation timeout from panel transport timeout.
- Add bounded, redacted environment diagnostics and safe diagnostic copying in the panel. No raw questions, credentials, proxy values or service logs are included.
- Separate the next selected model from a previous request's model evidence. Retain exact model IDs and distinguish requested, CLI-reported and service-returned information. Preserve historical usage after model/effort changes.
- Keep manual context refresh clickable during a focus-triggered automatic refresh, then perform the forced read after the background check.
- Show failed/cancelled status explicitly. Preserve the persistent panel, automatic context refresh, exact-original recovery, undo and manual draft adoption.
- Document installation, upgrades, recovery and the latency tradeoffs of reasoning effort and longer inputs. No additional model request, third-party model API or permanent service is introduced.

**Validation:** offline automated tests, generated-package checks, packaged MCP smoke and synthetic-host browser checks completed. They use synthetic data and do not establish comprehensive real-desktop installation, upgrade or draft-restoration compatibility. See [validation results](docs/compatibility.md#validation-results).

**Known limitations:** the Codex desktop main-process startup exception is not fixed by this plugin. A timeout can have several causes; diagnostics provide evidence rather than a universal diagnosis. The default generation deadline remains 90 seconds. See [troubleshooting](docs/troubleshooting.md).

## 1.0.0 — 2026-12-03

First public release.

- Persistent in-app rewriting panel for compatible Codex desktop hosts, initially targeting Windows.
- Editable original and rewrite views, comparison, exact-source recovery and undo.
- Explicitly bound local chat context, standing instructions, supplemental context and review after background changes.
- Manual draft adoption with `send:false`; enhancement does not execute the original question.
- Chinese/English interface and light/dark/system themes. Rewrite language follows the original.
- Model selection, evidence-labelled model information and returned token usage.
- Bounded caches, queues and retained history; cancellation and recovery controls.
- Prebuilt release packaging, bilingual documentation, offline tests and MIT licensing.

Inspired by WorkBuddy's prompt-enhancement feature. The first public release used the name **Codex Prompt Enhancer**. The technical plugin identifier is `research-prompt-preview`. Source changes can affect host-local storage scope, so back up important text before switching installation sources.
