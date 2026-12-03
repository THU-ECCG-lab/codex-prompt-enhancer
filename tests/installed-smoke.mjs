// Offline by default; --live-status checks login/model catalog, never inference or chats.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
const args=process.argv.slice(2),live=args.includes('--live-status'),positionals=args.filter(x=>x!=='--live-status');
assert.ok(positionals[0],'Usage: node tests/installed-smoke.mjs PLUGIN_DIR [OUTPUT.json] [--live-status]');
const root=resolve(positionals[0]),outputPath=resolve(positionals[1]||'artifacts/package-smoke.json');
const plugin=JSON.parse(await readFile(join(root,'plugin.json'),'utf8'));
const manifest=JSON.parse(await readFile(join(root,'mcp.json'),'utf8')),config=manifest.mcpServers['research-prompt-preview'];
const replaceRoot=value=>value.replaceAll('\u0024{PLUGIN_ROOT}',root),env={...process.env,...config.env};
if(!live){env.PROMPT_BACKEND='codex';env.PROMPT_CODEX_BIN=join(root,'__offline_codex_unavailable__');env.PROMPT_CODEX_MODEL='gpt-6.2-sol';env.PROMPT_CODEX_EFFORT='low';delete env.OPENAI_API_KEY;delete env.PROMPT_OPENAI_MODEL;}
const client=new Client({name:'package-smoke',version:'1'},{capabilities:{}});
const transport=new StdioClientTransport({command:process.execPath,args:config.args.map(replaceRoot),cwd:replaceRoot(config.cwd),env,stderr:'pipe'});
try {
  await client.connect(transport);
  const listed=await client.listTools();
  assert.deepEqual(listed.tools.map(x=>x.name).sort(),['prompt_cancel','prompt_enhance','prompt_open_panel','prompt_refresh_context','prompt_status']);
  const status=await client.callTool({name:'prompt_status',arguments:{}});assert.equal(status.isError,undefined);
  if(!live)assert.equal(status.structuredContent.ready,false);
  const opened=await client.callTool({name:'prompt_open_panel',arguments:{}});
  assert.equal(opened.structuredContent.uiVersion,plugin.version);assert.ok(opened.structuredContent.contextHandle);
  assert.equal(opened.structuredContent.contextPacket.projectSummary,'');assert.equal(opened.structuredContent.contextPacket.projectRules,'');assert.equal(config.env?.PROMPT_PROJECT_ROOT,undefined);
  const panel=await client.readResource({uri:'ui://research-prompt-preview/panel.html'}),html=panel.contents[0].text;
  for(const marker of ['恢复原文','外观与模型','增强模型','reviewAlert','sourceOriginal','fixedConstraints','acknowledgeCandidate','reconnect','reloadWarning','diagnosticsDetails','languageSelect','research-prompt-preview:language:v1'])assert.ok(html.includes(marker),'Missing capability: '+marker);
  assert.ok(html.includes('上次记录')||/\\u4e0a\\u6b21\\u8bb0\\u5f55/i.test(html));
  assert.equal(panel.contents[0]._meta['openai/ui'].preferredDisplayMode,'fullscreen');
  assert.ok(listed.tools.find(x=>x.name==='prompt_refresh_context').inputSchema.properties.forceRead);
  const restored=await client.callTool({name:'prompt_refresh_context',arguments:{contextHandle:'lost-synthetic-handle',scopeKey:'panel:package-smoke',contextPacket:{label:'Synthetic recovery',conversationSummary:'Discuss only. Do not edit files.',capturedAt:'2026-01-01T00:00:00Z'}}});
  assert.equal(restored.isError,undefined);assert.equal(restored.structuredContent.restored,true);assert.equal(restored.structuredContent.sync.mode,'snapshot');assert.equal(restored.structuredContent.conversationContext,'Discuss only. Do not edit files.');
  assert.ok(Array.isArray(status.structuredContent.modelOptions));assert.ok(status.structuredContent.modelOptions.some(x=>x.id===status.structuredContent.configuredModel));
  const enhance=listed.tools.find(x=>x.name==='prompt_enhance');assert.ok(enhance.inputSchema.properties.model);assert.ok(enhance.inputSchema.properties.effort);
  const record={verified:true,version:plugin.version,mode:live?'live-status-only':'offline',tools:listed.tools.map(x=>x.name),resourceReadable:true,languageSwitchPresent:true,modelCalls:0,chatReads:0,chatSends:0};
  await mkdir(dirname(outputPath),{recursive:true});await writeFile(outputPath,JSON.stringify(record,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(record));
} finally {await client.close();}
