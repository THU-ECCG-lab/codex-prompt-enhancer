import test from 'node:test';
import assert from 'node:assert/strict';
import { createContextStore } from '../src/context-store.mjs';
import { createEnhancer } from '../src/enhancer.mjs';

const chatId='00000000-0000-4000-8000-000000000001';
const otherId='00000000-0000-4000-8000-000000000002';
const packet={label:'Synthetic test',conversationSummary:'Only discuss; do not edit files.',chatId,threadSource:'codex'};
const readerResult=(text='User: compare two options.\nAssistant: both need evidence.')=>({chatId,conversationSummary:text,sources:[{name:'Current bound conversation',kind:'conversation'}],capturedAt:'2026-12-01T00:00:01.000Z',turnCount:1,messageCount:2});

test('lost context returns a machine-readable error and restores saved snapshot without a model call',async()=>{
  let calls=0;
  const before=createEnhancer({generate:async()=>{calls++;throw new Error('must not run');}});
  const opened=before.openContext({contextPacket:{conversationSummary:'Keep 2 fields.',projectRules:'No edits.'}});
  const after=createEnhancer({generate:async()=>{calls++;throw new Error('must not run');}});
  await assert.rejects(after.enhance({original:'Check fields.',contextHandle:opened.contextHandle,requestId:'lost'}),e=>e.code==='CONTEXT_EXPIRED');
  const restored=await after.refreshContext(opened);
  assert.equal(restored.restored,true); assert.equal(restored.changed,false);
  assert.notEqual(restored.contextHandle,opened.contextHandle);
  assert.equal(restored.scopeKey,opened.scopeKey);
  assert.equal(restored.contextPacket.capturedAt,opened.contextPacket.capturedAt);
  assert.equal(restored.contextRevision,opened.contextRevision);
  assert.equal(restored.contextPacket.projectRules,'No edits.');
  assert.equal(restored.sync.mode,'snapshot'); assert.equal(calls,0);
});

test('only explicit Codex UUID bindings are read, and restoring does not search other chats',async()=>{
  const reads=[];
  const store=createContextStore({readThreadContext:async args=>{reads.push(args.threadId);return readerResult();}});
  for(const input of [{}, {chatId}, {chatId:'../../secret',threadSource:'codex'}, {chatId:'friendly-title',threadSource:'codex'}]){
    const opened=store.open({contextPacket:{conversationSummary:'snapshot',...input}});
    const result=await store.refresh(opened);
    assert.equal(result.sync.mode,'snapshot'); assert.equal(result.conversationContext,'snapshot');
  }
  assert.deepEqual(reads,[]);
  const bound=store.open({contextPacket:packet}); await store.refresh(bound);
  assert.deepEqual(reads,[chatId]);
});

test('recovered context refreshes model catalog before a previously selected alternate model is used',async()=>{
  let discoveries=0,calledModel;
  const opened=createEnhancer({generate:async()=>{throw new Error('not called');}}).openContext({});
  const restarted=createEnhancer({model:'default-model',discoverModels:async()=>{discoveries++;return [{id:'alternate-model',reasoningEfforts:['low'],defaultEffort:'low'}];},
    generate:async(_input,config)=>{calledModel=config.model;return {enhanced:'Only review.',assumptions:[],changes:[]};}});
  const recovered=await restarted.refreshContext(opened);
  assert.equal(discoveries,1);
  await restarted.enhance({original:'Review.',contextHandle:recovered.contextHandle,requestId:'restored-alternate',model:'alternate-model',effort:'low'});
  assert.equal(calledModel,'alternate-model');
});

test('same completed content preserves handle revision and capture time; new content changes revision',async()=>{
  let time=1000, content='Recent first reply.';
  const store=createContextStore({now:()=>time,readThreadContext:async()=>({...readerResult(content),capturedAt:new Date(time).toISOString()})});
  const opened=store.open({contextPacket:packet});
  const first=await store.refresh(opened);
  assert.equal(first.changed,true); assert.equal(first.contextHandle,opened.contextHandle);
  assert.match(first.conversationContext,/Only discuss/); assert.match(first.conversationContext,/Recent first reply/);
  time=2000; const same=await store.refresh(first);
  assert.equal(same.changed,false); assert.equal(same.contextRevision,first.contextRevision);
  assert.equal(same.contextPacket.capturedAt,first.contextPacket.capturedAt);
  assert.notEqual(same.sync.checkedAt,first.sync.checkedAt);
  content='New confirmed restriction: no experiments.';
  const changed=await store.refresh(same);
  assert.equal(changed.changed,true); assert.notEqual(changed.contextRevision,same.contextRevision);
  assert.ok(!changed.conversationContext.includes('Recent first reply'));
  assert.match(changed.conversationContext,/no experiments/);
});

test('read failures and mismatched returned threads preserve the old snapshot',async()=>{
  let mode='ok';
  const store=createContextStore({readThreadContext:async()=>{if(mode==='error')throw new Error('offline');return {...readerResult(),...(mode==='wrong'?{chatId:otherId}:{})};}});
  const first=await store.refresh(store.open({contextPacket:packet}));
  for(mode of ['error','wrong']){
    const result=await store.refresh(first);
    assert.equal(result.sync.status,'error'); assert.equal(result.changed,false);
    assert.equal(result.contextRevision,first.contextRevision);
    assert.equal(result.conversationContext,first.conversationContext);
    assert.equal(result.contextPacket.chatId,chatId);
  }
});

test('existing binding cannot change scope or thread through recovery payload',async()=>{
  let reads=0;
  const store=createContextStore({readThreadContext:async()=>{reads++;return readerResult();}});
  const opened=store.open({contextPacket:packet});
  for(const args of [{...opened,scopeKey:'another'}, {...opened,contextPacket:{...opened.contextPacket,chatId:otherId}}, {...opened,contextPacket:{...opened.contextPacket,threadSource:''}}]){
    await assert.rejects(store.refresh(args),e=>e.code==='CONTEXT_BINDING_MISMATCH');
  }
  const fresh=createContextStore();
  await assert.rejects(fresh.refresh({...opened,scopeKey:`chat:${otherId}`}),e=>e.code==='CONTEXT_BINDING_MISMATCH');
  assert.equal(reads,0);
});

test('concurrent refreshes share the read and cancellation does not apply new content',async()=>{
  let calls=0, release;
  const store=createContextStore({readThreadContext:async()=>{calls++;return new Promise(resolve=>{release=resolve;});}});
  const opened=store.open({contextPacket:packet});
  const a=store.refresh(opened), b=store.refresh(opened);
  release(readerResult());
  const [one,two]=await Promise.all([a,b]);
  assert.equal(calls,1); assert.equal(one.contextRevision,two.contextRevision);
  const controller=new AbortController(); const next=store.refresh(one,{signal:controller.signal});
  controller.abort(); release(readerResult('must not apply'));
  await assert.rejects(next);
  assert.equal(store.resolve(opened.contextHandle).conversationContext,one.conversationContext);
});

test('refresh remains bounded and preserves project data while cache follows new background',async()=>{
  let recent='a'.repeat(8000),calls=0;
  const enhancer=createEnhancer({readThreadContext:async()=>readerResult(recent),generate:async()=>{calls++;return {enhanced:'Review only.',assumptions:[],changes:[]};}});
  const opened=enhancer.openContext({contextPacket:{...packet,conversationSummary:'b'.repeat(12000),projectRules:'Keep project rule.'}});
  const first=await enhancer.refreshContext(opened);
  assert.ok(first.conversationContext.length<=10000); assert.equal(first.contextPacket.projectRules,'Keep project rule.');
  await enhancer.enhance({original:'Review.',contextHandle:first.contextHandle,requestId:'a'});
  const same=await enhancer.refreshContext(first);
  const cached=await enhancer.enhance({original:'Review.',contextHandle:same.contextHandle,requestId:'b'});
  assert.equal(cached.inference.newModelCalls,0);
  recent='New restriction.'; const next=await enhancer.refreshContext(same);
  await enhancer.enhance({original:'Review.',contextHandle:next.contextHandle,requestId:'c'});
  assert.equal(calls,2);
});

test('manual additions retain bound-chat provenance without changing the stored synchronized snapshot',async()=>{
  const store=createContextStore({readThreadContext:async()=>readerResult()});
  const opened=await store.refresh(store.open({contextPacket:packet}));
  const effective=store.resolve(opened.contextHandle,{conversationContext:`${opened.conversationContext}\n【用户补充】Keep it brief.`});
  assert.ok(effective.contextSources.some(x=>x.kind==='conversation'));
  assert.ok(effective.contextSources.some(x=>x.kind==='manual'));
  const next=await store.refresh(opened);
  assert.equal(next.changed,false); assert.ok(!next.conversationContext.includes('Keep it brief.'));
});
