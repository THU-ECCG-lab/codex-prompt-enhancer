// Synthetic persistent host. No real model calls, transcript reads, or chat sends.
// Build first; use the current bundled panel, not the source UI.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createEnhancer } from '../src/enhancer.mjs';
import { digest } from '../src/context-store.mjs';
import {createThreadContextReader} from '../src/thread-context.mjs';

const {version}=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
const port=Number(process.env.PROMPT_FIXTURE_PORT||41747);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid fixture port');
const origin='http://127.0.0.1:'+port;
const panel=await readFile(new URL('../dist/panel.html',import.meta.url),'utf8');
const threadId='00000000-0000-4000-8000-000000000061';
let generations=0,refreshes=0,reads=0,restarts=0,lastConfiguration=null,lastPayload=null;
let messageVersion=0,readDelay=0,failReads=false,failStatus=true,failExit=false,failGeneration=false;
let failNextForcedRefresh=false;
let capturedAt=new Date().toISOString();
const recentText=()=>messageVersion
  ? '用户：这一轮只比较两种分类方法，不修改文件。\n助手：已确认只比较，不修改文件。\n对话更新编号：'+messageVersion
  : '用户：先讨论读书笔记分类。\n助手：可以先比较按主题与按来源两种方法。';
const makeEnhancer=()=>createEnhancer({
  modelOptions:[
    {id:'gpt-6.2-sol',label:'GPT-6.2 Sol',reasoningEfforts:['low','medium','high'],defaultEffort:'low'},
    {id:'gpt-6.2-astra',label:'GPT-6.2 Astra',reasoningEfforts:['low','medium','high','xhigh','max'],defaultEffort:'medium'}
  ],
  readThreadContext:createThreadContextReader({read:async({threadId:requested,signal})=>{
    if(signal?.aborted) throw new Error('已取消虚构背景读取。');
    if(requested!==threadId) throw new Error('Fixture refuses reading another thread');
    reads++;
    if(readDelay)await new Promise(resolve=>setTimeout(resolve,readDelay));
    if(failExit){
      failExit=false;
      throw Object.assign(new Error('合成进程退出未确认'),{code:'PROCESS_EXIT_UNCONFIRMED'});
    }
    if(failReads)throw new Error("合成读取失败");
    const conversationSummary=recentText();
    return {chatId:threadId,conversationSummary,sources:[{name:'虚构聊天最近正文',kind:'conversation'}],capturedAt,
      revision:digest(conversationSummary),turnCount:messageVersion+1,messageCount:(messageVersion+1)*2,partial:false};
  }}),
  generate:async(payload,{signal,model,effort})=>{
    const parsed=JSON.parse(payload);
    generations++;lastConfiguration={model,effort};lastPayload=parsed;
    if(failGeneration){failGeneration=false;throw Object.assign(new Error('增强超时；Codex 报告网络连接或重连异常；主聊天与独立增强进程的连接设置可能不同，原文已保留。已请求停止；原文已保留，用量可能尚未返回。'),{code:'CODEX_TIMEOUT',inference:{model:{requested:model},elapsedMs:90000,usage:null,diagnostic:{version:1,code:'CODEX_TIMEOUT',phase:'turn-started',classification:'network',launcher:'injected',retryObserved:true,eventCount:2,inputBytes:120,timeoutMs:90000,configMode:'isolated-user-config',stderr:'PRIVATE-DO-NOT-COPY'}}});}
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(resolve,900);
      signal?.addEventListener('abort',()=>{clearTimeout(timer);reject(new Error('已取消增强；用量未知。'));},{once:true});
    });
    return {draft:{enhanced:parsed.original+'\n请保留这些限制并列明待澄清项。',assumptions:["分类用途尚未明确，请确认是检索还是写作。"],changes:['模拟候选']},
      inference:{model:{requested:model,runtime:null,confirmed:null},requestedEffort:effort,
        usage:{inputTokens:980,outputTokens:100,totalTokens:1080,cachedInputTokens:0,reasoningOutputTokens:0},elapsedMs:900}};
  }
});
let enhancer=makeEnhancer();
const context=enhancer.openContext({scopeKey:'chat:'+threadId,contextPacket:{
  label:'虚构聊天：读书笔记分类',chatId:threadId,threadSource:'codex',
  conversationSummary:'仅讨论读书笔记分类，不修改文件。',sources:[{name:'虚构初始背景',kind:'conversation'}]
}});
// Keep the original handle after a restart/remount, exactly like an older message.
const initial={...context,initialPrompt:'请讨论读书笔记的分类，不修改文件。',uiVersion:version,ready:true,backend:'codex'};
const snapshot=()=>({generations,refreshes,reads,restarts,messageVersion,lastConfiguration,lastPayload});
const host=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>Synthetic ChatGPT Desktop Prompt Enhancer host</title>
<style>
body{font:14px/1.5 sans-serif;margin:16px;color:#253047;background:#f4f6fa}h1{font-size:16px}
button{margin:0 8px 8px 0;padding:7px 10px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}
iframe{display:block;width:min(100%,600px);height:760px;border:1px solid #dce1e9;background:white;border-radius:8px}
#transcript{padding:12px;background:white;border:1px solid #dce1e9;border-radius:8px}
body.persistent #layout{display:grid;grid-template-columns:minmax(240px,1fr) minmax(320px,540px);gap:16px;align-items:start}
body.persistent iframe{width:100%;position:sticky;top:12px}
@media(max-width:720px){body.persistent #layout{display:block}body.persistent iframe{position:static}}
</style>
<body class="persistent"><h1>模拟宿主 · 无真实模型调用、聊天读取或聊天发送</h1>
<div id="layout"><section>
<button id="hostLight">宿主浅色</button><button id="hostDark">宿主深色</button>
<button id="slowRead">慢速读取：关</button><button id="failReads">读取失败：关</button>
<button id="imeCommit">合成中文提交</button><button id="silentPaste">合成未通知粘贴</button>
<button id="newMessage">模拟新一轮对话</button><button id="restartService">模拟服务重启</button><button id="remount">重新挂载面板</button>
<pre id="transcript">虚构对话：先讨论读书笔记分类。</pre>
<pre id="mode">显示模式：fullscreen</pre><pre id="result">尚未提交草稿</pre><pre id="panelSize">等待面板尺寸</pre>
<pre id="calls">模拟生成：0；刷新：0；读取：0</pre><pre id="configuration">尚无请求配置</pre>
<pre id="service">服务重启：0</pre><details><summary>最近增强使用的虚构背景</summary><pre id="payload">尚无请求</pre></details>
</section><iframe title="增强预览测试面板" src="/panel"></iframe></div>
<script>
const initial=${JSON.stringify(initial).replaceAll('<','\\u003c')};
const frame=document.querySelector('iframe');let draftCount=0,mountCount=0,displayMode='fullscreen',theme='light';
function send(message){frame.contentWindow.postMessage({jsonrpc:'2.0',...message},location.origin)}
function stats(data){
 document.querySelector('#calls').textContent='模拟生成：'+data.generations+'；刷新：'+data.refreshes+'；读取：'+data.reads;
 document.querySelector('#configuration').textContent=JSON.stringify(data.lastConfiguration);
 document.querySelector('#service').textContent='服务重启：'+data.restarts;
 document.querySelector('#payload').textContent=data.lastPayload?JSON.stringify(data.lastPayload,null,2):'尚无请求';
}
function applyMode(mode){
 displayMode=mode;document.body.classList.toggle('persistent',mode==='fullscreen');
 document.querySelector('#mode').textContent='显示模式：'+mode;
}
for(const [id,value] of [['hostLight','light'],['hostDark','dark']])document.getElementById(id).onclick=()=>{
 theme=value;send({method:'ui/notifications/host-context-changed',params:{theme}});
};
for(const id of ['slowRead','failReads'])document.getElementById(id).onclick=async()=>{
 const data=await (await fetch('/fixture/'+id,{method:'POST'})).json();
 document.getElementById(id).textContent=(id==='slowRead'?'慢速读取：':'读取失败：')+(data.enabled?'开':'关');
};
 document.querySelector('#imeCommit').onclick=()=>{
  const field=frame.contentDocument.querySelector('#originalInput');
  field.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''}));
  field.value='新的中文问题：只讨论指标，不执行。';
  field.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'新的中文问题：只讨论指标，不执行。'}));
  field.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertCompositionText',isComposing:false}));
 };
 document.querySelector('#silentPaste').onclick=()=>{frame.contentDocument.querySelector('#originalInput').value='另一条已提交原文：保留 1.20，不改文件。';};
 document.querySelector('#newMessage').onclick=async()=>{
 const data=await (await fetch('/fixture/message',{method:'POST'})).json();stats(data);
 document.querySelector('#transcript').textContent=data.transcript;
};
document.querySelector('#restartService').onclick=async()=>stats(await (await fetch('/fixture/restart',{method:'POST'})).json());
document.querySelector('#remount').onclick=()=>{frame.src='/panel?mount='+ ++mountCount;};
window.addEventListener('message',async event=>{
 if(event.source!==frame.contentWindow || event.origin!==location.origin)return;
 const m=event.data;if(m.jsonrpc!=='2.0')return;let result;
 if(m.method==='ui/initialize')result={protocolVersion:'2026-01-26',hostInfo:{name:'test-host',version:'5'},
   hostCapabilities:{serverTools:{},message:{text:{}},experimental:{'openai/message':{}}},
   hostContext:{theme,displayMode,availableDisplayModes:['inline','fullscreen']}};
 else if(m.method==='ui/notifications/initialized'){send({method:'ui/notifications/tool-result',params:{content:[],structuredContent:initial}});return;}
 else if(m.method==='ui/notifications/size-changed'){
   if(Number.isFinite(m.params?.height)){frame.style.height=m.params.height+'px';document.querySelector('#panelSize').textContent='面板高度：'+m.params.height+'px';}return;
 }else if(m.method==='ui/request-display-mode'){
   const mode=m.params?.mode;applyMode(mode==='fullscreen'?'fullscreen':'inline');
   result={mode:displayMode};send({method:'ui/notifications/host-context-changed',params:{displayMode}});
 }else if(m.method==='tools/call'){
  try{const data=await (await fetch('/tool',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(m.params)})).json();result=data.result;stats(data);}
  catch(e){send({id:m.id,error:{code:-32000,message:e.message}});return;}
 }else if(m.method==='ui/message'){
  const options=m.params._meta?.['openai/message'];
  if(options?.send!==false){send({id:m.id,error:{code:-32000,message:'Test refuses sending'}});return;}
  draftCount++;document.querySelector('#result').textContent=JSON.stringify({draftCount,send:options.send,target:options.target,text:m.params.content[0].text},null,2);result={};
 }else if(m.id!==undefined)result={};else return;
 send({id:m.id,result});
});</script></html>`;

createServer(async(req,res)=>{
  const url=new URL(req.url,origin);
  res.setHeader('Cache-Control','no-store');
  const json=value=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
  if(req.method==='POST' && url.pathname==='/fixture/failGeneration'){failGeneration=true;json({enabled:true});return;}
  if(req.method==='POST' && url.pathname==='/fixture/fatal'){failNextForcedRefresh=true;json({enabled:true});return;}
  if(req.method==='POST' && url.pathname==='/fixture/slowRead'){readDelay=readDelay?0:2500;json({enabled:!!readDelay});return;}
  if(req.method==='POST' && url.pathname==='/fixture/failReads'){failReads=!failReads;json({enabled:failReads});return;}
  if(req.method==='POST' && url.pathname==='/fixture/message'){
    messageVersion++;capturedAt=new Date().toISOString();json({...snapshot(),transcript:recentText()});return;
  }
  if(req.method==='POST' && url.pathname==='/fixture/restart'){
    enhancer.dispose?.();failExit=false;failNextForcedRefresh=false;enhancer=makeEnhancer();restarts++;json(snapshot());return;
  }
  if(req.method==='POST' && url.pathname==='/tool'){
    let result;
    try{
      const parts=[];for await(const part of req)parts.push(part);
      const {name,arguments:args}=JSON.parse(Buffer.concat(parts).toString());let structuredContent;
      if(name==='prompt_status'){if(failStatus){failStatus=false;throw new Error('合成首次连接失败');}structuredContent=await enhancer.status();}
      else if(name==='prompt_enhance')structuredContent=await enhancer.enhance(args);
      else if(name==='prompt_cancel')structuredContent=enhancer.cancel(args);
      else if(name==='prompt_refresh_context'){
        refreshes++;
        if(args.forceRead && failNextForcedRefresh){failNextForcedRefresh=false;failExit=true;}
        structuredContent=await enhancer.refreshContext(args);
      }
      else throw new Error('Unknown fixture tool');
      result={content:[],structuredContent};
    }catch(e){result={isError:true,content:[{type:'text',text:e.message}],structuredContent:{error:e.message,code:e.code,inference:e.inference}};}
    json({result,...snapshot()});return;
  }
  if(req.method==='GET' && (url.pathname==='/' || url.pathname==='/panel')){
    res.setHeader('Content-Type','text/html; charset=utf-8');res.end(url.pathname==='/panel'?panel:host);return;
  }
  res.writeHead(404);res.end('Fixture route not found');
}).listen(port,'127.0.0.1',()=>console.log('Synthetic host '+origin));
