# Examples / 使用案例

These examples show the intended editing boundary. They are hand-written illustrations, not saved user chats, model benchmarks or guaranteed output templates.

以下示例用于说明改写边界，均为人工编写的示意内容，不是真实用户聊天、模型测评或固定输出模板。一个已经清楚的问题可以保持原样；增强不要求把问题写得更长。

## 1. Review a workflow / 审查工作流

**Original**

> Review this workflow against the requirements we agreed on. Don't edit any files.

**Illustrative rewrite**

> Please review the current workflow against the requirements already confirmed in this chat. Explain any mismatches you find, and identify any missing information that prevents a conclusion. Do not edit files.

**原文**

> 按我们已经确认的要求，看看这个工作流有什么问题。不要改文件。

**示例增强稿**

> 请依据当前对话中已确认的要求，审查现有工作流，说明发现的不一致之处；若缺少影响判断的信息，请明确指出。不要修改文件。

The rewrite does not add implementation, a deadline, a report file or an instruction to run the workflow. It also does not infer that “do not edit files” means a separate prohibition on every possible action. Only the stated task and constraints are preserved.

这里保留“审查”与“不改文件”，不擅自增加实施任务、截止时间、报告文件或运行指令，也不把原文没有说的限制补成已确认要求。

## 2. Missing context / 缺少背景

**Original**

> Which method is better?

If the linked context clearly names the methods and the comparison criteria, the rewrite can refer to them. If it does not, a useful result should identify the missing methods or criteria as a question to clarify. It should not invent two methods or silently choose an evaluation metric.

**原文**

> 哪种方法更好？

若已绑定背景明确给出比较对象与标准，改写可以据此消除指代不清。若背景不足，应把方法名称或评价标准列为待澄清项，不应自行编出两种方法或替用户确定标准。

## 3. Preserve numbers and uncertainty / 保留数字与不确定性

**Original**

> Explain why the records show 1.20 and 1.2 differently. These are unverified values; don't change them.

**Illustrative rewrite**

> Please explain the difference in how the current records display 1.20 and 1.2. Both values are unverified. Keep them unchanged.

**原文**

> 解释一下记录里1.20和1.2为什么显示不同。这些值还没核实，不要改动。

**示例增强稿**

> 请解释当前记录中1.20与1.2的显示差异。两者均为尚未核实的值，请保留原值，不作修改。

The plugin's local change hints can help flag differences in numbers or intent, but you remain responsible for checking the rewrite.

本地变化提示有助于发现数字或意图变化，仍需由你核对增强稿。

## 4. Keep the same panel between turns / 在同一面板继续下一轮

After sending an adopted draft and receiving a reply in the main chat, enter the next question in **Original**. You do not need to reopen the panel or click **New question** first. With a supported linked local chat, recent completed context is checked while the panel is visible and again before generating or adopting.

If new context makes the existing candidate stale, regenerate or explicitly review it. Changing a space is not a substitute for review. Restore applies to the original for the current enhancement; undo can recover earlier editing states.

采用后手动发送，并在主聊天收到回复后，可直接在“原文”栏写下一问，无需每轮重开，也无需强制先点“新问题”。支持的本机聊天绑定会在面板可见时检查近期已完成对话，生成和采用前再核验。

新背景使旧候选待核对时，应重新生成或明确核对，不能以添加一个空格代替。恢复对应本次增强的原文；撤销可找回先前编辑状态。

## 5. Interface language is independent / 界面语言独立切换

Choosing **English** in **Appearance & model → Interface language** changes controls and status text. A Chinese original remains Chinese, and an existing Chinese rewrite is not translated. Generating a new rewrite still follows the original language.

在“外观与模型 → 界面语言”选择English，只改变按钮、标签和状态文案。中文原文与已有中文增强稿保持原样；下一次生成仍跟随原文语言。

## Screenshots / 截图

All screenshots use synthetic content.

| View / 视图 | Image / 图片 |
| --- | --- |
| Chinese panel / 中文面板 | [panel-zh.png](images/panel-zh.png) |
| English panel / 英文面板 | [panel-en.png](images/panel-en.png) |
| Dark comparison / 深色对照 | [panel-dark.png](images/panel-dark.png) |
