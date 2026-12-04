# Changelog

Version numbers apply to the public distribution of Codex Prompt Enhancer. Release assets are versioned; fixes are delivered in a new release.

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

Inspired by WorkBuddy's prompt-enhancement feature. The public product name is **Codex Prompt Enhancer**; the technical plugin identifier is `research-prompt-preview`. Source changes can affect host-local storage scope, so back up important text before switching installation sources.
