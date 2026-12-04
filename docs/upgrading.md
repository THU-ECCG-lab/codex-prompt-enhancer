# Upgrading / 升级指南

[简体中文](#简体中文) · [English](#english) · [README](../README.md)

## 简体中文

**版本边界（2026-12-04）：正式 Latest 仍为 v1.0.0；v1.0.1-rc.3 是需要主动选择的 GitHub Pre-release，未完成独立真实桌面验收，正式 v1.0.1 仍暂缓。**测试 RC 请优先按[测试安装指南](testing-rc3.md#简体中文)操作；这里解释一般升级路径。main 保留稳定版程序，RC 位于独立发布分支与标签，不能通过刷新 main 得到 RC。

### 先确认目标、保存内容

1. 先到 [Releases](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases)确认所选版本、标签和发布说明确实存在，并明确它是正式版还是主动选择的 Pre-release。不要把未发布的本地包、默认分支的新提交或示例标签当成已发布升级。ZIP 用户先下载命名的预构建附件并核对该 Release 的 SHA-256，保留当前可用包和恢复路径。
2. 在与目标桌面相同的 Codex 环境中运行下面的只读命令，记录当前 CLI 版本、插件版本、来源名称、Git ref 或本地根目录，以及启用状态。终端另设 `CODEX_HOME` 不证明正在运行的桌面已经切换或隔离。不要公开完整环境或配置输出。

   ```powershell
   codex --version
   codex plugin marketplace list --json
   codex plugin list --json
   ```

3. 复制保存重要原文、增强稿、固定约束和主聊天中尚未发送的草稿，记录主题、语言、模型及推理强度。等待当前增强完成或主动取消；升级期间不要继续编辑旧面板。
4. 下列命令按本次核对的 `codex-cli 0.171.0-alpha.13.2` help 和官方源码说明。若你的 CLI 不支持这些命令、来源受组织配置管理，或清单与预期不符，先停止核对，不手工删除缓存或整份配置。

### 按原安装来源选择

**A. 同一公开 Git 来源，未固定标签／跟踪分支。**确认该分支已经包含选定正式版本的预构建插件，且没有夹带你不准备安装的候选代码；否则使用 B 切换到正式标签。`upgrade` 刷新已登记的来源，不会替你选择或验证正式 Release。条件满足后，只刷新本项目，再安装并核对版本：

```powershell
codex plugin marketplace upgrade codex-prompt-enhancer
codex plugin add research-prompt-preview@codex-prompt-enhancer
codex plugin list --json
```

不要省略 marketplace 名称：不带名称会刷新全部 Git marketplace。本次 CLI 的子命令是 `marketplace upgrade`，不是 `plugin update` 或 `marketplace update`。[官方命令实现](https://github.com/openai/codex/blob/main/codex-rs/cli/src/marketplace_cmd.rs)

**B. 同一公开 Git 来源，固定在 `v1.0.0` 等标签。**刷新会继续使用该来源的 ref，不会自动跳到另一版本。直接用不同 `--ref` 再次添加同名 marketplace 也会冲突，官方有[对应测试](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/marketplace_add.rs)。在完成前述 Release 确认、备份和来源记录后，需要重新登记该 marketplace，再安装同一个插件标识。

以下是**不可直接执行的命令模板**。只有在选定 Release 已存在、且你明确接受其正式／预发布状态时，才逐项替换占位符并执行；`<EXISTING_PUBLISHED_RELEASE_TAG>` 必须来自该 Release，`<RECORDED_MARKETPLACE_NAME>` 必须是已核对的 `codex-prompt-enhancer`，不能改成其他来源。

```text
codex plugin marketplace remove <RECORDED_MARKETPLACE_NAME>
codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref <EXISTING_PUBLISHED_RELEASE_TAG>
codex plugin add research-prompt-preview@codex-prompt-enhancer
codex plugin list --json
```

每一步成功后才继续。若重新添加失败，停止并按事先记录的原来源和 ref 恢复登记；不要继续卸载插件或清空存储。这里的 `marketplace remove` 移除来源登记及其 marketplace 快照，**不同于 `plugin remove` 卸载插件**。官方实现及测试保留了已安装插件缓存，但这不是桌面草稿迁移保证。[移除来源实现](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [保留插件缓存的测试](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/plugin_cli.rs)

**C. Release ZIP，继续使用同一已注册根目录。**先校验新正式包，保存旧包，并确认注册的是哪个目录。让该目录完整对应新包，再运行 `codex plugin add research-prompt-preview@codex-prompt-enhancer` 并核对版本；本地目录不通过 Git `upgrade` 下载更新。不要只覆盖几个文件或混用两个版本。解压根目录应同时包含 `.agents` 和 `plugin`；不要把个人资料或草稿存进插件程序目录。

**D. ZIP 解压到新目录，或在 ZIP 与 Git 来源之间切换。**同名 marketplace 的不同路径／来源会冲突，不能直接重复 `add` 覆盖。保留旧目录，先校验新包并记录旧登记，再按 B 的分步方式重新登记来源；添加 ZIP 时用 `codex plugin marketplace add "<VERIFIED_EXTRACTED_ROOT>"` 替代 Git 添加步骤。占位路径必须替换为已校验且包含 `.agents` 和 `plugin` 的根目录。rc.3 预发布包的 `scripts/install.mjs` 会阻止同名 marketplace 换目录，不会自动迁移；v1.0.0 不提供该预检功能。不要删除旧包来绕过冲突。

**E. 私有／旧本地 marketplace 迁移到公开来源。**先保存重要内容，停用旧来源插件，再按公开来源安装说明启用新来源；不要同时启用两份 `research-prompt-preview`。marketplace 名称参与插件标识，不能把私有来源当成同一公开插件的普通升级。候选安装器会阻止另一个来源仍启用的情况，不会替你停用或迁移。草稿和设置可能无法跨宿主存储范围自动恢复；保留旧来源直到新环境核对完成，不必先卸载。若只是同一个公开 marketplace 换 ZIP 路径，使用 D。[官方插件启停说明](https://learn.chatgpt.com/docs/plugins#plugin-browser-in-codex-cli)

### 配置、草稿与重开边界

v1.0.0 与当前修复候选保持插件名 `research-prompt-preview`、公开 marketplace 名 `codex-prompt-enhancer`，以及草稿键 `research-prompt-preview:v1:<scope>`、偏好键 `research-prompt-preview:preferences:v1`、语言键 `research-prompt-preview:language:v1`。草稿继续写入 schema 5，并接受 schema 1–5；绑定同一聊天、宿主提供同一存储范围时，代码可以读取兼容的已保存记录。这是代码兼容性证据，**不是已完成桌面升级验收**。来源、路径、宿主存储分区变化或面板未稳定绑定聊天时，不能保证自动恢复。[存储键](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.0/src/ui/app.js) · [偏好格式](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.0/src/ui/preferences.mjs) · [草稿格式](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.0/src/ui/state.mjs)

已审阅的来源登记／插件安装实现针对 marketplace 和插件配置、程序缓存，并未把删除登录凭据作为升级步骤；本指南不要求重新登录、删除认证、重置代理或替换整份 `config.toml`。这不代表以后任何 CLI／宿主版本都不会影响配置，CLI 登录可用性仍须按需要单独检查。[官方来源移除实现](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [插件安装实现](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/manager.rs)

升级成功后核对插件版本，再正常完全退出目标 Codex 桌面实例，等待它及正在退出的辅助进程自然结束后重新打开。不要强制结束所有 Codex 任务、清缓存或快速连续重开。已打开的旧面板不会自动换成新代码，需要重新加载／打开面板；回到原聊天核对原文、候选稿、固定约束、设置和上下文绑定。增强仍只改写问题、保留恢复与撤销，采用后仍由你手动发送。正常退出后等待是启动问题的社区临时建议，不是已确认修复，也不保证消除弹窗或超时。[用户反馈](https://github.com/openai/codex/issues/62722#issuecomment-7054637686) · [等待也可能无效](https://github.com/openai/codex/issues/62722#issuecomment-7195863383)

## English

**Release boundary (2026-12-04): stable Latest remains v1.0.0; v1.0.1-rc.3 is an opt-in GitHub Pre-release without completed independent desktop acceptance. Stable v1.0.1 is still on hold.** For RC use the [test installation guide](testing-rc3.md#english); this document explains general upgrade paths. main retains the stable runtime; RC is on its own release branch/tag, so refreshing main does not select RC.

### Confirm the target and preserve your work

1. First verify that the selected version, tag and release notes actually exist, and distinguish stable releases from an intentionally selected Pre-release on [Releases](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases). An unpublished local package, a newer default-branch commit or an example tag is not a published upgrade. ZIP users should download the named prebuilt asset, verify its published SHA-256, and keep the working package and a recovery path.
2. Run these read-only commands in the Codex environment used by the intended desktop. Record the CLI and plugin versions, marketplace name, Git ref or local root, and enabled state. Setting `CODEX_HOME` in a terminal does not establish that a running desktop has switched environment or is isolated. Do not publish complete environment or configuration output.

   ```powershell
   codex --version
   codex plugin marketplace list --json
   codex plugin list --json
   ```

3. Copy important originals, rewrites, standing instructions and unsent main-chat drafts. Record theme, language, model and reasoning effort. Let an active rewrite finish or cancel it, and avoid editing the old panel during the upgrade.
4. These commands were checked against `codex-cli 0.171.0-alpha.13.2` help and official source. If your CLI lacks them, the source is organization-managed, or the inventory differs from expectations, stop and investigate instead of deleting caches or replacing the configuration file.

### Choose the path that matches your installation

**A. Same public Git source, unpinned or tracking a branch.** Confirm that the branch contains the chosen formal release's prebuilt plugin and no candidate changes you do not intend to install. Otherwise use B to select its release tag. `upgrade` refreshes the registered source; it does not select or validate a formal Release for you. Once those conditions hold, refresh only this marketplace, install and verify:

```powershell
codex plugin marketplace upgrade codex-prompt-enhancer
codex plugin add research-prompt-preview@codex-prompt-enhancer
codex plugin list --json
```

Keep the marketplace name: omitting it refreshes all configured Git marketplaces. The checked CLI uses `marketplace upgrade`, not `plugin update` or `marketplace update`. [Official command implementation](https://github.com/openai/codex/blob/main/codex-rs/cli/src/marketplace_cmd.rs)

**B. Same public Git source, pinned to a tag such as `v1.0.0`.** Refreshing keeps that source's ref; it does not jump to a new version. Adding the same marketplace with a different `--ref` also conflicts, as covered by an [official test](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/marketplace_add.rs). After confirming the Release, preserving your work and recording the existing source, re-register the marketplace and install the same plugin identifier.

This is a **non-executable template**. Replace each placeholder only after the selected Release exists and you accept its stable/pre-release status. `<EXISTING_PUBLISHED_RELEASE_TAG>` must come from that Release; `<RECORDED_MARKETPLACE_NAME>` must be the verified `codex-prompt-enhancer`, not another source.

```text
codex plugin marketplace remove <RECORDED_MARKETPLACE_NAME>
codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref <EXISTING_PUBLISHED_RELEASE_TAG>
codex plugin add research-prompt-preview@codex-prompt-enhancer
codex plugin list --json
```

Continue only after each step succeeds. If re-registration fails, stop and restore the recorded original source and ref; do not proceed to uninstall the plugin or clear storage. `marketplace remove` removes the source registration and marketplace snapshot, **unlike `plugin remove`, which uninstalls the plugin**. Official implementation and tests retain the installed plugin cache; this is not a guarantee about desktop draft migration. [Source removal](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [Cache preservation test](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/plugin_cli.rs)

**C. Release ZIP, keeping the same registered root.** Verify the new formal package, retain the old one, and confirm the registered directory. Make that directory match the complete new package, then run `codex plugin add research-prompt-preview@codex-prompt-enhancer` and verify the version. A local directory does not receive downloads through Git `upgrade`. Do not replace only selected files or mix versions. The extracted root must contain both `.agents` and `plugin`; keep personal files and drafts outside the program directory.

**D. ZIP extracted to a new directory, or switching between ZIP and Git.** A different path/source with the same marketplace name conflicts; repeating `add` does not overwrite the registration. Keep the old directory, verify the new package, record the old registration, then re-register the source step by step as in B. For a ZIP, substitute `codex plugin marketplace add "<VERIFIED_EXTRACTED_ROOT>"` for the Git-add step, using the verified root containing `.agents` and `plugin`. The rc.3 Pre-release's `scripts/install.mjs` blocks a conflicting marketplace directory and does not migrate it automatically; public v1.0.0 does not provide that preflight. Do not delete the old package to bypass the conflict.

**E. Migrating from a private/older local marketplace to the public source.** Preserve important content, disable the old-source plugin, then enable the public plugin using the installation instructions. Do not enable two copies of `research-prompt-preview` together. The marketplace name forms part of the plugin identifier, so this is a source migration rather than an ordinary update of the public plugin. The candidate installer blocks another enabled source; it does not disable or migrate it for you. Drafts and settings may not transfer across host storage scopes. Keep the old source until verification is complete; uninstalling first is unnecessary. For a changed ZIP path under the same public marketplace, use D. [Official enable/disable guidance](https://learn.chatgpt.com/docs/plugins#plugin-browser-in-codex-cli)

### Configuration, drafts and restarting

v1.0.0 and the repair candidate retain plugin name `research-prompt-preview`, public marketplace name `codex-prompt-enhancer`, draft key `research-prompt-preview:v1:<scope>`, preference key `research-prompt-preview:preferences:v1` and language key `research-prompt-preview:language:v1`. They write draft schema 5 and accept schemas 1–5. The code can read compatible saved records when the same chat binding and host storage scope are available. This is code-compatibility evidence, **not completed desktop-upgrade acceptance**. Changes to source, path, host storage partition or an unstable panel chat binding can prevent restoration. [Storage keys](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.0/src/ui/app.js) · [Preferences](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.0/src/ui/preferences.mjs) · [Draft format](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/blob/v1.0.0/src/ui/state.mjs)

The reviewed registration/installation implementation operates on marketplace and plugin configuration and program caches; deleting login credentials is not an upgrade step. This guide does not require signing in again, deleting authentication, resetting proxies or replacing all of `config.toml`. It is not a guarantee about every future CLI/host version; check CLI authentication separately if needed. [Official source-removal implementation](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [Plugin installation implementation](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/manager.rs)

After successful installation, verify the plugin version, quit the intended Codex desktop instance normally, and wait for it and its exiting helpers to finish naturally before reopening. Do not force-stop all Codex tasks, clear caches or relaunch repeatedly. An already-open panel does not replace its code automatically: reload/reopen it, return to the original chat, and check text, standing instructions, settings and context binding. Enhancement still only rewrites questions, preserves restore/undo, and requires you to send an adopted draft manually. Waiting before reopening is community advice for the startup problem, not a confirmed fix or a guarantee against dialogs or enhancement timeouts. [Community report](https://github.com/openai/codex/issues/62722#issuecomment-7054637686) · [Report that waiting can fail](https://github.com/openai/codex/issues/62722#issuecomment-7195863383)
