# Codex Prompt Enhancer

[简体中文](README.zh-CN.md) · [Examples](docs/examples.md) · [Compatibility](docs/compatibility.md) · [Releases](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)

**Rewrite your question with context. Review it before you send.**

Codex Prompt Enhancer is a plugin for supported Codex desktop clients. It provides a persistent in-app panel for turning your original question into an editable draft while you continue working in the main chat. It preserves your original text, offers restore and undo, and adds the result to a draft only when you choose. **You still send the message yourself.**

The first public release is **v1.0.0**, with Windows as the initial desktop support target. Validation uses offline automated tests, package checks and a synthetic-host browser harness; installation of v1.0.0 in a real Codex desktop session has not yet been verified. This is an independent project, not an official OpenAI or Tencent plugin.

<img src="docs/images/panel-en.png" width="420" alt="English prompt enhancer panel showing a synthetic example and manual draft controls">

*The screenshots use synthetic content in the real panel UI. They are interface examples, not evidence of model quality.*

## Install

You need:

- Node.js **22 or newer**, with `node` available on PATH.
- The Codex CLI, with `codex` available on PATH, signed in and able to use an available model.
- A Codex desktop host that supports local plugins, MCP Apps and persistent in-app display. See [compatibility](docs/compatibility.md) for the supported scope.

Run these commands in a terminal:

```powershell
codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

Save any important unsent draft, fully exit and reopen Codex desktop, then ask in your working chat:

> Open the prompt enhancer panel.

The technical plugin identifier remains `research-prompt-preview`; the public marketplace is `codex-prompt-enhancer`. The GitHub installation includes a prebuilt plugin, so **you do not need to run npm install**.

### Install from a Release ZIP

Download the prebuilt plugin ZIP from [Releases](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases), check it against the published SHA-256 file, and extract it into a folder of your choice. Replace the placeholder below with the absolute path to the extracted root containing both `.agents` and `plugin`:

```powershell
codex plugin marketplace add "PATH_TO_EXTRACTED_RELEASE"
codex plugin add research-prompt-preview@codex-prompt-enhancer
```

Then restart the desktop app as above. Node.js and Codex are separate prerequisites and are not included in the ZIP. GitHub's automatically generated **Source code** archives are source snapshots; use the named prebuilt plugin asset for this installation path.

**Upgrading from a private/local marketplace:** copy important original text, rewrites and standing instructions first. Disable the old private-marketplace copy before enabling the public copy. Do not enable both copies together. A changed marketplace can change the host's storage scope, so automatic migration of previous drafts is not guaranteed. Existing open panels also need to be reloaded after an upgrade.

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
