export function syncPresentation(sync, {live = false,enabled = true,refreshing = false,language = 'zh-CN'} = {}) {
  if (language === 'en') {
    if(sync?.requiresReload||sync?.code==='PROCESS_EXIT_UNCONFIRMED')return {summary:'Background process exit unconfirmed. See the recovery instructions.',label:'Background paused'};
    if(refreshing)return {summary:'Checking recent dialogue…',label:'Updating'};
    if(sync?.code==='PROCESS_CLOSE_PENDING')return {summary:'Background process exited. Try Refresh context again shortly.',label:'Connection closing'};
    if(sync?.status==='error')return {summary:'Update failed · previous context kept; retry is available',label:'Not synced'};
    if(!live||sync?.mode==='snapshot')return {summary:'Using a context snapshot · you can add notes',label:'Snapshot'};
    if(!enabled)return {summary:'Auto-update paused · still checked before generation and adoption',label:'Auto-update paused'};
    if(!['synced','unchanged'].includes(sync?.status))return {summary:'Linked to this chat · waiting for first sync',label:'Waiting for sync'};
    const date=new Date(sync.checkedAt||'');
    const time=Number.isFinite(date.getTime())?'checked '+date.toLocaleTimeString('en',{hour:'2-digit',minute:'2-digit',hour12:false}):'checked';
    const count=Number.isInteger(sync.turnCount)&&sync.turnCount>=0?'Latest '+sync.turnCount+(sync.turnCount===1?' turn':' turns'):'Recent dialogue';
    return {summary:count+' · '+time+(sync.partial?' · long context shortened':''),label:sync.partial?'Synced · shortened':'Chat synced'};
  }
  if (sync?.requiresReload || sync?.code === 'PROCESS_EXIT_UNCONFIRMED') return {summary:'后台进程退出未确认，请按面板提示恢复。',label:'后台已暂停'};
  if (refreshing) return {summary:'正在检查最新对话…',label:'正在更新'};
  if (sync?.code === 'PROCESS_CLOSE_PENDING') return {summary:'后台进程已退出，请稍后更新背景。',label:'连接关闭中'};
  if (sync?.status === 'error') return {summary:'更新暂未成功 · 保留原背景，可重试',label:'暂未同步'};
  if (!live || sync?.mode === 'snapshot') return {summary:'使用背景快照 · 可手工补充',label:'背景快照'};
  if (!enabled) return {summary:'自动更新已暂停 · 生成和采用前仍会检查',label:'自动更新暂停'};
  if (!['synced','unchanged'].includes(sync?.status)) return {summary:'已绑定本聊天 · 等待首次同步',label:'等待同步'};
  const date = new Date(sync.checkedAt || '');
  const time = Number.isFinite(date.getTime()) ? date.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false}) + ' 检查' : '已检查';
  const count = Number.isInteger(sync.turnCount) && sync.turnCount >= 0 ? `最近 ${sync.turnCount} 轮` : '最近对话';
  return {summary:`${count} · ${time}${sync.partial ? ' · 长背景已截短' : ''}`,label:sync.partial?'已同步 · 有截短':'已同步聊天'};
}
