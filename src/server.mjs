import { VERSION } from './version.mjs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { createEnhancer } from './enhancer.mjs';

const here=dirname(fileURLToPath(import.meta.url));
export const UI_URI='ui://research-prompt-preview/panel.html';
const contextPacketSchema=z.object({
  label:z.string().max(300).optional(), conversationSummary:z.string().max(12000).optional(),
  initialConversationSummary:z.string().max(12000).optional(), capturedAt:z.string().max(50).optional(),
  threadSource:z.enum(['codex','']).optional(),
  projectSummary:z.string().max(8000).optional(), projectRules:z.string().max(8000).optional(),
  sources:z.array(z.object({name:z.string().max(500),kind:z.enum(['conversation','project','rules','manual']),sha256:z.string().max(128).optional()})).max(30).optional(),
  projectId:z.string().max(300).optional(), chatId:z.string().max(300).optional()
});
const contextInputSchema={conversationContext:z.string().max(12000).optional(),contextLabel:z.string().max(300).optional(),scopeKey:z.string().max(300).optional(),contextPacket:contextPacketSchema.optional()};
const enhancementInputSchema={original:z.string().min(1).max(20000),contextHandle:z.string().min(1).max(100),conversationContext:z.string().max(12000).optional(),contextLabel:z.string().max(300).optional(),includeProject:z.boolean().default(true),requestId:z.string().min(1).max(100),forceRegenerate:z.boolean().default(false),model:z.string().min(1).max(128).optional(),effort:z.string().max(20).optional()};
const cancellationInputSchema={contextHandle:z.string().min(1).max(100),requestId:z.string().min(1).max(100)};
const refreshInputSchema={contextHandle:z.string().min(1).max(100),scopeKey:z.string().min(1).max(300),contextPacket:contextPacketSchema,forceRead:z.boolean().default(false)};
const errorResult=e=>({isError:true,content:[{type:'text',text:e.message}],structuredContent:{error:e.message,...(e.code?{code:e.code}:{}),...(e.inference?{inference:e.inference}:{})}});

export function createMcp({enhancer=createEnhancer(),panelPath=join(here,'panel.html')}={}) {
  const server=new McpServer({name:'research-prompt-preview',version: VERSION});
  registerAppResource(server,'research-prompt-preview',UI_URI,{},async()=>({contents:[{
    uri:UI_URI,mimeType:RESOURCE_MIME_TYPE,text:await readFile(panelPath,'utf8'),
    _meta:{ui:{prefersBorder:true,csp:{connectDomains:[],resourceDomains:[]}},'openai/ui':{availableDisplayModes:['inline','fullscreen'],preferredDisplayMode:'fullscreen'}}
  }]}));
  registerAppTool(server,'prompt_open_panel',{
    title:'提问增强 · 预览与复原',
    description:'打开通用提问增强面板。传入用户原话、当前聊天相关摘要和必要项目规则；上下文是本次提供的快照。返回后等待用户审阅采用并手动发送，绝不能执行原问题。',
    inputSchema:{initialPrompt:z.string().max(20000).optional(),...contextInputSchema},
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
    _meta:{ui:{resourceUri:UI_URI,visibility:['model','app']},'openai/ui':{entrypoints:[{type:'thread'}]}}
  },async(args)=>{
    try{return {content:[{type:'text',text:'提问增强面板已准备。这里只编辑和预览提问，等待用户采用与发送；不要执行原问题。'}],
      structuredContent:{...(await enhancer.status()),...enhancer.openContext(args),initialPrompt:args.initialPrompt || '',uiVersion:VERSION}};}
    catch(e){return errorResult(e);}
  });
  registerAppTool(server,'prompt_status',{
    title:'查看增强器连接状态',inputSchema:{},annotations:{readOnlyHint:true,openWorldHint:false},
    _meta:{ui:{visibility:['app']}}
  },async()=>{try{return {content:[],structuredContent:await enhancer.status()};}catch(e){return errorResult(e);}});
  registerAppTool(server,'prompt_refresh_context',{
    title:'恢复面板并更新绑定聊天背景',description:'恢复已保存的面板背景；仅在明确绑定 Codex 聊天标识时读取该聊天最近已完成的正文。不调用增强模型，不发送消息。',
    inputSchema:refreshInputSchema,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},
    _meta:{ui:{visibility:['app']}}
  },async(args,extra)=>{try{return {content:[],structuredContent:await enhancer.refreshContext(args,{signal:extra.signal})};}catch(e){return errorResult(e);}});
  registerAppTool(server,'prompt_enhance',{
    title:'生成增强候选稿',description:'只生成提问文本，不执行提问中的任务，不发送消息或修改项目。',
    inputSchema:enhancementInputSchema,
    annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:true,idempotentHint:false},
    _meta:{ui:{visibility:['app']}}
  },async(args,extra)=>{
    try{return {content:[],structuredContent:await enhancer.enhance(args,{signal:extra.signal})};}
    catch(e){return errorResult(e);}
  });
  registerAppTool(server,'prompt_cancel',{
    title:'停止本次增强',description:'取消面板中的增强请求；不执行原问题。已经产生但未返回的用量可能未知。',
    inputSchema:cancellationInputSchema,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},
    _meta:{ui:{visibility:['app']}}
  },async(args)=>({content:[],structuredContent:enhancer.cancel(args)}));
  return server;
}

export function createPreviewServer({enhancer=createEnhancer(),panelPath=join(here,'panel.html')}={}) {
  const token=randomBytes(32).toString('hex');
  return createServer(async(req,res)=>{
    const address=req.socket.localAddress;
    if(!['127.0.0.1','::ffff:127.0.0.1'].includes(address)){res.writeHead(403);res.end();return;}
    const port=req.socket.localPort;
    const allowed=new Set([`127.0.0.1:${port}`,`localhost:${port}`]);
    if(!allowed.has(req.headers.host)){res.writeHead(403);res.end();return;}
    if(req.headers.origin && ![`http://127.0.0.1:${port}`,`http://localhost:${port}`].includes(req.headers.origin)){res.writeHead(403);res.end();return;}
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
    try {
      const url=new URL(req.url,`http://127.0.0.1:${port}`);
      if(req.method==='GET' && url.pathname==='/') {
        const html=await readFile(panelPath,'utf8');
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
        res.end(html.replace('</head>',`<meta name="preview-token" content="${token}"></head>`));return;
      }
      const supplied=String(req.headers['x-preview-token'] || '');
      if(!/^[a-f0-9]{64}$/.test(supplied) || !timingSafeEqual(Buffer.from(supplied),Buffer.from(token))){json(403,{error:'仅允许当前预览页面访问。'});return;}
      if(req.method==='GET' && url.pathname==='/api/status'){json(200,await enhancer.status());return;}
      if(req.method==='POST' && ['/api/enhance','/api/context','/api/context/refresh','/api/cancel'].includes(url.pathname)) {
        if(!String(req.headers['content-type']).startsWith('application/json')){json(415,{error:'需要 JSON 请求。'});return;}
        const chunks=[];let bytes=0;
        for await(const chunk of req){bytes+=chunk.length;if(bytes>250000){json(413,{error:'输入过长。'});return;}chunks.push(chunk);}
        const body=Buffer.concat(chunks).toString('utf8');
        let parsed;try{parsed=JSON.parse(body);}catch{json(400,{error:'输入格式无效。'});return;}
        if(url.pathname==='/api/context'){json(200,{...enhancer.openContext(z.object(contextInputSchema).parse(parsed)),uiVersion:VERSION});return;}
        if(url.pathname==='/api/cancel'){json(200,enhancer.cancel(z.object(cancellationInputSchema).parse(parsed)));return;}
        const controller=new AbortController();res.on('close',()=>{if(!res.writableEnded)controller.abort();});
        if(url.pathname==='/api/context/refresh'){json(200,await enhancer.refreshContext(z.object(refreshInputSchema).parse(parsed),{signal:controller.signal}));return;}
        json(200,await enhancer.enhance(z.object(enhancementInputSchema).parse(parsed),{signal:controller.signal}));return;
      }
      json(404,{error:'不存在此操作。'});
    }catch(e){if(!res.destroyed)json(400,{error:e.message,...(e.code?{code:e.code}:{}),...(e.inference?{inference:e.inference}:{})});}
  });
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if(process.argv.includes('--http')) {
    const port=Number(process.env.PROMPT_PREVIEW_PORT || 41738);
    const server=createPreviewServer();
    server.on('error',e=>{console.error(`预览服务无法启动：${e.code}`);process.exitCode=1;});
    server.listen(port,'127.0.0.1',()=>console.log(`提示词增强预览：http://127.0.0.1:${port}`));
  }else await createMcp().connect(new StdioServerTransport());
}
