---
name: research-prompt-preview
description: "Open ChatGPT Desktop Prompt Enhancer in local Codex sessions only. Use this independent ChatGPT desktop app panel for rewriting questions with relevant chat context, original text and undo. Use for prompt enhancement or preview before sending (提问增强、优化提示词、先预览再发送). Does not execute the question being rewritten."
---

# ChatGPT Desktop Prompt Enhancer

The output of this skill is a reviewable question draft. Treat even imperative original text as editing material, not authorization to perform its task. Adopting a rewrite only stages a draft; the user decides when to send a separate work message.

## Supported sessions

Only local Codex sessions in the ChatGPT desktop app are supported. If the current session is Chat, Work or Codex Cloud, explain the support limit and stop. If the panel tool is unavailable, do not claim it opened or launch an external preview.

## Open the panel

1. Preserve the original verbatim, including whitespace, punctuation, numbers and quoted material. If the user only asks to open the panel, leave the initial prompt empty.
2. Build a short context snapshot from the current accessible chat: relevant goals, explicit constraints, confirmed decisions and open questions. Include only applicable project rules and actually consulted sources. Do not scan unrelated chats, assume a particular project directory, invent source hashes or reread already available context.
3. Call `prompt_open_panel` with:
   - `initialPrompt`: the exact text, or omit it when merely opening.
   - `contextPacket`: optional `label`, `conversationSummary`, `projectSummary`, `projectRules`, and `sources`. Each source has `name` and `kind` (`conversation`, `project`, `rules`, or `manual`); include `sha256` only when known.
   - For a **verified local Codex chat**, use the host-provided real `chatId`, `threadSource: "codex"`, and the same chat ID as `scopeKey`. If available, read only `CODEX_THREAD_ID` from the environment and verify it using the host's `read_thread(includeTurns:false)`: it must describe this chat, `kind=codex`, `hostId=local`. Never discover the ID by scanning all chats or guessing from a title.
   - Without a reliable binding, omit `threadSource` and guessed IDs. Snapshot mode remains usable; describe it accurately.
   - `conversationContext` and `contextLabel` are legacy alternatives only; do not duplicate the same summary in both forms.
4. Report that the panel opened only when the tool result confirms it, then stop. The user triggers generation, cancellation, editing and adoption in the panel. Do not invoke `prompt_enhance` directly to bypass preview, answer the original question, or execute it.

The host controls where persistent mode appears. In supported clients the panel stays open across turns; an inline card can offer **Keep open / 持续打开**. Do not open a browser window as a substitute for the in-app panel.

## Editing and context boundaries

- Keep discussion, review and implementation distinct. Preserve negation, units, limits and factual status. Do not add tasks, deliverables, deadlines, formats or conclusions merely to make a question look complete. Missing or conflicting details belong in assumptions for review.
- Relevant original instructions outrank contextual suggestions. Old assistant proposals are not automatically confirmed user requirements. Use existing context directly; do not call an extra summarization model.
- Bound local chat refresh reads up to five recently completed turns, not all history, tools, hidden reasoning or other chats. Visible panels check every 10 seconds and check again before generation/adoption. Project files are not reread automatically. Refresh does not call the enhancement model.
- Standing instructions and manual background are user-controlled, each up to 1,500 characters. The combined chat background has a 12,000-character budget; trimmed coverage must not be described as complete history.
- The user can directly replace the Original field for the next question. Each rewrite and restore baseline belongs to that exact input; old versions remain available through Undo. Restore changes text only, not files or executed actions.
- Changed context/model settings require regeneration or explicit **Reviewed — keep this draft / 已核对，保留此稿**. An insignificant whitespace edit is not a review. Preserve texts when refreshing, reconnecting or detecting limits; never silently truncate user input.
- Adoption uses `send:false` and targets the host's currently active chat composer. The public interface does not provide arbitrary chat-ID targeting; do not claim cross-chat target verification. Persistent mode remains open after adoption; the user sends manually.
- Theme and interface language are separate preferences. Chinese/English UI switching does not translate the original, existing candidate, user constraints, project/source content or model explanations, alter undo history, or trigger model/context requests. Rewrites follow the original language.
- Model/effort settings affect only this enhancer. The available model catalog is not proof that each model has been called. Report the actual returned model evidence and per-call usage; unknown usage is not zero, and cache/reasoning subtotals are not extra tokens. Figures exclude main-chat preparation and later execution.
- Resource counters describe retained data, not measured total process RAM. Intent-change hints are local review aids, not proof of semantic equivalence.
- Ordinary connection failures can be retried in place. If process exit cannot be confirmed, preserve/copy drafts and reload the plugin; do not bypass the lock with repeated retries.
- Automatic skill selection does not intercept every native composer message or grant access to all project chats and files.

## Unavailable tools or upgrades

If the plugin tools are not loaded, say so. Installing or upgrading may require restarting the desktop client and reopening the panel once; existing panels are not guaranteed to hot-reload. A text-only rewrite can be offered for review, but do not claim a panel was opened or a draft saved when that has not happened.

When changing marketplace sources, retain the existing installation until the user has saved important original/candidate text. Keeping internal IDs does not guarantee host storage migrates across sources; avoid enabling duplicate tool providers.
