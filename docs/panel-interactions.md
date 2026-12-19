# Panel interactions / 面板交互

v1.1.1 · [Upgrade guide / 升级指南](upgrading.md)

| 操作 / Action | 反馈 / Feedback | 行为边界 / Boundary |
| --- | --- | --- |
| 原文与增强稿切换 / Editor tabs | 滑块拉伸并越过目标后回弹，约 720 ms 收敛 / Stretch and spring overshoot | 不复制编辑器，不改变原文或选择范围 / Editors and originals remain intact |
| 展开上下文、约束、设置、用量 / Disclosures | 支持的宿主按弹簧曲线开合，约 620 ms 收敛 / Spring release and settle | 关闭时内容不可交互，减少动态效果时立即切换 / Closed content is inert; reduced motion is immediate |
| 收起、展开面板 / Panel toggle | 保留标题和状态，正文短暂收拢或展开 / Header stays visible | 编辑内容、生成和上下文工作方式保留 / Does not erase text or cancel work |
| 展开对照 / Compare | 箭头说明开合状态，两个编辑器按空间排列 / Chevron and responsive editors | 窄侧栏上下排列 / Stacked in a narrow panel |
| 生成、更新背景、采用草稿 / Pending actions | 生成和采用按钮内显示流动进度条，文字保持可读 / In-button indeterminate bars | 不预设进度、不提前显示成功 / No invented progress or premature success |
| 采用完成 / Adoption success | 进度条填满并显示勾选 / Fill on confirmed completion | 仅加入草稿，仍由用户手动发送 / Draft only; manual send |
| 恢复、撤销、新问题 / Edit actions | 操作说明淡入 180 ms / Brief notice fade | 正文不跳动，不额外调用模型 / No text animation or model invocation |

## Design references / 设计参考

Independent implementation inspired by the interaction descriptions of [Expand card](https://designbookmark.com/motion/expand-card), [Sidebar collapse](https://designbookmark.com/motion/sidebar-collapse), [Loading to success](https://designbookmark.com/motion/loading-success) and [Segmented control](https://designbookmark.com/motion/segmented-control).

动效参考以上示例。进度条仅表示正在处理，成功后填满。

## Resource choices / 资源取舍

- Native CSS for disclosures, indicators and button feedback. A one-shot Web Animations effect acknowledges explicit edit actions and is cancelled when complete.
- No new dependency, animation loop, layout observer, copied editor or extra draft history.
- Expanding real content requires short layout work during the 620 ms transition. This is deliberate: surrounding controls move with the content rather than jumping. It is not an idle background task.
- Optional size transitions require CSS feature support. Older hosts retain native controls and the simpler opening effect. The system reduced-motion preference disables movement.
- Synthetic Chrome checks cover 320–820px in Chinese and English, rapid reversal, keyboard/focus isolation, reduced motion, native fallback and 40 disclosure changes. Listener count stayed constant; idle animations returned to zero. Heap measurements include the fixture and are not a production RAM limit.

展开真实内容时，浏览器会在约 620 ms 内重新排版，这是让后续控件平滑让位的代价；空闲时不持续计算。未新增依赖、循环动画、尺寸监听器或草稿副本。系统“减少动态效果”开启时立即切换。浏览器不支持增强动画时保留原生操作。
