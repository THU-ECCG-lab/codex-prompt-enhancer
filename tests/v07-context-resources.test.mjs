import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {spawn} from 'node:child_process';
import {PassThrough,Writable} from 'node:stream';
import {createContextStore} from '../src/context-store.mjs';
import {createThreadContextReader,readCodexThreadContext} from '../src/thread-context.mjs';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const packet = n => ({chatId:id(n),threadSource:'codex',conversationSummary:'Original context'});
const result = (n,text='New completed reply') => ({chatId:id(n),conversationSummary:text,sources:[],turnCount:1,messageCount:1});
const tick = () => new Promise(resolve=>setImmediate(resolve));

test('v07 context refresh cancels each waiter independently and commits for the remaining waiter',async()=>{
  for (const cancelledIndex of [0,1]) {
    let release, readSignal, calls=0;
    const store=createContextStore({readThreadContext:({signal})=>{calls++;readSignal=signal;return new Promise(r=>release=r);}});
    const opened=store.open({contextPacket:packet(1)});
    const controls=[new AbortController(),new AbortController()];
    const requests=controls.map(x=>store.refresh(opened,{signal:x.signal}));
    const rejected=assert.rejects(requests[cancelledIndex],e=>e.code==='CONTEXT_REFRESH_CANCELLED');
    controls[cancelledIndex].abort(); await rejected;
    assert.equal(readSignal.aborted,false); assert.equal(store.stats().waiters,1);
    release(result(1)); const remaining=await requests[1-cancelledIndex];
    assert.equal(calls,1);assert.match(remaining.conversationContext,/New completed reply/);
    assert.equal(store.stats().pending,0);assert.equal(store.stats().waiters,0);
  }
});

test('v07 last context waiter aborts shared work and prevents late commits even if transport ignores cancellation',async()=>{
  let release,readSignal;
  const store=createContextStore({readThreadContext:({signal})=>{readSignal=signal;return new Promise(r=>release=r);}});
  const opened=store.open({contextPacket:packet(1)}),controller=new AbortController();
  const baselineRevision=store.resolve(opened.contextHandle).contextRevision;
  const request=store.refresh(opened,{signal:controller.signal});
  const rejected=assert.rejects(request,e=>e.code==='CONTEXT_REFRESH_CANCELLED');
  controller.abort();await rejected;assert.equal(readSignal.aborted,true);
  release(result(1,'Must not commit'));await tick();
  assert.equal(store.resolve(opened.contextHandle).contextRevision,baselineRevision);
  assert.equal(store.stats().pending,0);assert.equal(store.stats().waiters,0);
});

test('v07 context count byte budget and TTL retain recovery without retaining unlimited snapshots',async()=>{
  let time=100000;
  const store=createContextStore({maxBytes:20000,maxEntries:24,ttlMs:1000,now:()=>time});
  const first=store.open({scopeKey:'chat:'+id(1),contextPacket:{...packet(1),conversationSummary:'中'.repeat(600)}});
  for(let n=2;n<60;n++)store.open({contextPacket:{...packet(n),conversationSummary:'中'.repeat(600)}});
  assert.ok(store.stats().retainedBytes<=20000);assert.ok(store.stats().entries<24);
  assert.throws(()=>store.resolve(first.contextHandle),e=>e.code==='CONTEXT_EXPIRED');
  const restored=await store.refresh(first);assert.equal(restored.restored,true);
  assert.equal(restored.conversationContext,first.conversationContext);
  const repeated=store.open({scopeKey:restored.scopeKey,contextPacket:restored.contextPacket});
  assert.equal(repeated.contextHandle,restored.contextHandle);assert.ok(store.stats().reused>0);
  time+=1001;assert.equal(store.stats().entries,0);assert.equal(store.stats().retainedBytes,0);
  const again=await store.refresh(restored);assert.equal(again.restored,true);
  assert.equal(again.conversationContext,first.conversationContext);
  const countOnly=createContextStore();
  for(let n=1;n<60;n++)countOnly.open({contextPacket:packet(n)});
  assert.equal(countOnly.stats().entries,24);
});

test('v07 active context refresh is not TTL-evicted and pending work has a hard ceiling',async()=>{
  let time=0;const releases=new Map();
  const store=createContextStore({maxPending:2,ttlMs:10,now:()=>time,readThreadContext:({threadId})=>new Promise(r=>releases.set(threadId,r))});
  const a=store.open({contextPacket:packet(1)}),b=store.open({contextPacket:packet(2)}),c=store.open({contextPacket:packet(3)});
  const pa=store.refresh(a),pb=store.refresh(b);
  await assert.rejects(store.refresh(c),e=>e.code==='CONTEXT_QUEUE_FULL');
  time=100;assert.equal(store.stats().pending,2);assert.equal(store.stats().entries,2);
  releases.get(id(1))(result(1));releases.get(id(2))(result(2));await Promise.all([pa,pb]);
  assert.equal(store.stats().pending,0);assert.equal(store.stats().entries,2);
});

test('v07 a forced refresh following a normal pending refresh performs its own validation',async()=>{
  const reads=[];
  const store=createContextStore({readThreadContext:({forceRead})=>new Promise(resolve=>reads.push({forceRead,resolve}))});
  const opened=store.open({contextPacket:packet(1)});
  const ordinary=store.refresh(opened),forced=store.refresh({...opened,forceRead:true});
  assert.equal(reads.length,1);reads[0].resolve(result(1,'First'));
  await ordinary;await tick();assert.equal(reads.length,2);assert.equal(reads[1].forceRead,true);
  reads[1].resolve(result(1,'Latest'));assert.match((await forced).conversationContext,/Latest/);
});

test('v07 reader permits one active read and bounded pending work, removing queued cancellation immediately',async()=>{
  const releases=new Map();let active=0,peak=0;
  const reader=createThreadContextReader({maxQueued:1,maxEntries:1,read:({threadId})=>new Promise(resolve=>{
    active++;peak=Math.max(active,peak);releases.set(threadId,()=>{active--;resolve({...result(1),chatId:threadId});});
  })});
  const first=reader({threadId:id(1)}),control=new AbortController();
  const second=reader({threadId:id(2),signal:control.signal});
  const cancelled=assert.rejects(second,/取消/);
  await assert.rejects(reader({threadId:id(3)}),e=>e.code==='QUEUE_FULL');
  await tick();assert.equal(reader.stats().active,1);assert.equal(reader.stats().queued,1);
  control.abort();await cancelled;await tick();assert.equal(reader.stats().queued,0);
  releases.get(id(1))();await first;await tick();
  assert.equal(peak,1);assert.equal(reader.stats().pending,0);assert.equal(reader.stats().waiters,0);
  assert.ok(reader.stats().cached<=1);
});

test('v07 reader releases completed cached entries to their hard count and idle TTL',async()=>{
  let time=0;
  const reader=createThreadContextReader({maxEntries:2,ttlMs:100,now:()=>time,read:async({threadId})=>({...result(1),chatId:threadId})});
  for(let n=1;n<=8;n++)await reader({threadId:id(n)});
  assert.equal(reader.stats().cached,2);assert.equal(reader.stats().pending,0);
  time=101;assert.equal(reader.stats().entries,0);
});

function processFixture(mode='success'){
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.kill=()=>true;
  child.stdin=new Writable({write(chunk,_encoding,done){
    const request=JSON.parse(chunk.toString());done();
    queueMicrotask(()=>{
      if(mode==='silent')return;
      let reply;
      if(request.method==='initialize')reply={id:request.id,result:{}};
      if(request.method==='thread/read')reply={id:request.id,result:{thread:{id:id(1)}}};
      if(request.method==='thread/turns/list')reply={id:request.id,result:{data:[]}};
      if(reply)child.stdout.write(JSON.stringify(reply)+'\n');
    });
  }});
  return {child,spawnProcess:()=>child};
}

test('v07 context process success timeout cancellation and output cap wait for actual close',async()=>{
  for(const mode of ['success','timeout','cancel','output']){
    const fixture=processFixture(mode==='success'?'success':'silent'),controller=new AbortController();
    let settled=false;
    const raw=readCodexThreadContext({threadId:id(1),spawnProcess:fixture.spawnProcess,signal:controller.signal,timeoutMs:mode==='timeout'?1:8000});
    const observed=raw.then(value=>{settled=true;return {value};},error=>{settled=true;return {error};});
    if(mode==='cancel')controller.abort();
    if(mode==='output')fixture.child.stdout.write('x'.repeat(4_000_001));
    if(mode==='timeout')await new Promise(resolve=>setTimeout(resolve,10));
    await tick();assert.equal(fixture.child.stdin.writableEnded,true);assert.equal(settled,false);
    fixture.child.emit('close',0);const outcome=await observed;
    assert.equal(settled,true);if(mode==='success')assert.equal(outcome.value.chatId,id(1));else assert.ok(outcome.error);
  }
});

// Real short-lived child, synthetic JSON-RPC only. On Windows the eager force-kill
// used to race a clean exit and block every following read in this server.
test('completed stdio context reads leave the same reader available for the next turn', async () => {
  const fixture = String.raw`
const readline = require('node:readline');
readline.createInterface({ input: process.stdin }).on('line', line => {
  const request = JSON.parse(line);
  if (request.method === 'initialized') return;
  let result = {};
  if (request.method === 'thread/read') result = { thread: { id: request.params.threadId } };
  if (request.method === 'thread/turns/list') result = {
    data: [{ id: 'finished-turn', status: 'completed',
      items: [{ type: 'userMessage', content: [{ type: 'text', text: 'Latest synthetic turn ' + process.argv[2] }] }] }]
  };
  process.stdout.write(JSON.stringify({ id: request.id, result }) + '\n', () => {
    if (request.method === 'thread/turns/list' && process.argv[1] === 'exit-after-reply') process.exit(0);
  });
});
`;
  for (const mode of ['exit-after-reply', 'wait-for-eof']) {
    const exits = [];
    let launches = 0;
    const threadId = id(1);
    const reader = createThreadContextReader({
      read: args => readCodexThreadContext({
        ...args,
        spawnProcess(_command, _args, options) {
          const child = spawn(process.execPath, ['-e', fixture, mode, String(++launches)], options);
          child.on('exit', (code, signal) => exits.push({ code, signal }));
          return child;
        }
      })
    });
    for (let turn = 1; turn <= 2; turn++) {
      const context = await reader({ threadId, forceRead: true });
      assert.equal(context.chatId, threadId);
      assert.equal(context.conversationSummary, '用户：Latest synthetic turn ' + turn);
    }
    assert.deepEqual(exits, [{ code: 0, signal: null }, { code: 0, signal: null }]);
    assert.equal(reader.stats().blocked, false);
  }
});

test('v07 unconfirmed context process exit blocks reader reuse instead of spawning repeatedly',async()=>{
  let calls=0;
  const reader=createThreadContextReader({read:async()=>{calls++;throw Object.assign(new Error('test'),{code:'PROCESS_EXIT_UNCONFIRMED'});}});
  await assert.rejects(reader({threadId:id(1)}),e=>e.code==='PROCESS_EXIT_UNCONFIRMED');
  await assert.rejects(reader({threadId:id(2)}),e=>e.code==='PROCESS_EXIT_UNCONFIRMED');
  assert.equal(calls,1);assert.equal(reader.stats().blocked,true);
});
test('a context refresh preserves the snapshot and can retry as soon as delayed stdio closes', async () => {
  let closePipes, calls = 0;
  const whenClosed = new Promise(resolve => { closePipes = resolve; });
  const reader = createThreadContextReader({
    now: () => 1000,
    read: async () => {
      if (++calls === 1) throw Object.assign(new Error('connection closing'), { code: 'PROCESS_CLOSE_PENDING', whenClosed });
      return result(1);
    }
  });
  const store = createContextStore({ readThreadContext: reader });
  const opened = store.open({ contextPacket: packet(1) });
  const request = { ...opened, forceRead: true };
  const pending = await store.refresh(request);
  assert.equal(pending.sync.code, 'PROCESS_CLOSE_PENDING');
  assert.equal(pending.sync.requiresReload, false);
  assert.equal(pending.conversationContext, opened.conversationContext);
  assert.equal((await store.refresh(request)).sync.code, 'PROCESS_CLOSE_PENDING');
  assert.equal(calls, 1);
  closePipes();
  await whenClosed;
  const refreshed = await store.refresh(request);
  assert.equal(refreshed.sync.status, 'synced');
  assert.match(refreshed.conversationContext, /New completed reply/);
  assert.equal(calls, 2);
});

test('v07 fixed rules and exact retained recent background preserve provenance without accepting substituted history',()=>{
  const store=createContextStore();
  const original='Earlier background. '+'Latest reply.'.repeat(40);
  const opened=store.open({contextPacket:{...packet(1),conversationSummary:original,sources:[{kind:'conversation',name:'Bound chat'}]}});
  for(const background of [original,'[背景前部已截短，保留近期对话]\n'+original.slice(-100)]){
    const value='【本聊天固定约束 · 用户优先】\nNo edits.\n\n【已绑定聊天背景】\n'+background+'\n\n【用户补充】\nBe brief.';
    const resolved=store.resolve(opened.contextHandle,{conversationContext:value});
    assert.ok(resolved.contextSources.some(x=>x.kind==='conversation'&&x.name==='Bound chat'));
    assert.ok(resolved.contextSources.some(x=>x.kind==='manual'&&x.name.includes('固定约束')));
    assert.ok(resolved.contextSources.some(x=>x.kind==='manual'&&x.name.includes('用户补充')));
  }
  const unbound=store.resolve(opened.contextHandle,{conversationContext:'【本聊天固定约束 · 用户优先】\nNo edits.\n\n【已绑定聊天背景】\n[背景前部已截短，保留近期对话]\nInvented background'});
  assert.ok(!unbound.contextSources.some(x=>x.kind==='conversation'));
  assert.equal(store.resolve(opened.contextHandle).conversationContext,original);
});

test('v07 repeated shared refresh and read subscribers have bounded waiter counts',async()=>{
  let release;
  const store=createContextStore({readThreadContext:()=>new Promise(resolve=>release=resolve)});
  const opened=store.open({contextPacket:packet(1)});
  const requests=Array.from({length:16},()=>store.refresh(opened));
  await assert.rejects(store.refresh(opened),e=>e.code==='CONTEXT_QUEUE_FULL');
  assert.equal(store.stats().waiters,16);release(result(1));await Promise.all(requests);
  assert.equal(store.stats().waiters,0);
  let finish;
  const reader=createThreadContextReader({read:()=>new Promise(resolve=>finish=resolve)});
  const reads=Array.from({length:16},()=>reader({threadId:id(1)}));
  await assert.rejects(reader({threadId:id(1)}),e=>e.code==='QUEUE_FULL');
  assert.equal(reader.stats().waiters,16);finish(result(1));await Promise.all(reads);
  assert.equal(reader.stats().waiters,0);
});
test('v07 unconfirmed context cleanup requires plugin reload and preserves editable background',async()=>{
  const store=createContextStore({readThreadContext:async()=>{throw Object.assign(new Error('private diagnostic'),{code:'PROCESS_EXIT_UNCONFIRMED'});}});
  const opened=store.open({contextPacket:packet(1)});
  const failed=await store.refresh(opened);
  assert.equal(failed.sync.code,'PROCESS_EXIT_UNCONFIRMED');
  assert.equal(failed.sync.requiresReload,true);
  assert.match(failed.sync.message,/后台读取进程已退出.*暂停新读取/);
  assert.equal(failed.conversationContext,opened.conversationContext);
  assert.ok(!failed.sync.message.includes('private diagnostic'));
});