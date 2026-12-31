# Panel interactions / 面板交互

v1.2.0 · [Upgrade guide / 升级指南](upgrading.md)

## 中文

在 ChatGPT 桌面端的 Codex 本地会话中打开面板，主聊天继续对话。面板根据当前绑定聊天的近期内容增强提问。选中草稿后，请核对目标聊天，再手动发送。

| 操作 | 怎样使用 | 确认与恢复 |
| --- | --- | --- |
| 保留原词 | 在原文或增强稿中选中文字，点编辑框下方的「保留原词」 | 加入当前聊天的固定约束，不自动生成。相同约束不会重复添加，超过 1,500 字符会提示 |
| 历史稿 | 从「撤销」旁的时钟入口预览最近两个不同的文字版本，确认后点「恢复此稿」 | 只恢复两栏文字，保留当前设置、背景和约束。旧增强稿需重新核对，恢复可撤销 |
| 快捷操作 | 点「快捷」跳转到约束、上下文、改动、用量或设置 | 只定位，不生成或发送。窄面板可能只显示图标 |
| 模型搜索 | 多个模型可用时，点下拉框旁的放大镜，按名称或 ID 筛选。方向键移动，Enter 选择，Esc 收起 | 只修改下次增强配置。实际调用记录继续显示原有证据 |
| 原文与增强稿 | 单击标签或用方向键切换，保留原有的滑动回弹。点「展开对照」并排或上下查看 | 展开「改动与假设」核对加减标记、改写说明和需要确认的假设 |
| 聊天背景变化 | 点提示查看背景。需要时重新增强，或在确认内容后保留此稿 | 查看背景不等于已核对。旧稿在确认前无法采用 |
| 生成和采用 | 按钮内的进度条表示正在处理。生成完成时出现星芒，草稿写入获确认后显示「已加入 · 未发送」 | 仅复制到剪贴板时显示「已复制」。只有你能决定何时发送 |
| 取消与复制 | 取消结果会区分已停止等待和未确认。复制成功有短暂反馈，页首有足够空间时蓝蝶扇动一次 | 停止等待不代表后台进程全部退出。若出现后台暂停警告，按提示恢复 |

## English

Open the panel in a local Codex session in the ChatGPT desktop app. Continue the main conversation while preparing the next question. Check the destination chat and send manually.

| Action | How to use it | What to expect |
| --- | --- | --- |
| Keep term | Select a phrase in either editor and choose **Keep term** below the text. | The panel adds a standing instruction to the current chat. It skips exact duplicates, checks the 1,500-character limit and starts no rewrite. |
| History | Open the clock next to Undo. Preview up to two recent distinct text pairs and choose **Restore text**. | Current settings, context and instructions stay in place. Review a restored rewrite before using it. Undo remains available. |
| Shortcuts | Jump to instructions, context, review, usage or settings. Narrow panels show icons. | Navigation never generates or sends a message. |
| Find model | With multiple models available, use the magnifier to filter by name or ID. Use the arrows, Enter or Escape. | A new selection applies to future requests. Previous usage and model evidence stay intact. |
| Compare | Switch editors with the tabs or arrow keys. Expand both views side by side or stacked. | Review the marked changes and assumptions before using a rewrite. |
| Context change | Open the context notice, then regenerate or explicitly acknowledge the reviewed draft. | Reading the notice alone does not unlock a stale draft. |
| Generate and adopt | Indeterminate bars show work in progress. A sparkle marks an accepted result. **Added · Unsent** follows confirmed draft delivery. | Clipboard-only delivery says **Copied**. Check the target and send manually. |
| Cancel and copy | Cancellation reports the status of your request. A successful copy briefly animates the header butterfly when space permits. | Stopping a wait does not establish that all background work has stopped. Follow any recovery warning. |

## Motion and resources / 动效与资源

The panel reuses the current chat’s bounded undo history. Closing the preview removes its text from the document. The bundle contains 15 selected [Kubai Icons](https://github.com/kubai087/kubai-icons) and their runtime, with the [MIT notice](../third-party-licenses/kubai-icons%400.33.1/LICENSE) included. No icon CDN, external fonts or animation service is needed. The system reduced-motion preference disables movement.

历史稿复用当前聊天已有的撤销记录，收起预览即移除预览文字。插件内置 13 枚线性图标、2 枚双色图标及所需运行代码。无需外部图标服务，系统开启减少动态效果时保留静态反馈。

The editing flows were independently implemented with interaction references from [Lumno Web](https://github.com/kubai087/lumno-web), [Lumno Extension](https://github.com/kubai087/lumno-extension) and DesignBookmark’s [segmented control](https://designbookmark.com/motion/segmented-control) and [loading feedback](https://designbookmark.com/motion/loading-success).
