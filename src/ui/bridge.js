import { VERSION } from '../version.mjs';
import { App, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';

function unpack(result) {
  if(result?.isError) {
    const error = new Error((result.content || []).filter(x=>x.type==='text').map(x=>x.text).join('\n') || '增强器调用失败。');
    error.inference = result.structuredContent?.inference;
    error.code = result.structuredContent?.code;
    throw error;
  }
  if(result?.structuredContent) return result.structuredContent;
  throw new Error('插件没有返回有效数据。');
}

export function verifyGenerationSource(result, input) {
  if (result?.requestId !== input.requestId || result?.sourceOriginal !== input.original) {
    const error = new Error('返回结果与本次原文不匹配，未采用旧稿。请重新生成。');
    error.inference = result?.inference;
    throw error;
  }
  return result;
}

export function displayState(context={}) {
  const mode=context.displayMode || 'inline';
  return {mode,canExpand:mode!=='fullscreen' && context.availableDisplayModes?.includes('fullscreen')===true};
}

export async function createBridge({onContext=()=>{},onTheme=()=>{},onDisplay=()=>{}}={}, {AppClass=App}={}) {
  const embedded=window.parent!==window;
  if(!embedded) {
    const controller = new AbortController();
    const token=document.querySelector('meta[name="preview-token"]')?.content || '';
    async function api(route,body) {
      const r=await fetch(route,{method:body?'POST':'GET',signal:controller.signal,headers:{'Content-Type':'application/json','X-Preview-Token':token},...(body?{body:JSON.stringify(body)}:{})});
      const value=await r.json();if(!r.ok){const error=new Error(value.error || '本地服务不可用。');error.inference=value.inference;error.code=value.code;throw error;}return value;
    }
    onContext(await api('/api/context', {}));
    onDisplay({mode:'standalone',canExpand:false});
    return {isHost:false,dispose:()=>controller.abort(),status:()=>api('/api/status'),enhance:async input=>verifyGenerationSource(await api('/api/enhance',input),input),
      cancel:input=>api('/api/cancel',input),
      refreshContext:input=>api('/api/context/refresh',input),
      async openWorkspace(){throw new Error('当前是本地预览页面；持续面板需要在桌面聊天中打开。');},
      async stageDraft(text){await navigator.clipboard.writeText(text);return {kind:'clipboard'};}};
  }
  const app=new AppClass({name:'research-prompt-preview',version: VERSION},{availableDisplayModes:['inline','fullscreen']});
  app.ontoolresult=result=>{if(result.structuredContent?.contextHandle)onContext(result.structuredContent);};
  let displayContext={};
  const updateDisplay=context=>{
    displayContext={...displayContext,...context};
    onDisplay(displayState(displayContext));
  };
  // Complete tool results provide a unique scope even when an entrypoint has empty input.
  app.onhostcontextchanged=context=>{
    if(context.theme)onTheme(context.theme);
    if(context.styles?.variables)applyHostStyleVariables(context.styles.variables);
    updateDisplay(context);
  };
  try { await app.connect(undefined,{timeout:12000}); }
  catch(error) { await app.close?.(); throw error; }
  const context=app.getHostContext();
  if(context?.theme)onTheme(context.theme);
  if(context?.styles?.variables)applyHostStyleVariables(context.styles.variables);
  updateDisplay(context || {});
  return {isHost:true,
    dispose:()=>app.close?.(),
    status:async()=>unpack(await app.callServerTool({name:'prompt_status',arguments:{}},{timeout:12000})),
    async enhance(input) {
      let response;
      try {
        response = await app.callServerTool({name:'prompt_enhance',arguments:input},{timeout:100000});
      } catch (cause) {
        // A host/transport deadline is distinct from the generator's deadline.
        // Cancel this subscriber so a queued request cannot run after the UI gave up.
        let cancellationAcknowledged = false;
        try {
          const stopped = unpack(await app.callServerTool({name:'prompt_cancel',arguments:{contextHandle:input.contextHandle,requestId:input.requestId}},{timeout:12000}));
          cancellationAcknowledged = stopped.cancelled === true;
        } catch { /* Unknown is not a claim that the child process has exited. */ }
        const timedOut = cause?.code === -32001 || cause?.name === 'TimeoutError';
        const error = new Error(timedOut
          ? '面板等待后台响应超时，已尝试取消本次请求；原文已保留。这不等于模型生成超时。'
          : '面板与后台连接中断，已尝试取消本次请求；原文已保留，请重新连接。');
        error.code = timedOut ? 'PANEL_RESPONSE_TIMEOUT' : 'PANEL_CONNECTION_FAILED';
        error.inference = {model:{requested:input.model || null},usage:null,status:'failed',diagnostic:{code:error.code,phase:'panel-transport',cancellationAcknowledged}};
        throw error;
      }
      return verifyGenerationSource(unpack(response),input);
    },
    cancel:async input=>unpack(await app.callServerTool({name:'prompt_cancel',arguments:input},{timeout:12000})),
    refreshContext:async input=>unpack(await app.callServerTool({name:'prompt_refresh_context',arguments:input},{timeout:20000})),
    async openWorkspace(){
      if(displayContext.displayMode==='fullscreen') return {mode:'fullscreen'};
      if(!displayContext.availableDisplayModes?.includes('fullscreen')) throw new Error('当前宿主未提供持续面板显示能力，原面板和草稿仍保留。');
      const result=await app.requestDisplayMode({mode:'fullscreen'},{timeout:12000});
      updateDisplay({displayMode:result.mode});
      if(result.mode!=='fullscreen') throw new Error('宿主仍使用消息内面板，未切换为持续面板。');
      return result;
    },
    async stageDraft(text){
      const capabilities=app.getHostCapabilities();
      if(!capabilities?.experimental?.['openai/message']) throw new Error('当前客户端未声明“仅加入草稿”能力；没有发送任何文字。');
      await app.sendMessage({role:'user',content:[{type:'text',text}],_meta:{'openai/message':{target:'active',send:false}}});
      return {kind:'draft'};
    }
  };
}
