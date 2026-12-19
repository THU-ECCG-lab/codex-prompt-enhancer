# Contributing

Thanks for improving ChatGPT Desktop Prompt Enhancer. Small, focused changes with a clear explanation are easiest to review.

## Development

Use Node.js 22 or newer:

```powershell
npm ci
npm run build
npm test
```

Default tests use synthetic fixtures and mocks; they do not call a real model or require a signed-in account. Dependency installation may access the package registry. Running the plugin itself uses your signed-in Codex session when a rewrite is requested.

Use the project's declared build and release scripts to produce distribution files. Do not hand-edit generated bundles. If a change affects an included prebuilt artifact, rebuild and check that the artifact matches its source.

## Keep these behaviors intact

- Enhancement only rewrites the original question. Do not answer or execute the task contained in it.
- Preserve exact original text, including whitespace, numbers, units and negation.
- Keep each candidate tied to the input and context that produced it. Ignore late results that no longer match.
- Restore and undo must preserve user content. An interface-language change must not translate drafts, clear history or make a model request.
- Keep standing instructions separate from automatically refreshed context.
- Use only the explicitly linked local chat for automatic context updates. Do not scan other chats or unrelated project files.
- Adopt with `send:false`. Never turn adopting a draft into an automatic send.
- Bound cache, queue and history growth. Dispose of timers and listeners. Do not add background polling, dependencies or extra model calls without explaining why they are needed.
- Keep the ordinary usage path inside the supported desktop host.

## Validate the behavior you change

Run the build and existing tests. Add focused tests for new failure paths or changed state behavior; avoid tests that merely copy implementation details.

For UI changes, inspect real renders at narrow and wide panel sizes, in light and dark themes and both interface languages. Test long text, keyboard focus, stale-context review and language switching without losing content. Use synthetic examples in screenshots.

For resource-related changes, distinguish serialized payload size, JavaScript heap and operating-system process memory. A short sample is not proof of long-term leak freedom.

Do not make paid or authenticated model calls part of the default test suite. If a separately approved live check is performed, report it separately from offline tests and remove personal information from any shared evidence.

## Issues and pull requests

For an ordinary bug, include the release version, supported environment, expected behavior and a minimal synthetic example. Screenshots should not reveal private text, project names, filesystem paths or account details.

For a pull request, explain the concrete problem, the resulting behavior, relevant validation and compatibility effects. Keep changes focused, update both README files when user-facing behavior changes, and add a changelog entry where appropriate.

Submit vulnerabilities through [private reporting](SECURITY.md), not public issues.

By submitting a contribution, you confirm that you have the right to provide it under this project's [MIT License](LICENSE). Preserve applicable third-party notices; do not copy proprietary code, logos or documentation into the project.
