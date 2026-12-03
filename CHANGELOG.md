# Changelog

Version numbers apply to the public distribution of Codex Prompt Enhancer. Published release assets are versioned; fixes are delivered in a new release.

## 1.0.0 — 2026-12-03

First public release, developed from the private v0.7.1 line.

- Persistent in-app prompt rewriting panel for supported Codex desktop hosts, with Windows as the initial support target. Public v1 validation is offline and uses a synthetic host; real-desktop installation of v1.0.0 has not yet been verified.
- Editable original and rewrite views, comparison, exact-source recovery and undo.
- Explicitly linked local chat context refresh, standing instructions, supplementary context and review after context changes.
- Manual draft adoption with `send:false`; rewriting does not execute the original question.
- Chinese/English interface settings and light/dark/system themes. Rewrite language follows the original text.
- Enhancer model selection, evidence-labelled model information and returned token usage.
- Bounded caches, queues and retained history; cancellation and recovery safeguards.
- Public marketplace packaging, prebuilt release artifacts, bilingual documentation and offline automated tests.
- MIT licensing and acknowledgement of the inspiration from WorkBuddy.

The public product name is **Codex Prompt Enhancer**. The technical plugin identifier remains `research-prompt-preview`. Moving from a private marketplace to this public marketplace does not guarantee migration of host-local draft storage; back up important text first.

Internal development logs, real chat records, machine-specific installation evidence and private historical release bundles are not part of the public source distribution.
