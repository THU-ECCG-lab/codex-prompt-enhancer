# Security policy

## Report privately

Please report suspected vulnerabilities through [GitHub private vulnerability reporting](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/security/advisories/new).

**Do not put credentials, private chats, personal data or exploit details into public issues, pull requests, screenshots or logs.**

A useful private report includes:

- The affected release, operating system and relevant Codex host/CLI versions.
- A minimal reproduction using synthetic data.
- Expected and observed behavior, including whether original text, another chat's context, a model request or a draft operation is involved.
- A short description of the potential impact.

Redact access tokens, signed links, account identifiers and private filesystem paths. Do not provide your Codex login files or browser profile. Do not run a reproduction against another person's account or data.

Security fixes target the latest public release. The maintainers will assess older versions as part of triage; there is no guaranteed response-time or long-term-support commitment.

## Relevant boundaries

The enhancement stage is designed to edit text, not execute the task inside it. Draft adoption uses `send:false`, leaving the final send to the user. Input identity and context-review safeguards prevent an outdated candidate from silently becoming the current draft.

The panel is not a secure vault. Host-local storage may contain original text, rewrites, history and supplied context. Rewriting uses the configured model service, so the selected text and context leave the local UI as part of that request. See [data and resource boundaries](docs/compatibility.md#data-and-resource-boundaries).

The supported product route is an in-app MCP panel. Any loopback preview endpoint is a development utility, not a public service. Do not expose it to a network or deploy it as a hosted application.

A model rewrite or local intent hint is not a security review or an authorization decision. Review the text and the active target chat before manually sending it.
