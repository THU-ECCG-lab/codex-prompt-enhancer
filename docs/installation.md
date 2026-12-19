# Installation / 安装指南

[简体中文](#简体中文) · [English](#english) · [v1.1.1 Release](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.1.1)

## 简体中文

**目前仅支持 ChatGPT 桌面端的 Codex 本地模式。** Chat、Work 和 Codex 云端会话暂不支持。已有安装请先看[升级指南](upgrading.md#简体中文)。

### 1. 准备运行环境

需要 Node.js **22+**、插件进程可启动的兼容 Codex CLI，以及支持本地插件、MCP Apps 和持续面板的 ChatGPT 桌面端。插件不包含 Node/CLI，也不代用户登录。已有可用 CLI 可以复用，桌面主聊天正常不证明插件能找到 CLI。

```powershell
node --version
codex --version
codex login status
```

缺少运行环境时，参考 [Node.js](https://nodejs.org/en/download) 与 [Codex CLI 官方说明](https://learn.chatgpt.com/docs/codex/cli)。明确未认证时执行 `codex login`，自行完成官方登录后再检查。已有有效认证无需重复登录；认证状态成功不证明模型权限、额度或网络可用。[官方认证说明](https://learn.chatgpt.com/docs/auth)

### 2. 下载、校验与预检

从上方 Release 下载命名附件 `codex-prompt-enhancer-v1.1.1.zip` 和 `SHA256SUMS.txt`，不要使用 GitHub 自动生成的 Source code 包。下载目录中执行：

```powershell
Get-FileHash -LiteralPath ".\codex-prompt-enhancer-v1.1.1.zip" -Algorithm SHA256
Get-Content -LiteralPath ".\SHA256SUMS.txt"
```

确认 SHA-256 一致后，解压到打算长期保留的目录，进入同时包含 `.agents`、`plugin`、`scripts` 的包根目录。预构建包不需要 `npm install`。保存重要原文、增强稿、固定约束及主聊天未发送草稿，然后运行只读预检：

```powershell
node scripts/install.mjs --check
```

预检检查环境、包文件与来源冲突，不注册插件、不调用模型。失败时先处理报告；同名 marketplace 已指向其他路径、或另一来源已有启用的同名插件时，按[升级指南](upgrading.md#简体中文)处理，不先卸载或清缓存。预检通过不等于模型调用或桌面验收通过。

### 3. 安装与打开

仅在预检通过后，于同一包根目录运行：

```powershell
node scripts/install.mjs
codex plugin list --json
```

核对插件 `research-prompt-preview@codex-prompt-enhancer` 版本为 `1.1.1` 并已启用。保存草稿，正常完全退出目标桌面实例，等待它及退出中的辅助进程自然结束后重开；不要快速反复重启或强制结束所有 Codex 任务。保留已注册的解压目录。切换到 Codex 本地会话，输入 **「打开提问增强面板」**。

也可使用 Git 来源安装。在完成环境检查且没有已有同名来源时，先登记 `codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.1.1`；成功后执行 `codex plugin add research-prompt-preview@codex-prompt-enhancer`，再核对版本。ZIP 与 Git 是两种来源方式，不要同时登记。

### 4. 使用与错误处理

主聊天继续对话，面板保持在应用内并随绑定聊天更新背景。输入原文，生成并审阅候选，按需编辑、恢复或撤销；采用后只加入草稿，**仍由你手动发送**。面板只改写提问，不执行原任务，不另开浏览器窗口，也不要求接入第三方模型 API。

**速度提示：**模型支持的 `high`／`xhigh`／`max` 或界面最高推理档，结合长原文、大上下文，可能使生成更慢并触发默认 **90 秒生成期限**。可改用低／中档、精简背景或拆分问题，也可换另一个可用模型；这只是风险提示，不能据此认定每次超时的原因。

失败时记录模型、推理档、耗时和精确提示，在包根目录运行 `node scripts/diagnose.mjs --json`，或从面板模型／用量详情复制脱敏诊断。它们不会自动修改配置或调用模型。不要公开完整聊天、认证文件、验证码或代理订阅。[故障排查](troubleshooting.md)

自动化与模拟宿主检查不等于真实模型调用及完整桌面验收；后两者尚未完成验证，正式发布不改变这一事实。

## English

**Only local Codex sessions in the ChatGPT desktop app are supported.** Chat, Work and Codex Cloud sessions are unsupported. For an existing installation, follow the [upgrade guide](upgrading.md#english).

### 1. Prepare the environment

You need **Node.js 22+**, a compatible Codex CLI that the plugin can launch, and the ChatGPT desktop app with support for local plugins, MCP Apps and a persistent panel. The package does not bundle Node/CLI or sign in for you. An existing usable CLI can be reused; a working desktop chat does not establish CLI availability.

```powershell
node --version
codex --version
codex login status
```

If missing, follow [Node.js installation](https://nodejs.org/en/download) and the [official Codex CLI guide](https://learn.chatgpt.com/docs/codex/cli). If explicitly signed out, run `codex login` and complete the official flow yourself, then recheck. Do not sign in again when authentication is already valid. Status does not verify model access, quota or network connectivity. [Authentication guide](https://learn.chatgpt.com/docs/auth)

### 2. Download, verify and check

Download `codex-prompt-enhancer-v1.1.1.zip` and `SHA256SUMS.txt` from the Release above, not GitHub's automatic Source code archives. In the download directory:

```powershell
Get-FileHash -LiteralPath ".\codex-prompt-enhancer-v1.1.1.zip" -Algorithm SHA256
Get-Content -LiteralPath ".\SHA256SUMS.txt"
```

Confirm matching SHA-256 values, extract to a directory you intend to keep, and open a terminal at the root containing `.agents`, `plugin` and `scripts`. The prebuilt package needs no `npm install`. Preserve originals, rewrites, standing instructions and unsent main-chat drafts, then run the read-only check:

```powershell
node scripts/install.mjs --check
```

It checks the environment, package and source conflicts without registering a plugin or calling a model. Resolve failures first. If the marketplace points elsewhere or another source has an enabled copy, use [upgrading](upgrading.md#english); do not start by uninstalling or clearing caches. A passed check is not successful inference or desktop acceptance.

### 3. Install and open

Only after the check passes, run in the same package root:

```powershell
node scripts/install.mjs
codex plugin list --json
```

Verify that `research-prompt-preview@codex-prompt-enhancer` is enabled at `1.1.1`. Save drafts, quit the intended desktop normally, let it and its exiting helpers finish, then reopen. Avoid rapid relaunches or force-stopping all Codex tasks. Keep the registered extraction directory. In a local Codex session, ask **“Open the prompt enhancer panel.”**

Git installation is also available. After environment checks and only with no conflicting source, register `codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.1.1`; after success run `codex plugin add research-prompt-preview@codex-prompt-enhancer` and verify the version. Choose ZIP or Git rather than registering both.

### 4. Use and troubleshoot

Continue in the main chat while the in-app panel updates context from the bound chat. Enter an original, generate and review a rewrite, then edit, restore or undo as needed. Adoption only inserts a draft; **you still send it manually**. Enhancement does not execute the original task, open a separate browser window or require a third-party model API.

**Latency note:** supported `high`/`xhigh`/`max` or the highest reasoning setting, combined with a long original or large context, can slow generation and reach the default **90-second generation deadline**. Try low/medium effort, shorter context, smaller questions or another available model. This describes a risk, not the established cause of every timeout.

On failure, record the model/effort, elapsed time and exact error. Run `node scripts/diagnose.mjs --json` from the package root or copy safe diagnostics from the panel's model/usage details. Neither automatically changes configuration or invokes inference. Do not publish complete chats, authentication, one-time codes or proxy subscriptions. [Troubleshooting](troubleshooting.md)

Automated and synthetic-host checks do not establish real-model or complete desktop acceptance; those remain incompletely verified, regardless of stable publication.
