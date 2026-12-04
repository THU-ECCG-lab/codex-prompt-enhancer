# Test v1.0.1-rc.3 / 测试预发布版

[简体中文](#简体中文) · [English](#english) · [Release](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.0.1-rc.3)

## 简体中文

**v1.0.1-rc.3 是供自愿测试的 GitHub Pre-release，正式 Latest 仍为 v1.0.0。** RC 修复 Windows npm 启动入口并改善失败诊断、模型显示；它不代表真实桌面验收已通过，也不宣称修复 Codex 桌面首次启动弹窗。正式 v1.0.1 仍需独立真实桌面验收。请在朋友自己的测试电脑或另一个已确认独立的桌面环境测试；新建聊天或只改终端 `CODEX_HOME` 不等于隔离。

### 1. 所有安装方式都先做这些准备

1. 打开上方 Release 链接，确认页面明确标为 **Pre-release**、标签为 `v1.0.1-rc.3`。若页面、标签或附件尚不可用，停止，不先移除旧来源。
2. 下载命名附件 `codex-prompt-enhancer-v1.0.1-rc.3.zip` 和 `SHA256SUMS.txt`，不要选择 GitHub 自动生成的 Source code。在下载目录执行下面的只读命令，对比两个结果中的 SHA-256，必须一致。解压到一个新的、打算长期保留的目录；包根目录应包含 `.agents`、`plugin`、`scripts`。预构建包不需要 `npm install`。

   `Get-FileHash -LiteralPath ".\codex-prompt-enhancer-v1.0.1-rc.3.zip" -Algorithm SHA256` · `Get-Content -LiteralPath ".\SHA256SUMS.txt"`

3. 备份重要原文、增强稿、固定约束、未发送的主聊天草稿，记录主题、语言、模型设置。保留旧 ZIP／旧目录；等待正在生成的请求完成或取消。下列清单只在自己电脑保留，不公开完整配置或私人路径：

   `node --version` · `codex --version` · `codex login status` · `codex plugin marketplace list --json` · `codex plugin list --json`

4. 需要 **Node.js 22+**、插件可启动的兼容 **Codex CLI**、支持本地插件和持续面板的桌面端。缺少 Node 或 CLI 时先按[官方 Node 安装说明](https://nodejs.org/en/download)／[Codex CLI 说明](https://learn.chatgpt.com/docs/codex/cli)准备，再开新终端检查。桌面主聊天正常不证明 CLI 可被插件启动；不一定要重复安装一份 CLI。
5. CLI 明确未认证时，运行 `codex login`，自行完成官方登录，再检查 `codex login status`。已有有效认证不用重复登录。登录检查不验证网络、模型权限或额度；不要分享认证文件、验证码、代理订阅或密钥。[官方认证说明](https://learn.chatgpt.com/docs/auth)
6. 在解压后的包根目录打开终端，执行只读环境检测。检查报告并处理失败项；不满足要求就停止。这一步不会安装插件或调用模型，也不证明桌面面板已经验收。安装可以在未登录时完成，但开始增强测试前必须有可用认证。

   `node scripts/preflight.mjs --json`

**选择且只走下面一条路径。** 没装过插件用第 2 节；已通过公开 Git 来源装过 v1.0.0 用第 3 节；已有 ZIP 来源用第 4 节；私有 v0.7.1 用第 5 节。不要把 `plugin remove` 当作升级前置步骤。

### 2. 新用户：从校验后的 ZIP 安装

仅当清单中没有同名 marketplace，也没有另一来源启用的 `research-prompt-preview` 时，在已校验的包根目录运行：

`node scripts/install.mjs --check`

检查通过后，才运行下面的安装命令。此命令会注册公开 marketplace 并安装插件，不是只读检查：

`node scripts/install.mjs`

安装失败时先读错误，不重复重装。完成后按第 6 节核对和重开。不要移动／删除已注册的解压目录。

### 3. 旧公开 v1.0.0：保留插件标识，切换到 RC 标签

适用于已登记的 `codex-prompt-enhancer` 是这个公开 GitHub 仓库，包括固定 `--ref v1.0.0` 的安装。仅刷新旧标签不会升级到 RC，直接换 ref 重复 add 会发生同名来源冲突。[官方不同 ref 冲突测试](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/marketplace_add.rs)

完成第 1 节，确认新 Release／标签、附件和环境检测，记录原来源与 ref。此时从新 ZIP 运行 `install.mjs --check` 可能因已登记 Git 来源而报告冲突，这不是让你卸载插件的要求；Git 路径继续用下面的 CLI 步骤，不运行 ZIP 安装器。

**第一步，仅在确认上述准备全部完成后**，移除这一个 marketplace 来源登记：

`codex plugin marketplace remove codex-prompt-enhancer`

只有成功后才做第二步，重新登记已确认存在的 RC 标签：

`codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.0.1-rc.3`

添加成功后，安装同一公开插件标识：

`codex plugin add research-prompt-preview@codex-prompt-enhancer`

每一步失败就停止；按第 8 节恢复原登记，不继续删除内容。`marketplace remove` 移除来源登记和 marketplace 快照，**不是 `plugin remove` 卸载插件**。官方实现／测试保留插件缓存，但这不保证宿主的草稿存储迁移。[来源移除实现](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [缓存保留测试](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/plugin_cli.rs)

### 4. 已有 ZIP 安装：处理新目录冲突

新 RC ZIP 建议保留在独立的新目录，旧包暂不删除。同名 `codex-prompt-enhancer` 已登记到旧目录时，新目录的 `install.mjs --check` 会阻断，不会替你迁移。完成第 1 节并记录旧根目录后，单独执行第 3 节第一步的**来源移除**，随后回到新包根目录重新运行 `node scripts/install.mjs --check`。只有检查通过才运行 `node scripts/install.mjs`；此时它将登记新根目录。任一步失败停止，按第 8 节回退。

若选择保留原注册路径，先保留一份完整旧包并让原目录完整对应 RC 包，再运行检查和安装；不要混合两个版本或只覆盖几个文件。Git `marketplace upgrade` 不会给本地 ZIP 目录下载更新。更详细的路径边界见[升级指南](upgrading.md#简体中文)。

### 5. 已有私有 v0.7.1：不要直接运行公开安装器

如果来源是 `doctoral-tools-local` 等私有 marketplace，停止上述公开升级步骤。公开安装器固定使用 `codex-prompt-enhancer`，不能替原私有来源原位升级，也不会自动迁移草稿。

若要保持私有来源，维护者可以保留原 marketplace 和 `research-prompt-preview` 标识，把同一份 `1.0.1-rc.3` 包接入该来源；**本地使用不要求另造 `0.7.2` 版本号**。这需要单独检查私有 catalog 和包路径，先备份，再决定安装及重载时机。若明确选择迁移公开来源，先停用旧副本，再按第 2 或 3 节处理；不要同时启用两份，不能承诺跨来源草稿自动恢复。参见[升级指南](upgrading.md#简体中文)。

### 6. 核对版本，再正常重开

运行 `codex plugin list --json`，只核对目标插件来源、版本为 `1.0.1-rc.3`、启用状态；不要因 ZIP 文件名正确就推断安装成功。保存草稿，正常完全退出目标桌面实例，等待它及退出中的辅助进程自然结束，再重新打开并在测试聊天中说“打开提问增强面板”。不要杀掉所有 Codex 进程、清缓存或快速反复重开。旧面板不会自动换成新版代码，需要重新加载／打开。

保持主聊天继续对话、右侧面板跨轮可用并更新背景；面板不另开浏览器窗口、不接第三方模型 API，只增强、不执行原问题，保留原文和撤销，采用后仍由用户手动发送。认证／CLI 检查通过不等于模型调用成功，也不保证桌面首次启动弹窗消失。

### 7. 用合成内容测试，不用真实研究或私人数据

先用一条短问题测试：“请把下面的问题表达清楚：合成流程 ALPHA-21 还缺哪些检查信息？不要执行检查。”确认生成的是候选提问。再依[完整桌面验收清单](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/desktop-acceptance.md)测试跨轮背景、换原文、恢复／撤销、中英文界面、取消、采用为未发送草稿及模型／token 标签。

若失败，在包根目录运行 `node scripts/diagnose.mjs --json`，并在面板模型／用量详情复制脱敏诊断。说明这分别来自终端和面板，记录桌面／CLI／Node／插件版本、耗时、错误类别及阶段。原始问题、完整聊天、认证和代理配置不应公开。不要把第二次启动成功、测试通过几项或自动化测试通过写成完整验收通过。[故障排查](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/troubleshooting.md)

### 8. 回退到原公开 v1.0.0

先保存 RC 面板内容、保留 RC 包，确认 [v1.0.0 Release](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.0.0)和原来源记录可用。**v1.0.0 的已知 Windows npm 启动兼容问题仍然存在，回退不是超时或桌面弹窗的修复方案。** 草稿／设置回退也尚未做完整桌面验收。

恢复 Git 来源：如果 RC 来源登记仍存在，按第 3 节第一步仅移除这个来源；若已移除就跳过该步。确认结果后，单独执行：

`codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.0.0`

登记成功后再执行 `codex plugin add research-prompt-preview@codex-prompt-enhancer`，核对版本并按第 6 节正常重开。恢复 ZIP 来源：在移除 RC 来源登记后，用 `codex plugin marketplace add "<SAVED_V100_ROOT>"` 重新登记保留的旧根目录（先替换占位符），成功后再安装同一插件标识。v1.0.0 旧包没有新的预检／诊断脚本。私有来源恢复不套用以上公共来源命令，按已保存的私有 catalog 处理。

**反馈结果：**填写版本、安装方式（新用户／Git 升级／ZIP 换路径）、各项 **通过／失败／未测**、错误提示及脱敏截图。独立真实桌面仍有失败或未测的必要项目时，不提升为正式 v1.0.1。发布 Pre-release 是为了收集这些证据，不是已经获得这些证据。

## English

**v1.0.1-rc.3 is an opt-in GitHub Pre-release. The stable Latest remains v1.0.0.** It addresses the Windows npm launcher and improves failure diagnostics and model display. It has not passed independent real-desktop acceptance and does not claim to fix the desktop startup dialog. Stable v1.0.1 still requires that acceptance. Test on a friend's own test computer or another verified independent desktop environment; a new chat or terminal-only `CODEX_HOME` does not establish isolation.

### 1. Prepare before any installation or source removal

1. Open the Release link above. Confirm the **Pre-release** label and tag `v1.0.1-rc.3`. If the page, tag or assets are unavailable, stop without removing the old source.
2. Download `codex-prompt-enhancer-v1.0.1-rc.3.zip` and `SHA256SUMS.txt`, not GitHub's automatic Source code archives. In the download directory, compare the SHA-256 results below. Extract the verified archive into a new directory you intend to keep. Its root must contain `.agents`, `plugin` and `scripts`. The prebuilt package does not need `npm install`.

   `Get-FileHash -LiteralPath ".\codex-prompt-enhancer-v1.0.1-rc.3.zip" -Algorithm SHA256` · `Get-Content -LiteralPath ".\SHA256SUMS.txt"`

3. Copy important originals, rewrites, standing instructions and unsent main-chat drafts. Record appearance, language and model settings. Keep the old ZIP/directory, and complete or cancel pending generation. Keep the following inventory private rather than sharing complete configuration or personal paths:

   `node --version` · `codex --version` · `codex login status` · `codex plugin marketplace list --json` · `codex plugin list --json`

4. You need **Node.js 22+**, a compatible **Codex CLI** the plugin can launch, and a desktop host with local plugins and a persistent panel. If missing, follow [Node.js installation](https://nodejs.org/en/download) or the [official CLI guide](https://learn.chatgpt.com/docs/codex/cli), then check in a new terminal. A working desktop chat does not prove CLI availability; a second CLI installation is not necessarily required.
5. If the CLI reports that you are signed out, run `codex login`, complete the official flow yourself and recheck `codex login status`. Do not sign in again when authentication is already valid. Status does not test network access, model permission or quota. Never share authentication files, one-time codes, proxy subscriptions or keys. [Official authentication guide](https://learn.chatgpt.com/docs/auth)
6. Open a terminal at the extracted package root and run the read-only environment check below. Resolve failures before continuing. It neither installs the plugin nor calls a model and does not establish desktop acceptance. Installation can finish without login, but rewriting tests require usable authentication.

   `node scripts/preflight.mjs --json`

**Choose only one route:** section 2 for a first installation, 3 for public v1.0.0 from Git, 4 for an existing ZIP source, or 5 for private v0.7.1. Do not use `plugin remove` as an upgrade prerequisite.

### 2. First installation from the verified ZIP

Only when the inventory contains no conflicting marketplace and no enabled copy of `research-prompt-preview` from another source, run this in the verified package root:

`node scripts/install.mjs --check`

Only after it passes, run the installation command. It registers the public marketplace and installs the plugin; it is not a read-only check:

`node scripts/install.mjs`

Read any error before retrying. Continue with section 6 after success, and keep the registered directory in place.

### 3. Existing public v1.0.0: change the Git tag, keep the plugin identifier

This route applies to `codex-prompt-enhancer` registered from this public GitHub repository, including `--ref v1.0.0`. Refreshing an old tag does not select RC. Re-adding the same marketplace with a different ref conflicts. [Official test](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/marketplace_add.rs)

Complete section 1, verify the new Release/tag and assets, pass environment checks, and record the original source/ref. Running `install.mjs --check` from the new ZIP may report the existing Git source as a conflict; that does not require uninstalling the plugin. For this Git route, use the following CLI steps instead of the ZIP installer.

**Step one, only after all prerequisites above are complete:** remove this marketplace registration:

`codex plugin marketplace remove codex-prompt-enhancer`

Only after success, register the confirmed RC tag:

`codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.0.1-rc.3`

Only after registration succeeds, install the same public plugin identifier:

`codex plugin add research-prompt-preview@codex-prompt-enhancer`

Stop on any failure and restore the previous registration using section 8. `marketplace remove` removes the source registration and marketplace snapshot; **it is not `plugin remove`, which uninstalls the plugin**. Official implementation/tests retain the plugin cache, but this does not guarantee desktop draft migration. [Implementation](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [Cache test](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/plugin_cli.rs)

### 4. Existing ZIP installation: handle the new-path conflict

Keep the RC ZIP in a separate new directory and retain the old package. If `codex-prompt-enhancer` still points at the old root, the new root's `install.mjs --check` blocks rather than migrating it. Complete section 1 and record the old root, then separately perform the source-removal step in section 3. At the new package root, rerun `node scripts/install.mjs --check`. Only after it passes, run `node scripts/install.mjs` to register that root. Stop on failure and use section 8.

If keeping the existing registered path, retain a complete old package and make that directory fully match RC before checking/installing; do not mix versions or replace only selected files. Git `marketplace upgrade` does not download updates into a local ZIP directory. See [upgrading](upgrading.md#english).

### 5. Private v0.7.1: do not run the public installer directly

If the source is a private marketplace such as `doctoral-tools-local`, stop the public upgrade procedure. Its installer targets `codex-prompt-enhancer`; it neither upgrades the private source in place nor migrates drafts.

A maintainer can retain the private marketplace and `research-prompt-preview` identity and register the same `1.0.1-rc.3` package there. **Local use does not require inventing a separate `0.7.2` version.** That needs a separate catalog/path review, backups and an agreed install/reload time. If intentionally migrating to the public source, disable the old copy first, then use section 2 or 3. Never enable both copies together or assume cross-source drafts will restore automatically. See [upgrading](upgrading.md#english).

### 6. Verify the version, then reopen normally

Run `codex plugin list --json` and check this plugin's source, `1.0.1-rc.3` version and enabled state. A ZIP filename alone is not installation evidence. Save drafts, quit the intended desktop normally, allow it and its exiting helpers to finish, then reopen and ask “Open the prompt enhancer panel” in the test chat. Do not kill all Codex processes, clear caches or relaunch repeatedly. An already-open panel does not replace its code automatically; reload/reopen it.

Keep the main chat and persistent right-side panel workflow. The panel updates context across turns without a separate browser window or third-party model API. It only rewrites, preserves originals/undo, and requires manual sending after adoption. CLI/auth checks do not prove successful inference or resolve the desktop startup dialog.

### 7. Test with synthetic content

Start with: “Please rewrite this question clearly: which checks are missing from the synthetic ALPHA-21 workflow? Do not perform those checks.” Confirm that the result is a proposed question. Then follow the [desktop acceptance checklist](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/desktop-acceptance.md) for context across turns, new originals, restore/undo, languages, cancellation, unsent draft adoption and model/token labels.

On failure, run `node scripts/diagnose.mjs --json` from the package root and copy safe diagnostics from the panel's model/usage details. Label terminal and panel evidence separately. Record desktop/CLI/Node/plugin versions, elapsed time, error category and stage. Do not publish originals, complete chats, authentication or proxy configuration. A successful second launch, a few passing checks or automated tests are not full acceptance. [Troubleshooting](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.1-rc.3/docs/troubleshooting.md)

### 8. Return to the previous public v1.0.0

Save RC panel content, keep the RC package, and confirm that the [v1.0.0 Release](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.0.0) and recorded original source are available. **v1.0.0 retains its known Windows npm launcher defect; rollback is not a fix for timeouts or the desktop dialog.** Full desktop testing of draft/settings rollback is also outstanding.

For Git, remove only the RC marketplace registration using section 3's first step if it still exists; skip removal if already absent. Check the result, then separately run:

`codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.0.0`

After registration succeeds, run `codex plugin add research-prompt-preview@codex-prompt-enhancer`, verify the version and reopen normally as in section 6. For ZIP, after removing the RC registration, re-register the retained old root using `codex plugin marketplace add "<SAVED_V100_ROOT>"` with the placeholder replaced, then install the same plugin identifier. The old v1.0.0 ZIP does not contain the new preflight/diagnostic scripts. Restore private sources from their recorded catalog; do not apply these public-source commands to them.

**Reporting results:**Include versions, installation route (first install/Git upgrade/ZIP path change), **PASS / FAIL / NOT TESTED** for each check, exact errors and redacted screenshots. Required checks that fail or remain untested prevent promotion to stable v1.0.1. Publishing a Pre-release gathers that evidence; it does not establish it.
