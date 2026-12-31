# Upgrading / 升级指南

[简体中文](#简体中文) · [English](#english) · [安装](installation.md) · [v1.2.0 Release](https://github.com/THU-ECCG-lab/codex-prompt-enhancer/releases/tag/v1.2.0)

## 简体中文

从 v1.1.1 升级到 v1.2.0 时，插件标识、偏好设置键和草稿格式继续沿用。请先复制尚未发送的重要文字，再按下方步骤更新同一安装来源。重开面板后，撤销旁会出现历史稿和快捷操作入口。窄面板中只显示图标。

ChatGPT Desktop Prompt Enhancer 原名 Codex Prompt Enhancer。仓库名和安装标识不变。目前仅支持 ChatGPT 桌面端的 Codex 本地模式。仅因显示名称不同，无需卸载或重复安装。

当前正式版为 **v1.2.0**。升级通常**不需要先卸载插件**。先下载并校验目标正式包，确认 Release／标签实际存在，保留旧包，并记录当前来源与版本：

```powershell
codex --version
codex plugin marketplace list --json
codex plugin list --json
```

保存原文、增强稿、固定约束、未发送草稿及设置。完整配置清单只留本地。新版 ZIP 根目录可先运行 `node scripts/preflight.mjs --json` 检查 CLI 环境，不安装、不调用模型；从新路径运行 `install.mjs --check` 可能因已有来源而阻断，不要靠卸载绕过。

### 同一公开 Git 来源

**已固定在旧版本标签：**刷新会继续使用旧 ref；直接用不同 ref 再添加同名 marketplace 会冲突。[官方对应测试](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/marketplace_add.rs)

确认新包、环境、备份和原 ref 记录就绪后，按下面步骤逐个执行，任何一步失败就停止：

1. 仅移除本项目的来源登记：`codex plugin marketplace remove codex-prompt-enhancer`。
2. 成功后登记正式标签：`codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.2.0`。
3. 成功后安装同一标识：`codex plugin add research-prompt-preview@codex-prompt-enhancer`。
4. 用 `codex plugin list --json` 核对来源、版本 `1.2.0` 和启用状态。

`marketplace remove` 移除来源登记与 marketplace 快照，**不同于 `plugin remove` 卸载插件**；官方实现保留已安装插件缓存，但这不保证桌面草稿迁移。[移除来源实现](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [缓存保留测试](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/plugin_cli.rs)

**跟踪 main／未固定标签：**先确认远端 main 的包是你准备安装的版本。执行 `codex plugin marketplace upgrade codex-prompt-enhancer`，成功后再执行上述第 3、4 步。不要省略来源名，否则会刷新全部 Git marketplace。若希望固定版本，使用前述标签切换流程。

### ZIP 原路径、新路径与其他来源

- **同一已注册根目录：**保留完整旧包，让该目录完整对应新版包，再按[安装指南](installation.md#简体中文)预检、安装。不要混用不同版本的文件。Git `upgrade` 不会更新本地 ZIP 目录。
- **新目录，或 ZIP 与 Git 相互切换：**同名 marketplace 会发生路径／来源冲突。先校验新包并记录旧登记，保留旧目录。仅移除本项目来源登记后，在新 ZIP 根目录重新运行 `node scripts/install.mjs --check`；通过才运行 `node scripts/install.mjs`。换到 Git 时按上面的第 2、3 步重新登记和安装。
- **另一个 marketplace 已有同名插件：**这是来源迁移，不是同一来源的普通升级。先保存内容并明确选择要保留的来源；迁移到本公开来源时停用旧副本，不能同时启用两份。安装器会阻止启用中的来源冲突，不会自动停用或迁移。若继续使用原来源，应由其维护者更新 catalog 和包路径，不能直接套用本公开安装脚本。

### 草稿、重开与回退

插件保留既有草稿／偏好格式，代码可读取同一聊天范围内的兼容记录；宿主存储范围、来源或路径改变时不能保证自动恢复。安装过程不要求删除认证、重设代理或替换整份配置。保留备份，不把程序目录当作草稿仓库。

核对新版本后正常完全退出目标桌面，等待该实例及退出中的辅助进程自然结束，再重开原聊天的面板。旧面板不会自动替换代码；检查原文、候选、固定约束和背景绑定。不要强制结束所有 Codex 进程或清空宿主存储。

若升级失败，先停止并保存当前内容，再恢复已记录的原来源。Git 回退时按前述步骤恢复升级前记录的标签，例如 `v1.0.1`。ZIP 回退时重新登记保留的旧根目录，再安装同一插件标识。回退到 v1.0.1 后可能再次出现旧版的后台退出误报。草稿回退尚待真实桌面验收。

正式发布不表示完整真实模型／桌面验收已经通过。超时请依据[故障诊断](troubleshooting.md)核对；高推理档与长输入可能增加耗时，但不能单凭超时认定原因。

## English

Version 1.2.0 keeps the v1.1.1 plugin ID, preference keys and draft format. Copy important unsent text before switching versions and follow the instructions for your existing installation source. After reopening the panel, look for History and Shortcuts next to Undo. Narrow panels show just the icons.

ChatGPT Desktop Prompt Enhancer was previously called Codex Prompt Enhancer. Its repository and installation identifiers are unchanged. Only local Codex sessions in the ChatGPT desktop app are supported. A display name change alone requires no reinstallation.

The current stable version is **v1.2.0**. You normally **do not need to uninstall the plugin first**. Download and verify the target package, confirm that the Release/tag exists, retain the old package, and record current sources and versions:

```powershell
codex --version
codex plugin marketplace list --json
codex plugin list --json
```

Preserve originals, rewrites, standing instructions, unsent drafts and settings. Keep full configuration inventories private. From the new ZIP root, `node scripts/preflight.mjs --json` checks the CLI environment without installation or inference. `install.mjs --check` from a new path may intentionally block on an existing source; do not bypass this by uninstalling.

### Same public Git source

**Pinned to an older tag:** refreshing retains the old ref; adding a different ref under the same marketplace name conflicts. [Official test](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/marketplace_add.rs)

After verifying the package/environment, preserving your work and recording the previous ref, perform these steps individually. Stop on any failure:

1. Remove only this source registration: `codex plugin marketplace remove codex-prompt-enhancer`.
2. After success, register the stable tag: `codex plugin marketplace add https://github.com/THU-ECCG-lab/codex-prompt-enhancer.git --ref v1.2.0`.
3. After success, install the same identifier: `codex plugin add research-prompt-preview@codex-prompt-enhancer`.
4. Use `codex plugin list --json` to verify source, version `1.2.0` and enabled state.

`marketplace remove` removes the registration and marketplace snapshot, **unlike `plugin remove`, which uninstalls the plugin**. Official implementation preserves installed plugin caches, but this does not guarantee desktop draft migration. [Implementation](https://github.com/openai/codex/blob/main/codex-rs/core-plugins/src/marketplace_remove.rs) · [Cache test](https://github.com/openai/codex/blob/main/codex-rs/cli/tests/plugin_cli.rs)

**Tracking main/unpinned:** first confirm that remote main contains the version you intend to install. Run `codex plugin marketplace upgrade codex-prompt-enhancer`; after success, use steps 3–4 above. Keep the source name or all Git marketplaces will be refreshed. Use the tag-switching route if you prefer a pinned version.

### ZIP paths and other sources

- **Same registered root:** retain the complete old package, make the directory match the entire new package, then check/install using [installation](installation.md#english). Do not mix versions. Git `upgrade` does not update a ZIP directory.
- **New directory, or switching ZIP/Git:** the same marketplace name conflicts across sources/paths. Verify the new package, record the old registration and retain its directory. After removing only this marketplace registration, run `node scripts/install.mjs --check` from the new ZIP root; only after it passes run `node scripts/install.mjs`. For Git, use steps 2–3 above instead.
- **Same plugin in another marketplace:** this is a source migration. Preserve content and select the intended source. Disable the old copy before migrating to this public source; never enable both. The installer blocks enabled-source conflicts and does not disable or migrate them for you. To keep the original source, its maintainer must update that catalog/package path rather than use this public installer directly.

### Drafts, restarting and rollback

The plugin retains its draft/preference format and can read compatible records in the same chat scope. Changes in host storage scope, source or path can prevent restoration. Installation does not require deleting authentication, resetting proxies or replacing the entire configuration. Keep backups and keep drafts outside the program directory.

After verifying the new version, quit the intended desktop normally, let it and its exiting helpers finish, then reopen the panel in the original chat. The old panel does not replace its code automatically. Check text, standing instructions and context binding; do not force-stop every Codex process or clear host storage.

If upgrading fails, stop, preserve current work and restore the recorded source. For Git rollback, repeat the source-switching steps with your previous tag, such as `v1.0.1`. For ZIP, re-register the retained old root and install the same plugin identifier. An earlier Windows process cleanup issue can recur on v1.0.1. Desktop verification of draft recovery after rollback remains pending.

Stable publication does not establish complete real-model/desktop acceptance. Use [diagnostics](troubleshooting.md) for timeouts; high effort and long input can increase latency, but timeout alone does not identify the cause.
