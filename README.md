# Codex Prompt Enhancer

[简体中文](README.zh-CN.md) · [Examples](docs/examples.md) · [Compatibility](docs/compatibility.md) · [Releases](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)

**Rewrite your question with context. Review it before you send.**

Codex Prompt Enhancer is a plugin for supported Codex desktop clients. It provides a persistent in-app panel for turning your original question into an editable draft while you continue working in the main chat. It preserves your original text, offers restore and undo, and adds the result to a draft only when you choose. **You still send the message yourself.**

The latest stable release is **v1.0.0**, with Windows as the initial desktop support target. Offline, package and synthetic-host checks passed; external Windows testing has since reported a startup dialog and enhancement timeouts. Full real-desktop acceptance is not complete. Read the first-use checks and known issues below; this release is not verified to work immediately on every computer. This is an independent project, not an official OpenAI or Tencent plugin.

**Opt-in testing:** [v1.0.1-rc.3 Pre-release](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.0.1-rc.3) includes Windows npm launch fixes, preflight, diagnostics and clearer model evidence. Independent real-desktop acceptance is pending. Read the [new-install / existing-version guide](docs/testing-rc3.md#english) before testing. The commands below remain pinned to stable v1.0.0; main keeps stable runtime code.

<img src="docs/images/panel-en.png" width="420" alt="English prompt enhancer panel showing a synthetic example and manual draft controls">

*The screenshots use synthetic content in the real panel UI. They are interface examples, not evidence of model quality.*

## Install

You need:

- Node.js **22 or newer**, with `node` available on PATH.
- A compatible Codex CLI that the plugin process can find and launch. Generation also requires authentication in that CLI environment, an accessible model and network connectivity. Registering the plugin does not establish model access.
- A Codex desktop host that supports local plugins, MCP Apps and persistent in-app display. See [compatibility](docs/compatibility.md) for the supported scope.

### Before first use

The plugin ZIP does not bundle Node.js or Codex CLI, and does not automatically install the CLI, sign in or repair proxy settings. An existing usable CLI and authentication can be reused; a second installation or sign-in is not required. Reusing a desktop-bundled runtime depends on finding a compatible launch entry. A working main desktop chat alone does not establish this.

Check in a terminal:

```powershell
node --version
codex --version
codex login status
```

- If `node` is missing or older than 22, prepare [Node.js](https://nodejs.org/en/download).
- If `codex` is missing, follow the [official Codex CLI installation instructions](https://learn.chatgpt.com/docs/codex/cli). Installing the desktop does not guarantee that every terminal or plugin process can resolve `codex`.
- If the CLI explicitly reports that it is signed out, run `codex login` and complete the official authentication yourself, then check `codex login status` again. Do not repeat sign-in when valid authentication already exists. See [official authentication guidance](https://learn.chatgpt.com/docs/auth); do not share authentication files, one-time codes or keys.
- A successful login-status check only establishes readable CLI authentication state. It does not test model permissions, quota, a real network request or the desktop panel. A terminal may have different environment variables from an already-running plugin process.

**Known Windows npm limitation:** v1.0.0's background launch method has a compatibility problem with npm installations exposed only through `codex.cmd`. Successful `codex --version` in PowerShell is not proof that the plugin can launch the same command. Repeated installation or generation attempts are not a diagnosis; the repair is available in the v1.0.1-rc.3 Pre-release for independent testing. The basic checks above do not remove this limitation.

On its initial connection, v1.0.0 runs `codex login status`. A missing CLI or a signed-out result normally makes the panel report that the service is unavailable/disconnected and disables **Generate rewrite**, rather than starting a generation timeout. A successful status is cached, however, so later authentication expiry can surface only during generation. Reconnects, model requests or result processing can also end in a generic timeout. Timeout alone does not identify a missing installation or authentication, and does not rule out plugin compatibility defects.

Enhancement runs a separate local CLI process instead of borrowing the main chat's existing model connection. It selects the panel model and uses `--ignore-user-config`; network/provider settings in the ordinary user `config.toml` may therefore differ. A repaired main-chat proxy path does not prove the enhancement route works. See [official parameter and authentication behavior](https://learn.chatgpt.com/docs/non-interactive-mode).

**Version boundary:** environment preflight, the Windows npm fix and detailed safe diagnostics are in the v1.0.1-rc.3 Pre-release. Public v1.0.0 does not include `scripts/preflight.mjs` or `scripts/diagnose.mjs`, nor a complete first-use setup wizard. This update documents existing behavior; it does not repair the published runtime.

### Install the plugin

Run these commands in a terminal:

```powershell
codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.0.0
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

Save important unsent drafts, normally quit the intended Codex desktop instance, wait for it to finish exiting, and then reopen it. Avoid rapid repeated relaunches. Then ask in your working chat:

> Open the prompt enhancer panel.

The technical plugin identifier remains `research-prompt-preview`; the public marketplace is `codex-prompt-enhancer`. The GitHub installation includes a prebuilt plugin, so **you do not need to run npm install**.

### Install from a Release ZIP

This section describes v1.0.0. To test rc.3, follow the [RC installation guide](docs/testing-rc3.md#english), including preflight and existing-source checks.

Download the prebuilt plugin ZIP from [Releases](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases), check it against the published SHA-256 file, and extract it into a folder of your choice. Replace the placeholder below with the absolute path to the extracted root containing both `.agents` and `plugin`:

```powershell
codex plugin marketplace add "PATH_TO_EXTRACTED_RELEASE"
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

Then restart the desktop app as above. Node.js and Codex are separate prerequisites and are not included in the ZIP. GitHub's automatically generated **Source code** archives are source snapshots; use the named prebuilt plugin asset for this installation path.

### Upgrade an existing installation

You normally do not need to uninstall the plugin first. Read the [upgrade guide](docs/upgrading.md#english) before changing a pinned Git tag, a ZIP path or a private source. It covers backups, source conflicts and unverified draft migration. **v1.0.0 remains stable Latest; v1.0.1-rc.3 is a testing Pre-release, not stable v1.0.1.**

**Upgrading from a private/local marketplace:** copy important original text, rewrites and standing instructions first. Disable the old private-marketplace copy before enabling the public copy. Do not enable both copies together. A changed marketplace can change the host's storage scope, so automatic migration of previous drafts is not guaranteed. Existing open panels also need to be reloaded after an upgrade.

## Windows startup error dialog

Some users may see `A JavaScript error occurred in the main process` with `Connection for host ID local not found` and a stack containing `getConnection` and `createAppHost`. A second launch works for some users; persistent failures have also been reported.

The exception is raised while the Codex desktop main process looks up a local host connection; it is not a message generated by this plugin. Appearing after installation does not prove the plugin caused it. Whether plugin/view restoration or additional processes indirectly affect startup timing still needs controlled verification. The dialog alone also does not establish a shared cause with enhancement timeouts.

Related issues and discussion:

- [openai/codex #62722: the exception after quick relaunch](https://github.com/openai/codex/issues/62722).
- [#64186: chat stalls and relaunch exception, including package 26.1120.6357.0](https://github.com/openai/codex/issues/64186).
- [#62918: new chats cannot send and the first relaunch fails](https://github.com/openai/codex/issues/62918).

**As of 2026-12-04, no maintainer-confirmed fixed version or officially supported general workaround was found in these issues and discussions.** User suggestions in the official repository are not official fixes. This project does not claim to fix the desktop main-process exception.

One temporary measure to try: save drafts, normally quit the intended desktop instance, wait for that instance and its exiting helpers to finish naturally, then reopen. See a [user's successful comparison](https://github.com/openai/codex/issues/62722#issuecomment-7054637686); [another report says waiting is not reliable](https://github.com/openai/codex/issues/62722#issuecomment-7195863383), so it is not a guarantee. Do not delete authentication/chat state, clear caches or force-stop every Codex/CLI task to suppress this dialog.

If it persists, record the desktop version, exit/reopen times, whether the error precedes the panel, and the second-launch result. Separately record the model, elapsed time and exact error for enhancement failures. Do not submit full chats, authentication files, proxy-subscription URLs or keys. Waiting before relaunch or fixing the main chat's proxy does not establish successful enhancement.

## Use it

1. Keep working in the main chat and open the panel once.
2. Enter your next question in **Original**. Add standing instructions or extra context when useful.
3. Choose **Generate rewrite** and inspect the result. You can edit it, compare changes, restore the original or undo.
4. If the context changes, regenerate or explicitly review the existing draft.
5. Choose **Use as draft**, check the active chat, and **send manually**.

The enhancement stage rewrites the question; it does not carry out the task described in it. Adopting a rewrite uses `send:false`. The host's draft API targets the currently active chat, so check that chat before sending.

The panel requests persistent display inside the app; its exact placement is controlled by the host. The right-side workflow was used in the private v0.7.1 Windows setup and is retained in this public version. You do not need a separate browser window or a new panel for every turn.

## What it includes

- **Original text and undo:** a rewrite is tied to the exact input used to generate it. Changing the original starts a new question without requiring a reset button.
- **Relevant chat context:** an explicitly linked local Codex chat can refresh recent completed turns while the panel is visible, and before generating or adopting a draft. Unavailable bindings fall back to a clearly labelled snapshot.
- **Standing instructions:** keep chat-specific boundaries separate from changing conversation context.
- **Review tools:** editable rewrites, text comparison, assumptions and local intent-change hints. These hints assist review; they do not determine whether a rewrite is correct.
- **Appearance and language:** light/dark/system themes and English/Chinese interface settings. Rewrites follow the original language; switching the interface does not translate your text or call a model.
- **Model and usage details:** select a model and supported reasoning effort from the available catalog, and inspect the returned model evidence and per-call token usage.

## Examples and screenshots

A rough question can become easier to assess without gaining extra tasks:

> **Original:** Review this workflow against the requirements we agreed on. Don't edit any files.
>
> **Example rewrite:** Please review the current workflow against the requirements already confirmed in this chat. Explain any mismatches you find, and identify any missing information that prevents a conclusion. Do not edit files.

This is an illustrative rewrite, not a benchmark or a promise that every generated version is better. See [more examples](docs/examples.md).

<details>
<summary>Chinese interface and dark comparison view</summary>

<img src="docs/images/panel-zh.png" width="420" alt="Chinese prompt enhancer panel with synthetic text">
<img src="docs/images/panel-dark.png" width="540" alt="Dark theme comparison between an original question and a synthetic rewrite">

</details>

## Data, privacy and model usage

The panel stores drafts and preferences locally in the host's browser storage. Saved draft data can include original text, rewrites, undo history, standing instructions and supplied context. Treat it as sensitive local data; this plugin does not provide an encrypted vault.

**Local UI does not mean offline inference.** Generating a rewrite sends the selected original and relevant context through the configured Codex model service using your signed-in session. No separate third-party API integration is required. Your model service's account, quota and data-handling terms still apply.

Automatic context refresh reads only the explicitly linked local chat's recent completed user messages and assistant replies. It does not read all project chats, tool output or reasoning traces, and it does not continuously rescan project files. Context can be shortened to its budget; inspect the coverage notices when completeness matters.

Model settings apply to the enhancer, not the main chat. A catalog entry or requested model name is not proof of the model that served a request: the panel distinguishes configured, runtime-reported and service-confirmed evidence. Token usage covers enhancer calls only, excluding the main chat and later tasks. Unreported usage is **unknown**, not zero; cancelling cannot refund tokens already used.

See [storage, limits and recovery details](docs/compatibility.md#data-and-resource-boundaries) and [security reporting](SECURITY.md).

## Development

```powershell
npm ci
npm run build
npm test
```

The default tests use offline fixtures and mocks; they do not invoke a real model or consume model tokens. Dependency installation needs registry access. See [CONTRIBUTING.md](CONTRIBUTING.md) for development and review expectations.

## Inspiration and license

The idea was inspired by **WorkBuddy's prompt-enhancement experience**, with a focus on previewing, restoring and manually adopting a draft. [WorkBuddy's official changelog](https://www.codebuddy.cn/docs/workbuddy/Changelog) is linked for attribution. This project is independently maintained and is not affiliated with or endorsed by OpenAI or Tencent.

Released under the [MIT License](LICENSE), copyright THU-ECCG-lab contributors. Third-party components retain their own licenses.
