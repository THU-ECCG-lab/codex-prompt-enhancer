import test from 'node:test';
import assert from 'node:assert/strict';
import { createBridge, displayState } from '../src/ui/bridge.js';

const withEmbeddedWindow = async fn => {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window');
  Object.defineProperty(globalThis,'window',{configurable:true,value:{parent:{}}});
  try { await fn(); } finally { if(previous) Object.defineProperty(globalThis,'window',previous); else delete globalThis.window; }
};

class FakeApp {
  static instance;
  constructor(info,capabilities) {
    FakeApp.instance=this;this.info=info;this.capabilities=capabilities;
    this.context={displayMode:'inline',availableDisplayModes:['inline','fullscreen']};
    this.calls=[];this.messages=[];this.displayRequests=[];
    this.toolResult={structuredContent:{contextHandle:'fresh',sync:{status:'restored'}}};
    this.resultMode='fullscreen';
    this.hostCapabilities={experimental:{'openai/message':{}}};
  }
  async connect() {}
  getHostContext() { return this.context; }
  getHostCapabilities() { return this.hostCapabilities; }
  async callServerTool(input,options) {this.calls.push({input,options});return this.toolResult;}
  async requestDisplayMode(input,options) {this.displayRequests.push({input,options});return {mode:this.resultMode};}
  async sendMessage(message) {this.messages.push(message);}
}

test('display capabilities never infer floating support or thread identity',()=>{
  assert.deepEqual(displayState(),{mode:'inline',canExpand:false});
  assert.deepEqual(displayState({availableDisplayModes:['pip']}),{mode:'inline',canExpand:false});
  assert.deepEqual(displayState({displayMode:'fullscreen',availableDisplayModes:['inline','fullscreen']}),{mode:'fullscreen',canExpand:false});
});

test('embedded bridge declares persistent mode and confirms actual host display result',async()=>withEmbeddedWindow(async()=>{
  const seen=[];
  const bridge=await createBridge({onDisplay:x=>seen.push(x)},{AppClass:FakeApp});
  const app=FakeApp.instance;
  assert.deepEqual(app.capabilities.availableDisplayModes,['inline','fullscreen']);
  assert.deepEqual(seen.at(-1),{mode:'inline',canExpand:true});
  assert.equal(app.displayRequests.length,0,'opening bridge does not change display without user action');
  await bridge.openWorkspace();
  assert.deepEqual(seen.at(-1),{mode:'fullscreen',canExpand:false});
  app.onhostcontextchanged({theme:'dark'});
  assert.deepEqual(seen.at(-1),{mode:'fullscreen',canExpand:false},'partial theme notification retains actual mode');
  assert.equal(app.displayRequests[0].input.mode,'fullscreen');
  assert.equal(app.messages.length,0);
}));

test('refused or unsupported display request does not report persistent mode success',async()=>withEmbeddedWindow(async()=>{
  const bridge=await createBridge({},{AppClass:FakeApp});
  const app=FakeApp.instance;
  app.resultMode='inline';
  await assert.rejects(bridge.openWorkspace(),/未切换/);
  app.onhostcontextchanged({availableDisplayModes:['inline']});
  await assert.rejects(bridge.openWorkspace(),/未提供/);
  assert.equal(app.displayRequests.length,1);
}));

test('context refresh only invokes app tool and preserves structured expiry evidence',async()=>withEmbeddedWindow(async()=>{
  const bridge=await createBridge({},{AppClass:FakeApp});
  const app=FakeApp.instance;
  const input={contextHandle:'old',scopeKey:'panel:example',contextPacket:{conversationSummary:'sample'}};
  assert.equal((await bridge.refreshContext(input)).contextHandle,'fresh');
  assert.deepEqual(app.calls[0],{input:{name:'prompt_refresh_context',arguments:input},options:{timeout:20000}});
  assert.equal(app.messages.length,0);
  app.toolResult={isError:true,content:[{type:'text',text:'expired'}],structuredContent:{code:'CONTEXT_EXPIRED'}};
  await assert.rejects(bridge.enhance({}),error=>error.code==='CONTEXT_EXPIRED');
}));

test('adoption remains an explicit unsent draft and requires the host capability',async()=>withEmbeddedWindow(async()=>{
  const bridge=await createBridge({},{AppClass:FakeApp});
  const app=FakeApp.instance;
  await bridge.stageDraft('draft only');
  assert.deepEqual(app.messages[0]._meta,{'openai/message':{target:'active',send:false}});
  app.hostCapabilities={};
  await assert.rejects(bridge.stageDraft('blocked'),/没有发送/);
  assert.equal(app.messages.length,1);
}));


test('host timeout cancels only its own request and never sends or repeats enhancement',async()=>withEmbeddedWindow(async()=>{
  const bridge=await createBridge({},{AppClass:FakeApp});
  const app=FakeApp.instance, calls=[];
  app.callServerTool=async(input,options)=>{calls.push({input,options});if(input.name==='prompt_enhance')throw Object.assign(new Error('private transport details'),{code:-32001});return {structuredContent:{cancelled:true}};};
  const input={requestId:'request-1',contextHandle:'context-1',original:'Exact original',model:'example-model'};
  await assert.rejects(bridge.enhance(input),error=>{
    assert.equal(error.code,'PANEL_RESPONSE_TIMEOUT');
    assert.equal(error.inference.diagnostic.phase,'panel-transport');
    assert.equal(error.inference.diagnostic.cancellationAcknowledged,true);
    assert.equal(error.inference.usage,null);
    assert.doesNotMatch(error.message,/private transport details/);
    return true;
  });
  assert.deepEqual(calls.map(x=>x.input.name),['prompt_enhance','prompt_cancel']);
  assert.deepEqual(calls[1].input.arguments,{contextHandle:'context-1',requestId:'request-1'});
  assert.equal(input.original,'Exact original');assert.equal(app.messages.length,0);
}));

test('transport cancellation failure stays unknown and structured generator errors are preserved',async()=>withEmbeddedWindow(async()=>{
  const bridge=await createBridge({},{AppClass:FakeApp}),app=FakeApp.instance;
  let calls=0;
  app.callServerTool=async()=>{calls++;throw new Error('secret connection path');};
  await assert.rejects(bridge.enhance({requestId:'r',contextHandle:'c'}),error=>{
    assert.equal(error.code,'PANEL_CONNECTION_FAILED');
    assert.equal(error.inference.diagnostic.cancellationAcknowledged,false);
    assert.doesNotMatch(JSON.stringify(error.inference),/secret connection path/);return true;
  });
  assert.equal(calls,2);
  app.callServerTool=async()=>{calls++;return {isError:true,content:[{type:'text',text:'safe backend failure'}],structuredContent:{code:'CODEX_NETWORK_ERROR',inference:{usage:null}}};};
  await assert.rejects(bridge.enhance({requestId:'r2',contextHandle:'c'}),error=>error.code==='CODEX_NETWORK_ERROR');
  assert.equal(calls,3,'a completed backend error is not a transport failure and does not need another cancel');
}));
