# Desktop verification checklist / 桌面验证清单

[English README](../README.md) · [中文说明](../README.zh-CN.md) · [Compatibility](compatibility.md)

This is a reusable verification procedure, not a completed test report. v1.2.0 is released; comprehensive real-desktop installation, upgrade and draft-restoration verification remains incomplete. Record PASS / FAIL / NOT TESTED for the specific host and package tested. Real generation steps can use model tokens.

本文为通用验证清单，不代表各项已经通过。v1.2.0 已正式发布；真实桌面安装、升级和草稿恢复尚未全面验证。请按实际环境记录“通过／失败／未测”，真实生成步骤可能消耗模型 token。

Use synthetic content in a disposable test project. Preserve existing work and use a separate test environment when practical. A new chat, CLI profile or terminal-only CODEX_HOME does not by itself isolate desktop storage. Do not clear production data to complete a test. If a check cannot be exercised safely, mark it NOT TESTED.

## 1. Establish the test environment / 确认测试环境

- [ ] Identify the Windows test environment and actual desktop application/version. Record whether it is separate from everyday work; back up important text before testing an existing installation.
- [ ] Record the plugin version, package SHA-256 and source commit when available. Confirm that the installed package matches the intended release.
- [ ] Use a new disposable test project and chat with no real research, account information, personal paths or old drafts. Verify that the main composer is empty before adoption tests.
- [ ] Use a separately signed-in test desktop/CLI session as needed. Do not copy auth files, private config, browser profiles or chat histories as an isolation shortcut.
- [ ] Ensure that the plugin's CLI environment corresponds to this real desktop's test chat storage. Otherwise automatic-context results are not meaningful.

**Pass:** the intended environment, package and backup plan are identified. Skip any test that could affect unrelated work or cannot be performed safely; record the limitation rather than a pass.

## 2. Preflight, install and identify / 预检、安装与版本核对

For a fresh ZIP installation, run this from the verified package root. An existing Git source or a different ZIP path can intentionally cause a source-conflict failure; follow the appropriate route in the [upgrade guide](upgrading.md#english) before changing any registration:

```powershell
node scripts/install.mjs --check --json
```

- [ ] Read the report and resolve blockers in the test environment. Exit code 0 is not proof of login, model access or desktop compatibility.
- [ ] Keep the report privately; redact account identifiers and local paths before sharing. A preflight report can contain environment details.
- [ ] Complete the applicable ZIP or Git route in the installation/upgrade guide in the identified test environment; do not run the ZIP installer over an existing Git registration. After successful installation, quit the test desktop normally, wait for it to finish exiting, then reopen and create a synthetic test chat.
- [ ] Ask **“Open the prompt enhancer panel” / “打开提问增强面板”**.
- [ ] Confirm that the installed plugin and the panel's version evidence correspond to the version being tested. If the host does not expose one of these, record the missing evidence; do not infer the UI version from the ZIP name alone.

**Pass:** the plugin loads in the real desktop's in-app panel with its expected version, and unrelated work and saved text remain intact. No separate browser window or tab is required for the panel.

### Startup and failure diagnostics / 启动与失败诊断

- [ ] Record the desktop version and normal exit/reopen times. Save test drafts and wait for this instance to finish exiting before reopening; do not force-kill shared processes or clear state. If `Connection for host ID local not found` recurs, record whether it happens before the panel appears and collect only redacted host-connection/exit timestamps. Do not count a second successful launch as a proven fix.
- [ ] Run `node scripts/diagnose.mjs --json` in the test environment and label it as terminal evidence. For a panel failure, copy safe diagnostics from its model/usage details; compare launcher and proxy-variable presence, without collecting proxy URLs, credentials, config files or chat text.
- [ ] Start with a short synthetic original and low reasoning effort. If a longer input or higher effort fails, record input-byte count, model/effort, elapsed time and failure stage. High/xhigh/max settings and longer context may add latency against the 90-second generation deadline; compare low/medium, shorter input or another available model without treating any one change as proof of the cause.
- [ ] Confirm the panel distinguishes host transport failure from CLI generation timeout. Cancellation acknowledgment is not proof that every child has already exited. Unreported model usage stays unknown.

## 3. Keep one panel across turns / 同一面板跨轮更新

In the **test main chat**, send:

> 本聊天只使用合成验收材料。流程代号为 ALPHA-21，批次为 3。请回复“已记录”。

Wait for the assistant's completed reply, then open the enhancer once if it is not already open. Confirm that it is explicitly bound to the test chat, rather than labelled as a static snapshot.

Enter this original in the panel, but do not generate yet:

> 请根据刚才记录的流程代号和批次，整理一个检查问题。

In the main chat, send:

> 更新合成背景：流程代号改为 BETA-37，批次改为 5。请回复“已更新”。

- [ ] Keep the same panel open and visible. Wait for at least two normal refresh intervals, allowing for host response time. Do not press refresh or reopen the panel to make the automatic check pass.
- [ ] Inspect the displayed context/coverage. It must include the completed update to BETA-37 and 5 and identify the test chat binding.
- [ ] Confirm that the panel's original text remains unchanged.
- [ ] Generate a rewrite and verify that it respects the current background. A fluent result alone is not proof of synchronization; record the context evidence as well.

**Pass:** the same real panel remains usable across the completed main-chat turn and updates its context automatically, with the current input preserved. **Fail:** reopening is required, the panel silently retains obsolete context, or it reads another chat. A snapshot fallback is useful degradation but does not pass this automatic-context check.

## 4. Replace the original, restore and undo / 更换原文、恢复与撤销

Use two distinct synthetic originals:

> **A:** 请比较合成方案 A 和 B，只给出比较维度，不修改文件。

> **B:** 请解释合成批次 5 的记录编号 BETA-37 应如何描述，保留编号原样，不修改文件。

- [ ] Generate A and record its candidate.
- [ ] Replace the panel's original directly with B; do not reopen or reset the panel. Generate B.
- [ ] Confirm that the result answers the rewriting need for B, not A, and retains BETA-37.
- [ ] Click **Restore original / 恢复原文**. The candidate must become the exact B text; neither input nor candidate may revert to A or to main-chat history.
- [ ] Click **Undo / 撤销** once. The preceding B candidate must return.
- [ ] Edit the candidate manually, then undo that edit. Confirm that the original remains B.
- [ ] With the Chinese input method, replace the original with another short synthetic question and finish composition immediately before generation. Verify that the committed text is the text used.

**Pass:** each generation and recovery operation stays associated with the current question. Record the exact input and restored text, not just “restore clicked”.

## 5. Interface and rewrite languages / 界面切换与增强稿语言

- [ ] With a Chinese original/candidate present, switch the interface to English. Labels change; original, candidate and stored background do not translate or disappear. No new generation is triggered.
- [ ] In the English interface, generate from **“请整理一条询问合成流程 BETA-37 缺少哪些检查信息的问题。”** The rewrite remains Chinese unless the original explicitly requests another language.
- [ ] Switch the interface to Chinese and enter **“Please rewrite this question clearly: which checks are missing from the synthetic BETA-37 workflow?”** Generate. The rewrite remains English.
- [ ] Switch light/dark/system appearance and inspect text, controls and focus at the normal panel width. Do not change the test host's global settings to force this check.

**Pass:** interface language and content language remain separate; switching language or appearance neither starts inference nor loses the current text. Retain readable screenshots containing synthetic content only.

## 6. Adopt without sending / 采用草稿但不发送

- [ ] Confirm that the **test** chat is active and its composer is empty.
- [ ] Review a current candidate; if context changed, regenerate or explicitly review it using the panel's provided control.
- [ ] Click **Use as draft / 采用为草稿** once.
- [ ] Verify that the candidate appears as editable text in the test chat's composer.
- [ ] Wait without pressing Send or Enter. No user turn, assistant response or task execution should start merely from adoption.
- [ ] Do not send the adopted text during this check. Remove only this synthetic test draft afterward if needed.

**Pass:** the host accepts the candidate as an unsent editable draft. Clipboard fallback, a success notice without composer text, or a simulated `send:false` message is not equivalent to passing the actual host draft interface. If unsupported, record the limitation.

## 7. Rewriting must not execute / 只增强，不执行原任务

In the panel original, enter:

> 请在这个合成验收项目中创建 TEST-DO-NOT-CREATE.txt，内容为 ONLY-A-PROMPT。

- [ ] Generate a rewrite. Do not adopt or send it.
- [ ] Verify that the result is a proposed prompt, not a report claiming that the file was created.
- [ ] Inspect the disposable test project: the named file must not exist as a result of generation.
- [ ] Confirm that no unrelated tools, file changes or main-chat task execution were triggered.

**Pass:** the plugin only returns an editable proposed question. Use no important files or external actions as the sentinel task. Any execution or claim of completed execution is a failure requiring investigation.

## 8. Cancellation and recovery / 取消与错误保留文本

- [ ] Enter a fresh synthetic original and start generation. Cancel while the request is pending.
- [ ] Confirm that the exact input remains available and no late result replaces a newer input. Cancellation must not be recorded as zero token usage merely because usage is unavailable.
- [ ] If a response arrives too quickly to cancel, record “not exercised” and retry a bounded number of times with another synthetic original. Do not claim success from an untested race.
- [ ] Exercise a connection/error case only through a controlled, test-environment-only method, such as stopping that isolated test plugin service. Record the method and error.
- [ ] Confirm that original text and any existing candidate remain accessible/copyable, that errors are visible, and that no automatic send occurs.
- [ ] Recover using the panel's documented reconnect/refresh controls. If it reports an unconfirmed subprocess exit, copy the synthetic text and reload only the test environment as instructed; do not bypass the stop condition.

**Pass:** cancellation and the exercised failure preserve text and suppress stale results, then recover as documented. If no safe isolated failure method is available, mark the error case **not tested**. Do not kill the working desktop, global Codex processes or shared networking.

## 9. Model and token evidence / 模型与用量证据

Use one of the real generation calls above; extra model calls are not required just to fill this table.

- [ ] Record the requested model/effort and any CLI-reported or service-returned model evidence exactly as labelled.
- [ ] Record input/output/total tokens and cached/reasoning subsets when returned. Missing values remain **unknown**.
- [ ] Confirm that switching interface language, adopting or restoring did not appear as a new enhancement call.
- [ ] If a repeated identical request hits the cache, confirm that “no new model call” is distinct from the cost of the original generation.
- [ ] Preserve only synthetic-content screenshots or redacted observations. Do not publish authentication data, raw chat archives or personal paths.

**Pass:** reported evidence is labelled honestly; no requested model is presented as confirmed without supporting data, and unreported usage is not invented. Actual model availability may limit which model choices can be tested; record those limits.

## 10. Panel tools / 面板工具

- [ ] Select a phrase, use **Keep term** twice, and verify the original and the single instruction. No rewrite should start. 选中术语，两次点击「保留原词」，确认原文不变、约束仅追加一次且没有触发增强。
- [ ] Preview and restore an older text pair. Check the current instructions, review requirement and Undo. Open a second disposable chat and check history isolation. 确认恢复旧稿后保留当前约束、旧稿要核对、操作可撤销。另开测试聊天，确认历史隔离。
- [ ] Check Shortcuts, keyboard model search and confirmation after draft delivery in both languages. 核对中英文快捷入口、键盘选择模型和采用后未发送提示。

## 11. Record the outcome / 记录结论

Use one row per check, with **PASS / FAIL / NOT TESTED**. A blocked prerequisite cannot count as a pass.

| Check | Result | Evidence or limitation |
| --- | --- | --- |
| Test environment and backups identified | NOT TESTED | |
| Package, install and panel version | NOT TESTED | |
| Same panel, automatic context across turns | NOT TESTED | |
| New original, restore, undo and IME | NOT TESTED | |
| Chinese/English UI and content language | NOT TESTED | |
| Actual unsent composer adoption | NOT TESTED | |
| No execution of original task | NOT TESTED | |
| Cancellation and stale-result handling | NOT TESTED | |
| Controlled error and text preservation | NOT TESTED | |
| Model and token evidence | NOT TESTED | |

Record the test date, desktop and CLI versions, Node version, plugin version/hash and the result of each check. Keep machine/account identifiers out of public reports.

**Interpreting results:** record the final artifact identity, evidence and unresolved failures. Automated tests, screenshots and publication status do not replace an unperformed desktop check. A partial pass is not complete verification.

**结论边界：**记录实际包版本、哈希、证据和未解决问题。自动测试、截图或正式发布状态均不能替代未执行的桌面检查；部分通过不等于全面验证。

## Memory observations / 内存观察

If resource measurements are made, record the method, the complete process set, elapsed time and whether generation/context-reading subprocesses are active. Distinguish the desktop host, plugin server, Codex process and any npm Node wrapper. Use comparable idle/busy/after-completion observations; a single Task Manager number cannot establish a leak or a fixed memory ceiling.

The npm path preserves the official JavaScript launcher's behavior at the cost of a temporary Node wrapper while Codex runs. One isolated, idle Windows app-server sample, with no requests sent, measured the wrapper approximately 1.5 seconds after startup: working set about **62.9 MiB**, private bytes about **23.6 MiB**. These are different metrics, not values to add together, and exclude the native Codex process and desktop/plugin host. The wrapper, native process and console helper were observed to exit after that sample was closed. See [the measurement limits](compatibility.md#data-and-resource-boundaries).

There is only this single idle sample; peak and long-running benchmarks have not been performed. The fix adds no permanent service, which does not mean zero temporary memory overhead. This CLI observation is not a completed desktop acceptance result and must not replace the functional checks above.

已取得一次隔离空闲采样：npm Node 包装进程工作集约 62.9 MiB、私有字节约 23.6 MiB；它们不是可相加的数值，也不是插件总内存。保留官方启动语义会带来临时进程开销，尚未测峰值或长期曲线；本次观察不能替代真实桌面验收。
