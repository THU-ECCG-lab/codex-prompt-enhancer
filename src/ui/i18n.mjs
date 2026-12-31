import {normalizeLanguage} from './preferences.mjs';

// Interface copy only. User text and model-generated content never enter this dictionary.
const copy = new Map(Object.entries({
  '已停止本次等待，原文已保留。':'Stopped waiting. Original kept.',
  '本次结果已作废，停止请求未确认。':'Result discarded. Stop not confirmed.',
  '已取消准备，未发起新的增强请求。':'Preparation cancelled. No new request.',
  '正在停止本次请求…':'Stopping this request…',
  '草稿写入未确认。':'Draft delivery not confirmed.',
  '原词已加入固定约束，未调用增强。':'Term added to instructions. No generation requested.',
  '固定约束中已有此词。':'Already in the instructions.',
  '超过 1500 字符，未更改固定约束。':'The 1,500 character limit would be exceeded. Instructions unchanged.',
  '无法确保可撤销，已保留当前稿。':'Unable to ensure undo. Current draft kept.',
  '已恢复历史文字，请核对后再采用。可撤销。':'Text restored. Review before using. Undo is available.',
  '提问增强':'Prompt enhancer','界面语言':'Interface language','增强稿跟随原文语言；切换界面不调用模型。':'Rewrites follow the original language. Switching the interface does not call a model.',
  '原文':'Original','增强稿':'Rewrite','候选稿':'Rewrite','原始提问':'Your original question','你的原话':'Your original question','增强候选稿':'Proposed rewrite','保留原话':'Original preserved','可编辑':'Editable',
  '重新连接':'Reconnect','持续打开':'Keep open','展开面板':'Expand panel','收起面板':'Collapse panel','展开对照':'Compare','收起对照':'Close comparison','更新背景':'Refresh context',
  '恢复原文':'Restore original','撤销':'Undo','新问题':'New question','取消':'Cancel','生成增强稿':'Generate rewrite','采用为草稿':'Use as draft','复制候选稿':'Copy rewrite',
  '已核对，保留此稿':'Reviewed — keep this draft','复制完整原文':'Copy full original','复制完整候选':'Copy full rewrite','复制取回原记录':'Copy saved record','重新生成另一版':'Generate another version',
  '停顿后自动增强':'Auto-enhance after pause','固定约束':'Standing instructions','上下文':'Context','改动与假设':'Changes & assumptions','草稿与占用':'Drafts & memory','外观与模型':'Appearance & model',
  '项目':'Project','范围':'Scope','使用项目规则与当前阶段':'Use project rules and current stage','自动更新本聊天背景（每 10 秒）':'Update this chat context every 10 seconds','已取得的聊天背景':'Available chat context','你的补充背景':'Your additional context',
  '本聊天一直保留的目标和边界':'Goals and boundaries kept for this chat','新增':'Added','删除':'Removed','与本次输入对比':'Compared with this input','改写说明':'What changed','需要留意的假设':'Assumptions to review',
  "high / xhigh / max 等高强度或较长原文、上下文可能导致增强超时。可降低到 low / medium、精简文本，或换用其他可用模型。":"High effort (high / xhigh / max), long originals or large context may lead to a timeout. Try low / medium, shorten the text, or choose another available model.",
  '外观':'Appearance','增强模型':'Rewrite model','下次请求模型':'Next request model','推理强度':'Reasoning effort','跟随系统':'System','浅色':'Light','深色':'Dark','无':'None','最低':'Minimal','低':'Low','中':'Medium','高':'High','很高':'Extra high','最高':'Maximum','模型默认':'Model default',
  '连接中':'Connecting','已连接':'Connected','待配置':'Setup required','未连接':'Disconnected','正在检查连接。':'Checking the connection.','正在连接聊天背景…':'Connecting to chat context…',
  '只预览，不自动发送':'Preview only · never sent automatically','候选稿已就绪 · 尚未发送':'Rewrite ready · not sent','正在增强，可稍后展开查看':'Generating — you can expand this panel later','输入或配置已更新，候选稿待核对':'Input or settings changed — review the draft',
  '生成时保存当前这条原文':'The exact original is saved when generating','本次增强原文已保留，可恢复':'This original is preserved and can be restored','正在整理你的问题…':'Rewriting your question…','原话、背景或模型有变化，需重新核对':'Original, context or model changed — review again','候选稿 · 尚未发送':'Proposed rewrite · not sent','尚未生成':'No rewrite yet',
  '自动增强已开启':'Auto rewrite on',
  '候选稿可编辑。':'Review and edit the rewrite.',
  '更新背景…':'Updating context…','正在增强…':'Generating…','正在核对背景…':'Checking context…','已加入草稿':'Added to draft','已复制':'Copied','生成后查看':'Available after generation',
  '尚无聊天背景。':'No chat context available yet.','当前面板':'This panel','已提供项目快照':'Project snapshot available','未提供项目背景':'No project context','快照时间未提供':'Snapshot time unavailable',
  '草稿按绑定的聊天保存':'Drafts are saved for the linked chat','草稿按本面板保存，可恢复':'Drafts are saved for this panel and can be restored','未提供摘要':'No summary yet',
  '采用后复制，由你粘贴并手动发送。':'Copies the rewrite for you to paste and send manually.','仅加入当前活动聊天草稿。请核对聊天，再手动发送。':'Adds to the currently active chat draft. Check the chat, then send manually.',
  '候选稿已复制 · 尚未发送':'Rewrite copied · not sent','草稿已准备 · 待你发送':'Draft ready · waiting for you to send',
  '当前客户端未能保存设置，本次选择仍有效。':'Settings could not be saved. Your selection still applies to this panel.',
  '模型配置已更新。现有候选仍保留；点击“生成增强稿”使用新配置。':'Model settings updated. Your draft is preserved; generate again to use the new settings.',
  '未取得模型配置':'Model settings unavailable','未取得可选模型':'No model options available','正在读取可选模型…':'Loading model options…','待模型信息':'Waiting for model details','（仅配置）':' (configuration only)',
  '模型可选列表不代表本次调用已获服务确认。':'An available model is not proof of which model served this request.',
  '模型列表由当前测试或宿主提供。':'Model options are provided by the current test or host app.',
  '尚未读取模型目录，当前只显示配置模型。':'The model catalog has not loaded; only the configured model is shown.',
  'API 模式仅使用服务端配置模型。':'API mode uses only the model configured on the server.',
  '来自当前登录的模型目录；列出不等于已逐一调用验证。高推理强度通常更慢；本插件不启用自动任务分派。':'From the signed-in model catalog; listed models have not each been verified by a call. Higher reasoning effort is usually slower. This enhancer does not enable automatic task delegation.',
  '暂时无法读取模型目录，仅保留当前配置模型；未验证其他模型权限。':'The model catalog is unavailable. Only the configured model is kept; access to other models is unverified.',
  '所选模型不在当前目录中，请重新打开面板刷新模型列表。':'The selected model is not in the current catalog. Reopen the panel to refresh model options.',
  '所选推理强度不适用于当前模型，请重新选择。':'The selected reasoning effort is not supported by this model. Choose another setting.',
  '之前保存的模型配置不在当前可选范围内，已显示默认配置；请确认后再生成。':'The saved model settings are unavailable. Review the displayed defaults before generating.',
  '之前保存的模型配置当前不可选。请展开“外观与模型”确认新配置，再生成候选。':'The saved model is unavailable. Open Appearance & model and review the settings before generating.',
  '写下问题，先生成一份可审阅的增强稿。':'Write your question, then generate a rewrite to review.','请配置增强服务。原文编辑与复原仍可使用。':'Set up the rewrite service. Editing and restoring the original remain available.',
  '持续面板 · 采用后保持打开':'Persistent panel · stays open after use','可用“持续打开”切换到应用面板':'Use Keep open to move into the app panel',
  '模型设置只影响本插件，不改变主聊天。切换后点击“生成增强稿”才会调用。':'Model settings affect only this enhancer, not the main chat. A call occurs only when you generate.',
  '仅记录增强调用，不包括主聊天和后续正式任务。':'Shows enhancer calls only, excluding the main chat and later tasks.',
  '原文已更新；上一请求的结果不会覆盖它，结束或取消后可再次生成。':'Original updated. The earlier result cannot overwrite it; generate again after it finishes or is cancelled.',
  '原文已更新，下一次生成使用当前内容；上一稿可通过撤销恢复。':'Original updated. The next rewrite uses this input; Undo can restore the previous draft.',
  '增强稿生成后，会在这里显示实际文字差异。':'The actual text differences appear here after generation.','暂无改写说明。':'No change notes available.','模型未列出额外假设，请仍核对问题范围。':'The model listed no extra assumptions. Still check the scope.','生成后检查补充假设。':'Review added assumptions after generation.',
  '未发现规则能识别的变化，仍需你核对。':'No rule-based changes detected. Please still review the text.',
  '内容超出请求范围：原文 20000、候选 30000、固定约束 1500 字符。完整文字仍保留，请复制后精简；不会自动截断。':'Limits: 20,000 original characters, 30,000 rewrite characters and 1,500 standing-instruction characters. Full text is preserved; copy it before shortening. Nothing is silently truncated.',
  '本次 12000 字符聊天背景预算内：固定约束与补充优先保留，背景前部已截短，保留近期对话。':'Within the 12,000-character context budget: standing instructions and your notes are preserved first; older context is shortened to keep recent dialogue.',
  '固定约束仅作用于本聊天，随近期背景自动更新而保留；共用 12000 字符聊天背景预算。':'Standing instructions apply only to this chat and survive context updates. They share the 12,000-character chat-context budget.',
  '只作用于本聊天。':'Applies only to this chat.',
  '仅作用于本聊天。更换新问题仍保留；自动背景更新不会覆盖。超过上限会提示，不截断原文。':'Only for this chat. Kept across new questions and automatic context updates. Over-limit text is flagged, never silently truncated.',
  '每10秒检查近期已完成对话；生成和采用前重新读取。更新不调用增强模型，手工补充保留。长背景截短时会提示。':'Checks recent completed turns every 10 seconds and again before generation or adoption. Context updates do not call the rewrite model; your notes are preserved. Truncation is disclosed.',
  '意图变化由本地规则提示，可能误报或漏报，不作自动裁决。':'Local rules flag possible intent changes. They can miss or misidentify changes and do not make decisions.',
  '原文与撤销保留在本机。保存失败时请在关闭前复制；本面板不自动清理历史聊天的本地记录。':'Originals and undo history stay on this device. If saving fails, copy them before closing. This panel does not automatically delete older chat records.',
  '数字或单位有变化，请核对数值、范围与量纲。':'Numbers or units changed. Check values, ranges and dimensions.',
  '否定或限制措辞有变化，请核对哪些动作仍被禁止。':'Negations or restrictions changed. Check which actions remain prohibited.',
  '可能从讨论或审查变成实施，请核对任务权限。':'Discussion or review may have become an instruction to act. Check the authorized scope.',
  '可能把计划或待验证内容写成已完成，请核对证据状态。':'Planned or unverified work may be described as completed. Check the evidence status.',
  '文字超过请求范围，暂不扫描意图变化；请保留完整原文并精简后核对。':'Text exceeds the request limit, so intent checks are paused. Keep the complete original and review a shorter version.',
  '已更新本聊天背景；原文和手工补充已保留，旧候选需重新核对。':'Chat context updated. The original and your notes are preserved; review the earlier draft again.',
  '已更新本聊天背景；原文和手工补充已保留。':'Chat context updated. The original and your notes are preserved.',
  '后台进程已退出，连接还在关闭，请稍后更新背景。':'The background process has exited. Its connection is closing. Try Refresh context shortly.',
  '背景已检查；没有新增模型调用。':'Context checked. No model call was added.','暂未同步，保留原背景。可点击“更新背景”重试。':'Not synced. Previous context is preserved; use Refresh context to retry.',
  '已恢复面板背景；后续聊天是否已同步请看同步状态。':'Panel context restored. Check sync status to see whether later dialogue is included.',
  '已载入打开面板时的背景。':'Loaded the context captured when this panel opened.',
  '使用已保存的背景快照；当前面板没有可读取的已绑定聊天，不会自动读取其他聊天。':'Using the saved snapshot. This panel has no readable linked chat and will not read other chats automatically.',
  '已同步绑定聊天的最近已完成对话；未读取其他聊天。':'Synced recent completed turns from the linked chat. No other chats were read.',
  '未能更新绑定聊天，已保留原背景。':'The linked chat could not be updated. Previous context is preserved.',
  '内容超出请求范围，请复制完整文字并精简后生成；没有调用模型。':'Text exceeds a request limit. Copy the full text, then shorten it before generating. No model was called.',
  '背景更新未完成，未调用模型。请点击“更新背景”后重试。':'Context could not be updated; no model was called. Refresh context and retry.',
  '正在生成预览。你可以继续修改；旧结果不会覆盖新的输入。':'Generating a preview. You can keep editing; earlier results cannot overwrite new input.',
  '输入或上下文已变化，本次旧结果已忽略。':'Input or context changed. The outdated result was ignored.',
  '已复用相同问题与背景的候选稿，新增模型调用 0 次。':'Reused a draft for the same question and context. Added model calls: 0.',
  '候选稿可编辑；核对后采用为草稿，仍需你手动发送。':'Edit and review the rewrite, then use it as a draft. You still send it manually.',
  '增强未完成，请稍后重试。':'The rewrite did not finish. Please retry later.',
  '后台队列已满，请稍后重试；原文已保留。':'The background queue is full. Retry later; your original is preserved.',
  '该请求的候选缓存已回收；原文已保留，请重新点击增强。':'This request’s cached draft has expired. Your original is preserved; generate again.',
  '等待增强的请求过多，请稍后重试；原文已保留。':'Too many requests are waiting for a rewrite. Retry later; your original is preserved.',
  '模型未返回有效的增强稿或说明过长；原文已保留，请重试。':'The model returned an invalid rewrite or overly long notes. Your original is preserved; please retry.',
  '增强输出超过大小上限；原文已保留，请缩短输入后重试。':'Rewrite output exceeded the size limit. Your original is preserved; shorten the input and retry.',
  '增强输出超过大小上限；原文已保留。':'Rewrite output exceeded the size limit. Your original is preserved.',
  '增强响应单行超过大小上限；原文已保留。':'A response line exceeded the size limit. Your original is preserved.',
  '模型输出未完成；原文已保留，请缩短输入后重试。':'Model output was incomplete. Your original is preserved; shorten the input and retry.',
  '已取消增强，未调用模型。':'Generation cancelled; no model was called.','已取消排队，未调用模型。':'Queue entry cancelled; no model was called.',
  '当前聊天背景读取超时，已保留原背景。':'Reading the chat context timed out. Previous context is preserved.',
  '返回的聊天标识不一致，已停止同步。':'The returned chat ID did not match. Sync was stopped.',
  '当前聊天背景读取排队已满，请稍后重试。':'The context-reading queue is full. Please retry later.',
  '已取消本次等待；后台已收到停止请求。未返回的用量不按零计算。':'Waiting cancelled; the service received a stop request. Unreported usage is not counted as zero.',
  '已保存记录未能安全载入，未覆盖它。可复制取回原记录；当前输入请另行复制。':'The saved record could not be safely loaded and was not overwritten. Copy the saved record and your current input separately.',
  '未能保存草稿，完整原文仍在面板；请先复制。为保护未保存内容，暂不移出相关聊天草稿。':'Draft saving failed. The full original remains in the panel; copy it first. Unsaved chat drafts will not be evicted.',
  '已保存草稿未能安全载入，原始记录未覆盖；可复制取回。':'The saved draft could not be safely loaded. Its record was not overwritten and can be copied.',
  '当前最多保留三个聊天草稿；旧草稿保存失败，暂未切换，以免丢失原文。请先复制未保存的文字。':'This panel keeps at most three chat drafts. Switching was paused because an older draft could not be saved. Copy unsaved text first.',
  '无法访问剪贴板；请在对应文字框中全选复制。完整原文仍保留。':'Clipboard access failed. Select all text in the relevant editor and copy it. The complete original is preserved.',
  '暂时无法读取本地记录；原记录未删除。':'The local record cannot be read right now. It was not deleted.',
  '核对期间背景或文字有变化，请查看最新背景后再次确认。':'Context or text changed during review. Check the latest context and confirm again.',
  '已将此稿标记为核对过当前原文、背景和模型；仍需你手动采用和发送。':'This draft is marked as reviewed for the current original, context and model. Adoption and sending remain manual.',
  '自动预览已开启：停顿 3 秒后生成，调用间隔至少 8 秒，仍需手动采用。':'Auto-preview enabled: generates after a 3-second pause, at least 8 seconds between calls. Adoption stays manual.',
  '自动预览已关闭，可以手动生成增强稿。':'Auto-preview disabled. Generate rewrites manually.',
  '已恢复本次增强前的原文，恢复操作未调用模型。':'Restored this request’s exact original. Restoring did not call a model.',
  '当前原文尚未生成增强稿，没有可恢复的本次原文。':'No rewrite has been generated for this input, so there is no generation original to restore.',
  '已撤销上一步，用量记录保持不变。':'Last step undone. Usage records are unchanged.',
  '可以开始新问题；之前的草稿可通过撤销恢复。':'Ready for a new question. Undo can restore the previous draft.',
  '已复制候选稿。粘贴到工作对话后，由你决定何时发送。':'Rewrite copied. Paste it into your working chat and decide when to send.',
  '已加入宿主当前活动聊天的草稿，尚未发送。请核对目标聊天和文字，再手动发送。':'Added to the app’s currently active chat draft, not sent. Check the target chat and text, then send manually.',
  '未能采用草稿，请重试。':'Could not adopt the draft. Please retry.',
  '已请求在应用内持续打开；面板位置由桌面应用安排。':'Requested a persistent in-app panel. The desktop app controls its position.',
  '增强服务暂未就绪。':'The rewrite service is not ready.','连接失败。':'Connection failed.',
  '后台已暂停':'Background paused',
  '后台进程退出未确认，已暂停增强。':'Rewriting is paused because the background process has not been confirmed stopped.',
  '无法确认后台进程已退出。请先复制原文和增强稿，然后完全退出桌面应用。重新启动后，在原聊天中打开增强面板。':'The background process has not been confirmed stopped. Copy the original and rewrite, then fully quit the desktop app. Relaunch it and reopen the panel in the original chat.',
  '无法确认后台进程已退出。请先复制原文和增强稿，然后重启本地预览服务。':'The background process has not been confirmed stopped. Copy the original and rewrite, then restart the local preview service.',
  '无法确认后台读取进程已退出，已暂停新读取。':'New context reads are paused because the background reader has not been confirmed stopped.',
  '固定约束超过 1500 字符，请精简后再生成；原文仍保留。':'Standing instructions exceed 1,500 characters. Shorten them before generating; the original is preserved.',
  '补充背景过长，请精简；固定约束不会被自动裁掉。':'Additional context is too long. Shorten it; standing instructions will not be silently truncated.',
  '先写下你想问的问题。':'Write your question first.','原文超过 20000 字符，请精简后再生成；完整原文仍保留，可复制。':'The original exceeds 20,000 characters. Shorten it before generating; the full original is preserved for copying.',
  '增强结果为空，请重试。':'The rewrite was empty. Please retry.','先生成或填写候选稿。':'Generate or write a proposed draft first.',
  '请等待当前增强完成，或取消后再采用。':'Wait for generation to finish, or cancel it before adoption.',
  '候选稿超过 30000 字符，请精简后再采用；完整内容仍保留，可复制。':'The draft exceeds 30,000 characters. Shorten it before adoption; the full text is preserved for copying.',
  '原话或上下文已改变，请重新增强，或核对后点击“已核对，保留此稿”。':'The original or context changed. Generate again, or review it and choose Reviewed — keep this draft.',
  '背景暂未更新，尚未加入草稿；请更新背景后再采用。':'Context has not updated, so no draft was inserted. Refresh context before adoption.',
  '核对期间内容有变化，尚未加入草稿；请核对后再采用。':'Content changed during review, so no draft was inserted. Review it before adoption.',
  '候选稿已变化，尚未加入草稿。':'The proposed text changed. No draft was inserted.',
  '复制脱敏诊断':'Copy safe diagnostics','脱敏诊断已复制，未发送。':'Safe diagnostics copied, not sent.',
  "本机 Codex CLI 不支持增强所需参数，请检查 CLI 版本；原文已保留。":"This Codex CLI does not support the required arguments. Check its version; your original is preserved.",
  "Codex 报告代理连接异常；请检查独立 CLI 进程可用的代理设置，原文已保留。":"Codex reported a proxy connection problem. Check the proxy settings available to the separate CLI process; your original is preserved.",
  "Codex 报告 TLS 或证书连接异常；请检查代理及证书配置，原文已保留。":"Codex reported a TLS or certificate problem. Check proxy and certificate settings; your original is preserved.",
  "Codex 报告用量或请求频率限制；请检查当前账号额度，稍后再试。原文已保留。":"Codex reported a quota or rate limit. Check account allowance and retry later; your original is preserved.",
  "所选增强模型不可用或当前账号无权使用；请检查面板中的模型选择，原文已保留。":"The selected rewrite model is unavailable or inaccessible to this account. Check the panel model selection; your original is preserved.",
  "增强模型配置不受支持，请检查模型名称和推理强度；原文已保留。":"The rewrite model settings are unsupported. Check the model and reasoning effort; your original is preserved.",
  "Codex 登录或模型权限不可用，请先登录后重试。":"Codex authentication or model access is unavailable. Check sign-in and access before retrying.",
  "Codex 报告网络连接或重连异常；主聊天与独立增强进程的连接设置可能不同，原文已保留。":"Codex reported a network or reconnect problem. The main chat and separate rewrite process may use different connection settings; your original is preserved.",
  "模型调用未完成，请检查 Codex 登录和网络后重试。":"The model call did not finish. Check Codex authentication and network access before retrying.",
  "增强超时，尚未获得完整结果；无法仅凭超时确定是网络、模型等待还是本机启动问题。已请求停止；原文已保留，用量可能尚未返回。":"Generation timed out without a complete result. Timeout alone cannot identify network, model wait or local startup as the cause. Stop requested; your original is preserved and usage may be unreported.",
  "Codex 未提供可读取的增强结果；原文已保留，请重试。":"Codex did not provide a readable rewrite result. Your original is preserved; retry.",
  "Codex 返回的增强结果格式无效；原文已保留，请重试。":"Codex returned an invalid rewrite format. Your original is preserved; retry.",
  '插件没有返回有效数据。':'The plugin returned no valid data.',
  '面板等待后台响应超时，已尝试取消本次请求；原文已保留。这不等于模型生成超时。':'The panel timed out waiting for the backend and attempted to cancel this request. Your original is preserved. This is not a model-generation timeout.',
  '面板与后台连接中断，已尝试取消本次请求；原文已保留，请重新连接。':'The panel lost its backend connection and attempted to cancel this request. Your original is preserved; reconnect to retry.',
  '返回结果与本次原文不匹配，未采用旧稿。请重新生成。':'The result does not match this original. The old draft was not used; generate again.',
  '当前客户端未声明“仅加入草稿”能力；没有发送任何文字。':'This client does not advertise draft-only insertion. No text was sent.',
  '当前宿主未提供持续面板显示能力，原面板和草稿仍保留。':'This app does not support a persistent panel. The current panel and draft remain available.',
  '宿主仍使用消息内面板，未切换为持续面板。':'The app kept the panel in the message instead of opening a persistent panel.',
}));

const templates = [
  [/^(\d+) 字$/, n=>n+(Number(n)===1?' character':' characters')],
  [/^(\d+) 项改动 · (\d+) 项假设$/, (a,b)=>a+(Number(a)===1?' change':' changes')+' · '+b+(Number(b)===1?' assumption':' assumptions')],
  [/^(\d+) 项意图变化提示 · 仅供核对$/, n=>n+(Number(n)===1?' possible intent change':' possible intent changes')+' · review only'],
  [/^(\d+) 项待澄清 · 发送前点此核对$/, n=>n+(Number(n)===1?' point':' points')+' to clarify · review before sending'],
  [/^快照时间：([\s\S]*)$/, value=>'Snapshot: '+value],
  [/^下次增强：([\s\S]*)。仅影响本插件，不改变主聊天；切换后手动生成。$/, value=>'Next rewrite: '+value+'. Applies only to this enhancer, not the main chat. Generate manually after changing settings.'],
  [/^(API|ChatGPT 登录|本机 Codex CLI) · 仅记录增强调用，不包括主聊天和后续正式任务。$/, mode=>(mode==='API'?'API':mode==='本机 Codex CLI'?'Local Codex CLI':'ChatGPT sign-in')+' · Enhancer calls only; excludes the main chat and later tasks.'],
  [/^(完整原文|完整候选|原始保存记录)已复制，未发送。$/, label=>({'完整原文':'Full original','完整候选':'Full rewrite','原始保存记录':'Original saved record'}[label])+' copied, not sent.'],
  [/^候选结果已作废，但停止后台请求未确认：([\s\S]*)$/, value=>'The result was invalidated, but stopping the background request is unconfirmed. Original diagnostic: '+value],
  [/^本面板内存中保留 (\d+) \/ 3 个聊天状态；本聊天撤销 (\d+) \/ 80 步，历史上限 500000 序列化字符；调用去重记录 (\d+) \/ 64 条。这里不是进程 RAM 实测；同步仍每 10 秒检查，背景不变不重存整份草稿。$/, (a,b,c)=>'Chat states in this panel: '+a+'/3. Undo steps in this chat: '+b+'/80; history limit: 500,000 serialized characters. Call records: '+c+'/64. These are not measured process RAM values. Context is checked every 10 seconds; unchanged drafts are not saved again.'],
];

export function translateUI(text, language='zh-CN', {diagnostic=false}={}) {
  if (normalizeLanguage(language) !== 'en' || typeof text !== 'string' || !text) return text;
  if (copy.has(text)) return copy.get(text);
  for (const [pattern,render] of templates) { const match=pattern.exec(text); if (match) return render(...match.slice(1)); }
  const retrySuffix=' 原文仍保留，可点“重新连接”。';
  if (text.endsWith(retrySuffix)) return translateUI(text.slice(0,-retrySuffix.length),'en',{diagnostic:true})+' Your original is preserved. Use Reconnect to try again.';
  const timeoutPrefix='增强超时；', timeoutSuffix='已请求停止；原文已保留，用量可能尚未返回。';
  if(text.startsWith(timeoutPrefix)&&text.endsWith(timeoutSuffix))return 'Generation timed out. '+translateUI(text.slice(timeoutPrefix.length,-timeoutSuffix.length),'en',{diagnostic:true})+' Stop requested; usage may be unreported.';
  const preferencePrefix='之前保存的模型配置不在当前可选范围内，已显示默认配置；请确认后再生成。';
  if (text.startsWith(preferencePrefix)) return copy.get(preferencePrefix)+' '+translateUI(text.slice(preferencePrefix.length),'en',{diagnostic:true});
  return diagnostic && /[\u3400-\u9fff]/u.test(text) ? 'Service message (original): '+text : text;
}

// Only these fixed UI nodes retain a raw UI template for a later language switch.
const dynamicIds=new Set('settingsStorageWarning settingsSummary modelSelectionNote collapsePanel compareToggle panelActivity notice reloadWarning storageWarning reviewSummary usageSummary contextCount contextUpdated originalCount candidateCount fixedCount inputWarning intentSummary contextBudget originalStatus candidateStatus enhance stageDraft storageStatus syncStatus reviewAlert draftTarget diagnosticsText displayNote connectionText modelCatalogNote modelText'.split(' '));
function writeLabel(element, value) {
  if (element.textContent === value) return;
  const icon=element.firstElementChild;
  if (icon?.classList.contains('pe-glyph')) {
    const text=element.lastChild;
    if (text?.nodeType===3) text.data=value;
    else element.append(document.createTextNode(value));
  } else element.textContent=value;
}
export function createUiTranslator(initialLanguage='zh-CN') {
  let language=normalizeLanguage(initialLanguage);
  const records=new Map();
  const write=(element,text,{diagnostic=false}={})=>{
    if (!element) return;
    writeLabel(element,translateUI(text,language,{diagnostic}));
    if (dynamicIds.has(element.id)) records.set(element,{text,diagnostic});
  };
  return {
    get language(){return language;},
    text:(text,options)=>translateUI(text,language,options),
    write,
    setLanguage(value) {
      const next=normalizeLanguage(value); if(next===language)return false;
      language=next;
      for(const [element,{text,diagnostic}] of records)writeLabel(element,translateUI(text,language,{diagnostic}));
      return true;
    },
    dispose(){records.clear();},
  };
}

const staticText=[
  ['h1','提问增强'],['label[for="languageSelect"]','界面语言'],['#languageNote','增强稿跟随原文语言；切换界面不调用模型。'],
  ['#originalTab','原文'],['#candidateTab','增强稿'],['#originalHeading','原始提问'],['#candidateHeading','增强候选稿'],
  ['#originalPanel .editable-label','保留原话'],['#candidatePanel .editable-label','可编辑'],
  ['#reconnect','重新连接'],['#openWorkspace','持续打开'],['#refreshContext','更新背景'],['#restoreOriginal','恢复原文'],['#undo','撤销'],['#clearDraft','新问题'],['#cancel','取消'],
  ['#acknowledgeCandidate','已核对，保留此稿'],['#copyOriginal .copy-label','复制完整原文'],['#copyCandidate .copy-label','复制完整候选'],['#recoverStored .copy-label','复制取回原记录'],['#regenerate','重新生成另一版'],['#copyDiagnostic .copy-label','复制脱敏诊断'],
  ['#autoEnhance + span','停顿后自动增强'],['#includeProject + span','使用项目规则与当前阶段'],['#autoSync + span','自动更新本聊天背景（每 10 秒）'],
  ['label[for="fixedConstraints"]','本聊天一直保留的目标和边界'],['label[for="conversationContext"]','你的补充背景'],
  ['#contextDetails .scope:first-of-type .micro','项目'],['#contextDetails .scope:nth-of-type(2) .micro','范围'],['#contextDetails .field-label:not([for])','已取得的聊天背景'],
  ['#fixedDetails .hint','仅作用于本聊天。更换新问题仍保留；自动背景更新不会覆盖。超过上限会提示，不截断原文。'],
  ['#contextDetails p.hint:not([id])','每10秒检查近期已完成对话；生成和采用前重新读取。更新不调用增强模型，手工补充保留。长背景截短时会提示。'],
  ['#reviewDetails .review-body > .hint','意图变化由本地规则提示，可能误报或漏报，不作自动裁决。'],
  ['#diagnosticsDetails p.hint:not([id])','原文与撤销保留在本机。保存失败时请在关闭前复制；本面板不自动清理历史聊天的本地记录。'],
  ['.diff-legend .added','新增'],['.diff-legend .removed','删除'],['.diff-legend span:last-child','与本次输入对比'],
  ['.review-columns > div:first-child h3','改写说明'],['.review-columns > div:last-child h3','需要留意的假设'],
  ['#modelLatencyNote',"high / xhigh / max 等高强度或较长原文、上下文可能导致增强超时。可降低到 low / medium、精简文本，或换用其他可用模型。"],
  ['label[for="themeSelect"]','外观'],['label[for="modelSelect"]','下次请求模型'],['label[for="effortSelect"]','推理强度'],
  ['#themeSelect option[value="system"]','跟随系统'],['#themeSelect option[value="light"]','浅色'],['#themeSelect option[value="dark"]','深色'],
];
const prefixes=[['#fixedDetails > summary','固定约束'],['#contextDetails > summary','上下文'],['#reviewDetails > summary','改动与假设'],['#diagnosticsDetails > summary','草稿与占用'],['#settingsDetails > summary','外观与模型']];
const attributes=[
  ['#originalInput','placeholder','写下你想问的问题，例如：帮我看看这个数据库还缺什么，先讨论一下。','Write your question, for example: What is missing from this database? Discuss it first.'],
  ['#candidateInput','placeholder','增强稿会显示在这里，可直接编辑后采用。','Your rewrite appears here. Edit it before using it as a draft.'],
  ['#fixedConstraints','placeholder','例如：先讨论，不修改文件；数字必须保留单位。最多 1500 字符。','For example: discuss first; do not edit files; preserve units. Up to 1,500 characters.'],
  ['#conversationContext','placeholder','可补充目标和限制；自动更新不会覆盖这里的文字。','Add goals and constraints. Automatic updates will not replace these notes.'],
  ['#editorTabs','aria-label','选择原文或增强稿','Choose original or rewrite'],['.editor-grid','aria-label','原文与增强稿对照','Original and rewrite comparison'],['.action-bar','aria-label','增强与采用','Generate and adopt'],
  ['.revision-actions[aria-label]','aria-label','原文与历史','Original and history'],['#fixedDetails section','aria-label','本聊天固定约束','Standing instructions for this chat'],
  ['#contextDetails section','aria-label','本次增强上下文','Context for this rewrite'],['#reviewDetails section','aria-label','增强改动审阅','Review rewrite changes'],['#settingsDetails section','aria-label','面板设置','Panel settings'],
];
export function applyStaticTranslations(root,language='zh-CN') {
  const selected=normalizeLanguage(language);
  if(root.documentElement)root.documentElement.lang=selected;
  if('title' in root)root.title=translateUI('提问增强',selected);
  for(const [selector,text] of staticText)for(const element of root.querySelectorAll(selector))writeLabel(element,translateUI(text,selected));
  for(const [selector,text] of prefixes)for(const element of root.querySelectorAll(selector)){
    const node=[...element.childNodes].find(node=>node.nodeType===3 && node.textContent.trim());
    if(node)node.textContent=translateUI(text,selected)+' ';
  }
  for(const [selector,name,zh,en] of attributes)for(const element of root.querySelectorAll(selector))element.setAttribute(name,selected==='en'?en:zh);
  for(const [selector,zh,en] of [['label[for="originalInput"]','你的原始问题','Your original question'],['label[for="candidateInput"]','可编辑的增强候选稿','Editable proposed rewrite']])for(const element of root.querySelectorAll(selector))element.textContent=selected==='en'?en:zh;
}
