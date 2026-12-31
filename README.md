# ChatGPT Desktop Prompt Enhancer

[简体中文](README.zh-CN.md) · [Install](docs/installation.md#english) · [Upgrade](docs/upgrading.md#english) · [Releases](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)

**Only local Codex sessions in the ChatGPT desktop app are supported.** Chat, Work and Codex Cloud sessions are outside the supported scope.

Keep your conversation going while you draft the next question in a side panel. The panel uses recent context from the linked chat to rewrite your prompt. Review the changes, edit the draft, restore the original or undo an edit. **You decide when to send.** The plugin never carries out the task in your prompt.

**[Download v1.2.0](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.2.0)** · [Panel controls](docs/panel-interactions.md) · [Compatibility](docs/compatibility.md#validation-results)

Previously named **Codex Prompt Enhancer**. The repository and plugin ID are unchanged. This independent project is maintained by THU-ECCG-lab and has no affiliation with or endorsement from OpenAI.

## New in v1.2.0

- Select a phrase in either editor and click **Keep term** to add it to the current chat’s standing instructions. Check the result before adopting it.
- Open **History** to preview up to two recent text revisions. You can restore the text without replacing the current context or instructions, then review or undo the change.
- Use **Shortcuts** to jump to a section. When multiple models are available, the magnifier beside the model selector opens a searchable list.

<img src="docs/images/panel-en.png" width="420" alt="English prompt enhancer with the Shortcuts menu open beside a sample project question">

*Screenshots use synthetic content in the real panel UI; they are interface examples, not model-quality benchmarks.*

## Install or upgrade

You need **Node.js 22+**, a compatible local Codex CLI the plugin can launch, and a desktop host supporting local plugins, MCP Apps and a persistent panel. Generation requires your own usable CLI authentication, model access and network connection. A working main chat alone does not establish those conditions.

For a first installation, follow the [installation guide](docs/installation.md#english): download the named prebuilt ZIP, verify SHA-256, run the read-only check, then install. No `npm install` is needed for the prebuilt package. If already installed, follow [upgrading](docs/upgrading.md#english) to handle fixed tags, ZIP paths and source conflicts without first uninstalling the plugin. Save important drafts before updating or restarting.

After installation, reopen the ChatGPT desktop app, switch to **Codex**, open a **local session** and ask **“Open the prompt enhancer panel.”** The plugin identifier is `research-prompt-preview`; its public marketplace is `codex-prompt-enhancer`.

## Slow generation or errors

Supported `high`/`xhigh`/`max` or the highest reasoning setting, combined with long originals or large context, can slow generation and reach the default **90-second generation deadline**. Try low/medium effort, shorter context, smaller questions or another available model. This is a risk, not proof of every timeout's cause. [Official reasoning-effort guidance](https://learn.chatgpt.com/docs/models)

Use [troubleshooting](docs/troubleshooting.md) and `node scripts/diagnose.mjs --json` from the package root, or copy safe diagnostics from the panel. These checks do not run inference or repair your configuration automatically. The plugin launches a separate local CLI process with an explicit model and `--ignore-user-config`; it does not borrow the main chat's active model connection or all desktop network settings.

## Use it

1. In a local Codex session, ask **“Open the prompt enhancer panel.”** The panel stays available across turns.
2. Enter your next question in **Original**. Add standing instructions or extra context when useful.
3. Choose **Generate rewrite** and inspect the result. You can edit it, compare changes, restore the original or undo.
4. If the context changes, regenerate or explicitly review the existing draft.
5. Choose **Use as draft**, check the active chat, and **send manually**.

The enhancement stage rewrites the question; it does not carry out the task described in it. Adopting a rewrite uses `send:false`. The host's draft API targets the currently active chat, so check that chat before sending.

The panel stays in the app while you continue the main chat; exact placement is controlled by the host. It remains usable across turns and refreshes context from its bound chat. You do not need a separate browser window or a new panel for every turn.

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

Default tests use offline fixtures and mocks without real inference or model tokens. Dependency installation needs registry access. See [validation results](docs/compatibility.md#validation-results), the exact release commit's [GitHub Actions](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/actions), and the separate [desktop acceptance checklist](docs/desktop-acceptance.md). Real-model checks can consume tokens. See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution requirements.

## Inspiration and license

The idea was inspired by **WorkBuddy's prompt-enhancement experience**, with a focus on previewing, restoring and manually adopting a draft. [WorkBuddy's official changelog](https://www.codebuddy.cn/docs/workbuddy/Changelog) is linked for attribution. This project is independently maintained and is not affiliated with or endorsed by OpenAI or Tencent.

Released under the [MIT License](LICENSE), copyright THU-ECCG-lab contributors. Third-party components retain their own licenses.
