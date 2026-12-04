# Changelog

Version numbers apply to the public distribution of Codex Prompt Enhancer. Published release assets are versioned; fixes are delivered in a new release.

## 1.0.1-rc.3 — 2026-12-04 — Pre-release

- Separate the next requested model from the model recorded for a previous enhancement. Use readable catalog labels, retain exact model IDs in details, and distinguish requested, CLI-reported and service-returned evidence without guessing missing confirmation.
- Label failed and cancelled requests explicitly, including failures with telemetry. Keep earlier model/effort usage and timing marked as historical after changing settings. Model and language selection do not trigger generation.
- Add bilingual upgrade guidance for branch/tag sources, local ZIP paths and private-source migration. Retain existing draft and preference keys/formats; real-desktop upgrade and draft restoration remain unverified.
- Preserve the right-side workflow, original/undo and manual draft adoption. No new dependency, background service or model call is introduced. The bundled panel increases by 3,110 bytes versus rc.2; this is file size, not measured RAM usage.

Local rc.3 validation: 231 offline tests (229 passed, 2 POSIX-only skipped), 12 synthetic-host browser checks, and packaged offline MCP smoke passed. Chinese/English model displays were visually inspected. Zero real model calls or real chat reads/sends were made. Independent real-desktop acceptance remains pending. rc.3 is distributed as a GitHub Pre-release for testing, not as a verified stable release. The stable Latest release remains v1.0.0; the working private installation was not changed during publication. See [test installation and old-version handling](docs/testing-rc3.md).

## 1.0.1-rc.2 — Local candidate, not published

- Keep the Windows native/npm launcher fix and preflight from rc.1.
- Preserve structured CLI failure evidence when the 90-second generation deadline expires; distinguish network/reconnect, proxy, TLS, authentication, model availability/settings, rate limits and incompatible CLI arguments. Signals are not proof of a unique root cause.
- Stop on terminal CLI turn failure instead of waiting for the full deadline; keep recoverable reconnect events retryable. Bound diagnostics and omit raw logs, prompts, secrets and paths.
- Cancel the affected request when the panel loses its backend response, distinguishing a host transport timeout from a model-generation timeout. Preserve exact original text, undo, cross-turn context and manual draft adoption.
- Add an explicit redacted CLI/environment diagnostic command and a panel copy-diagnostics control; clarify that enhancement uses a separate local CLI and explicit model with isolated user configuration. No third-party API or permanent service is added.
- Document the desktop main-process local-host exception and normal exit/relaunch guidance. The host exception is not claimed fixed by this plugin.

Local rc.2 validation passed: 225 offline tests (223 passed, 2 POSIX-only skipped), 11 synthetic-host browser checks and the offline packaged MCP smoke. See [scope and limitations](docs/compatibility.md#candidate-validation).

Independent real desktop acceptance and the friend's exact runtime root cause remain unverified. No publication or installation into the working environment is authorized by these offline checks.

## 1.0.1-rc.1 — Local candidate, not published

The latest published release remains **1.0.0**. This candidate is being prepared locally. Publication of the fix is on hold until the [independent real desktop acceptance checklist](docs/desktop-acceptance.md) is completed. Automated, packaged-server or synthetic-host tests do not satisfy that gate.

- Resolve Codex launch commands consistently for enhancement, model discovery, context reading and installation checks.
- Support native executables and the verified official `@openai/codex` npm `bin/codex.js` entry. On Windows, call that official entry with Node instead of executing or interpreting `.cmd`/`.ps1` shim contents; retain the npm launcher's own selection behavior.
- Reject an invalid explicit `PROMPT_CODEX_BIN` instead of silently choosing another installation. Automatic resolution does not search the project working directory for an executable or package.
- Add `node scripts/install.mjs --check` and JSON preflight reporting for environment requirements, package integrity and conflicting plugin sources before any installation. Model access and desktop behavior remain explicitly untested by preflight.
- Document candidate status, version-pinned access to the existing published release, and a manual acceptance checklist that keeps the existing private plugin and its drafts untouched.
- Preserve the persistent panel, original/undo workflow, context refresh, language behavior and manual draft adoption. This fix adds no permanent service. The npm path retains the official launcher and can add a temporary Node wrapper while Codex runs. A single idle Windows sample observed about 62.9 MiB working set and 23.6 MiB private bytes for that wrapper alone; these are different metrics, not amounts to add together. Peak usage and long-running behavior have not been benchmarked. See [measurement limits and tradeoffs](docs/compatibility.md#data-and-resource-boundaries).

Local Windows candidate validation passed the build, offline packaged-plugin smoke check and all 10 synthetic-host browser checks. `node --test` reported **196 tests: 194 passed, 2 POSIX-only tests skipped, 0 failed**. Independent CLI preflight passed for official npm Codex 0.173.0 and native Codex 0.171.0-alpha.13.2; both were signed out and reported desktop capability as untested. An npm-only PATH check also launched successfully without `PROMPT_CODEX_BIN`. No real model calls or real chat reads/writes were performed by these checks. GitHub CI was not rerun for this candidate. These are local test/CLI observations, not real desktop acceptance, which remains **not completed**. See [the validation scope](docs/compatibility.md#candidate-validation).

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
