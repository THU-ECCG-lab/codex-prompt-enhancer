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
