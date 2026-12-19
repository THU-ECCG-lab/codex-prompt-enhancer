# Troubleshooting startup and enhancement timeouts

[English README](../README.md) · [中文说明](../README.zh-CN.md)

**Before troubleshooting, check the session.** Only local Codex sessions in the ChatGPT desktop app are supported. If you are in Chat or Work, switch to a local Codex session before opening the panel.

The diagnostic tools described here have been available since **v1.0.1**. A report describes the environment where it ran; a terminal check does not establish the state of an already-running desktop plugin.

## 1. Desktop startup: `Connection for host ID local not found`

A dialog headed `A JavaScript error occurred in the main process` with `getConnection`, `createAppHost`, `IpcMainImpl` and `Session` in its stack points to the Codex desktop host's connection lookup. The dialog alone does not identify the plugin, CLI launcher, model or network as the root cause, and does not rule out an indirect interaction.

Similar reports appear in the [official Codex repository](https://github.com/openai/codex/issues/62722) and [another startup report](https://github.com/openai/codex/issues/64186). They do not prove every occurrence has the same cause. This plugin does not repair the desktop main-process host registry; no confirmed official fix for this specific symptom is established by these references.

A temporary measure reported in the discussion is to preserve drafts, exit the intended desktop instance normally, let it finish exiting and then reopen it. This is [community advice](https://github.com/openai/codex/issues/62722#issuecomment-7054637686), with [reports that waiting can also fail](https://github.com/openai/codex/issues/62722#issuecomment-7195863383), not a confirmed fix. Avoid rapid repeated launches, force-killing shared Codex processes or clearing configuration and caches.

If it recurs, record the desktop version, whether it happened before the panel opened, and normal exit/reopen timing. Share a redacted error stack and reproduction steps, not full chats, authentication files or private configuration.

## 2. The desktop and enhancement use separate connections

The default backend launches a separate local Codex CLI process using that environment's authentication. It does not borrow the main chat's live model connection or automatically select the main chat's model.

Enhancement explicitly selects the panel model/configured default and uses `--ignore-user-config`, a temporary working directory and restricted tools. Ordinary CLI user configuration is not automatically inherited. Environment variables come from the plugin server and may differ from a newly opened terminal.

A working main chat does not prove that the child CLI has the same network/proxy route. Proxy-variable presence does not prove connectivity; absence does not prove that no proxy is used. Diagnostics do not read or change desktop proxy settings. Do not disable TLS verification or introduce a third-party model API as a troubleshooting shortcut.

## 3. Run a redacted environment diagnostic

From the root of the extracted release package:

```powershell
node scripts/diagnose.mjs --json
```

No `npm install`, plugin installation or desktop restart is needed. Omit `--json` for a compact text report.

The script uses CLI version/help/login-status probes. It does not start an app-server, run a model, test an external network endpoint, read chats or panel drafts, directly read authentication/configuration files, or change plugin registration. Codex can perform normal log/cache housekeeping, so this is not a zero-filesystem-write guarantee.

Probes run serially with a five-second response timeout and 128 KiB combined-output limit each, within a 30-second probe budget. Termination can add the existing three-second cleanup window. The report omits raw output, paths, account names, proxy URLs, keys and arbitrary configuration values.

| Field | Establishes | Does not establish |
| --- | --- | --- |
| `environment.launcherKind` | Native/npm entry selected in this terminal | Entry selected by an already-running plugin |
| `environment.cliVersion` | Version reported by that CLI | Desktop version or model availability |
| `environment.loginStatus` | Signed in, signed out or unknown | Matching desktop identity, model access or connectivity |
| `environment.prerequisitesPassed` | Required CLI capabilities passed | Successful enhancement or desktop acceptance |
| `settings.*Present` | Relevant environment override exists | Its value, validity or use by the desktop |
| `executionPolicy` | Separate CLI/configuration policy | Service-confirmed model for an actual request |
| `notTested` | Checks not performed | Success or failure for those checks |

Exit code 0 means prerequisites passed, 1 means a local check was blocked and 2 means invalid arguments. Login status and exit code 0 do not validate model/network access. The script uses no inference tokens.

An npm result flags the known v1.0.0 Windows launcher limitation; it is not a diagnosis of every timeout.

## 4. Interpret a failed enhancement

After a failure, expand the panel's model/usage details and choose **Copy safe diagnostics / 复制脱敏诊断** before reloading. The allowlisted record is kept with the latest in-memory result, not persisted in draft history. It includes observed stage, elapsed time, launcher kind, event count, retry evidence and error category. It does not copy the question or raw stderr.

| Observation | Next check |
| --- | --- |
| Panel response timeout/connection failure | Host-to-plugin transport; not proof of model timeout. Cancellation acknowledgment is not proof of process exit |
| Explicit launcher error | CLI installation, PATH or launcher selection |
| Network/proxy/TLS evidence | Compare the child CLI environment with the desktop route without disabling certificate checks |
| Authentication/model settings/model unavailable | CLI authentication and selected model/effort; model listing is not inference verification |
| `turn.failed` | Terminal CLI/model/transport failure; inspect its category rather than waiting for a generic deadline |
| Retry observed | CLI retried; this does not identify the failed network component |
| Timeout without classified evidence | Cause remains unknown |
| Output processing failed after generation | Result/schema processing, distinct from failure to reach a model |
| `PROCESS_EXIT_UNCONFIRMED` | Copy the original and candidate, fully quit and relaunch the desktop app, then reopen the panel in the same Codex chat. Closing just the panel can leave the background service running. |

The last observed stage is not proof that a network hop or model completed. Context refresh and generation are separate operations; failure in one does not establish the cause of failure in the other.

### Reasoning effort, input size and the 90-second deadline

The generation deadline is **90 seconds**. Higher effort such as `high`, `xhigh` or `max` can increase latency and token use, making this deadline easier to reach. OpenAI documents that [higher reasoning takes longer](https://learn.chatgpt.com/docs/models) and describes the [tradeoff for routine rewriting versus high-effort work](https://developers.openai.com/api/docs/guides/deployment-checklist).

For routine question rewriting:

1. Start with `low`; use `medium` if you need more careful restructuring.
2. Shorten or split a long original, and include only relevant context. More input may add processing time; that is a possible contributor, not proof that length caused a particular timeout.
3. Try another model available to your account if the selected model remains slow.
4. Compare one short synthetic question with the longer input while recording model/effort, elapsed time and diagnostic stage.

Changing a selection does not generate a new request. Click Generate after choosing. Do not repeatedly submit the same request while one is pending. Authentication, quota, network, CLI startup and host transport problems remain possible even with short input and low effort.

## 5. Report only the evidence needed

Include:

- Operating system, Codex desktop/CLI, Node.js and plugin versions.
- Exact visible error, approximate wait time and startup-dialog timing, if applicable.
- Whether the main chat was responding at the same time.
- Redacted terminal diagnostic, clearly labelled as terminal evidence.
- Panel-selected model/effort and safe generation diagnostics.
- Short synthetic input versus contextual-input results.

Do not include real questions, full chat history, proxy subscriptions/endpoints, authentication files, keys or private paths. A successful diagnostic or second launch is not full desktop verification. Use the [verification checklist](desktop-acceptance.md) to record what was actually tested.

## 中文操作要点

**先检查会话类型。** 目前仅支持 ChatGPT 桌面端的 Codex 本地模式。 如果你在 Chat 或 Work 中找不到面板入口，请切换至 Codex 本地会话。

- `Connection for host ID local not found` 指向 Codex 桌面主进程的宿主连接查询。不能仅凭弹窗认定插件、CLI 或网络是根因，也不能排除间接交互。相关官方仓库 issue 见上文；本文没有确认官方修复，本插件不宣称修复该桌面异常。
- 保存草稿后正常退出，等待该实例退出再重开，是社区临时建议，并非已确认修复，也可能无效。不要批量杀进程、清缓存或重置配置来掩盖问题。
- 如果面板提示后台进程退出未确认，先复制原文和增强稿，再完全退出并重开桌面应用，然后回到原 Codex 聊天打开面板。只关面板可能继续沿用原后台服务。
- 增强使用独立本机 CLI、面板所选模型和隔离配置。主聊天正常不保证子进程使用同一网络、代理、认证环境或模型。
- 在解压后的发布包根目录运行 `node scripts/diagnose.mjs --json`；不安装、不调用模型、不读聊天或面板草稿。登录状态与退出码 0 都不证明模型请求成功。
- **生成限时 90 秒。**`high`、`xhigh`、`max` 等较高／最高推理档可能明显增加耗时和 token。日常增强先选 `low`，需要时用 `medium`；也可精简或拆分长原文、减少无关上下文，或换另一个可用模型后手动生成。长输入可能增加等待，但不能据此断言所有超时都由输入长度或推理档导致。
- 失败后在模型／用量详情复制脱敏诊断，刷新前保存。终端报告和面板报告分别标注来源；缺少用量时保持“未知”，不按零计算。
- 公开反馈只需版本、错误、等待时间、所选模型与推理档、脱敏诊断和合成测试结果。不要上传真实问题、完整日志、代理链接、认证文件或密钥。
