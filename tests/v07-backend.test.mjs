import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtemp, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createResultCache } from '../src/request-cache.mjs';
import { createWorkQueue } from '../src/work-queue.mjs';
import { watchProcess, terminateProcessTree } from '../src/process-lifecycle.mjs';
import { createEnhancer, validateOutput, createBoundedLines, readBoundedOutput, OUTPUT_JSON_BYTES, STDOUT_LINE_BYTES, codexGenerate } from '../src/enhancer.mjs';
import { createModelCatalog, discoverCodexModels } from '../src/model-catalog.mjs';
const draft = { enhanced: '仅讨论，不执行。', assumptions: [], changes: [] };
const turn = () => new Promise(resolve => setImmediate(resolve));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;}); return {promise,resolve,reject}; };
const request = (contextHandle, requestId, extra={}) => ({contextHandle,requestId,original:'仅审查，不修改。',...extra});

test('result cache enforces serialized byte budget, clones callers and expires while idle', async () => {
  const cache=createResultCache({maxEntries:32,maxBytes:80,ttlMs:20});
  cache.set('a',{text:'x'.repeat(30)});cache.set('b',{text:'y'.repeat(30)});
  assert.equal(cache.get('a'),null);assert.ok(cache.stats().bytes<=80);
  const b=cache.get('b');b.text='changed';assert.equal(cache.get('b').text,'y'.repeat(30));
  assert.equal(cache.set('large',{text:'x'.repeat(81)}),false);assert.equal(cache.stats().entries,1);
  await sleep(45);
  assert.equal(cache.stats().entries,0);assert.equal(cache.stats().bytes,0);assert.equal(cache.stats().timerActive,false);
});

test('request ledger retains metadata with one result and exact generation replay',async()=>{
  let calls=0;
  const enhancer=createEnhancer({generate:async()=>({...draft,enhanced:'第'+(++calls)+'次'})});
  const {contextHandle}=enhancer.openContext({});
  const initial=await enhancer.enhance(request(contextHandle,'initial'));
  for(let i=0;i<150;i++)await enhancer.enhance(request(contextHandle,'hit-'+i));
  assert.equal(calls,1);assert.equal(enhancer.diagnostics().cache.entries,1);assert.equal(enhancer.diagnostics().recent,128);
  const retained=await enhancer.enhance(request(contextHandle,'retained'));
  await enhancer.enhance(request(contextHandle,'forced',{forceRegenerate:true}));
  const replay=await enhancer.enhance(request(contextHandle,'retained',{forceRegenerate:true}));
  assert.equal(replay.inference.generationId,retained.inference.generationId);
  assert.equal(replay.enhanced,initial.enhanced);assert.equal(calls,2);
  await assert.rejects(enhancer.enhance(request(contextHandle,'retained',{original:'不同内容'})),/请求标识/);
});

test('evicted generation cannot replay a newer forced candidate under an old request id',async()=>{
  let calls=0;const e=createEnhancer({cacheMaxEntries:1,generate:async()=>({...draft,enhanced:String(++calls)})});
  const {contextHandle}=e.openContext({});
  await e.enhance(request(contextHandle,'one'));
  await e.enhance(request(contextHandle,'two',{forceRegenerate:true}));
  await assert.rejects(e.enhance(request(contextHandle,'one')),error=>error.code==='REQUEST_RESULT_EXPIRED');
  await assert.rejects(e.enhance(request(contextHandle,'one',{original:'改了'})),/请求标识/);
  assert.equal(calls,2);
});
test('idle request ledger expires without another enhance request',async()=>{
  const e=createEnhancer({cacheTtlMs:15,generate:async()=>draft});const {contextHandle}=e.openContext({});
  await e.enhance(request(contextHandle,'one'));assert.equal(e.diagnostics().recent,1);
  await sleep(45);assert.equal(e.diagnostics().recent,0);assert.equal(e.diagnostics().cache.entries,0);
});

test('cancel returns immediately but a retry waits for the old generator to exit',async()=>{
  let active=0,peak=0,calls=0;const firstExit=deferred();
  const e=createEnhancer({generate:async()=>{calls++;active++;peak=Math.max(peak,active);if(calls===1)await firstExit.promise;active--;return draft;}});
  const {contextHandle}=e.openContext({});
  const first=e.enhance(request(contextHandle,'one'));await turn();
  e.cancel({contextHandle,requestId:'one'});await assert.rejects(first,/取消/);
  const second=e.enhance(request(contextHandle,'two'));await turn();
  assert.equal(calls,1);assert.equal(e.diagnostics().queue.active,1);assert.equal(e.diagnostics().queue.queued,1);
  firstExit.resolve();await second;
  assert.equal(calls,2);assert.equal(peak,1);assert.equal(e.diagnostics().queue.active,0);
});

test('different scopes share one bounded queue and cancellation removes queued work without usage',async()=>{
  const gate=deferred();let calls=0;const e=createEnhancer({maxQueued:1,generate:async()=>{calls++;await gate.promise;return draft;}});
  const a=e.openContext({scopeKey:'a'}),b=e.openContext({scopeKey:'b'}),c=e.openContext({scopeKey:'c'});
  const first=e.enhance(request(a.contextHandle,'a'));await turn();
  const waiting=e.enhance(request(b.contextHandle,'b'));await turn();
  await assert.rejects(e.enhance(request(c.contextHandle,'c')),error=>error.code==='QUEUE_FULL'&&error.inference.newModelCalls===0);
  e.cancel({contextHandle:b.contextHandle,requestId:'b'});await assert.rejects(waiting,error=>error.inference.newModelCalls===0);
  await turn();assert.equal(e.diagnostics().queue.queued,0);
  gate.resolve();await first;assert.equal(calls,1);
});

test('unconfirmed process exit blocks future queue work and rejects waiting requests',async()=>{
  const gate=deferred();const queue=createWorkQueue();let calls=0;
  const one=queue.run(()=>gate.promise);const two=queue.run(()=>{calls++;});
  const check1=assert.rejects(one,error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
  const check2=assert.rejects(two,error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
  gate.reject(Object.assign(new Error('not confirmed'),{code:'PROCESS_EXIT_UNCONFIRMED'}));await Promise.all([check1,check2]);
  await assert.rejects(queue.run(()=>{calls++;}),error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
  assert.equal(calls,0);assert.equal(queue.stats().blocked,true);
});
test('deduplicated callers cannot accumulate unbounded subscriber promises',async()=>{
  const gate=deferred();const e=createEnhancer({maxSubscribers:2,generate:()=>gate.promise});const {contextHandle}=e.openContext({});
  const a=e.enhance(request(contextHandle,'a')),b=e.enhance(request(contextHandle,'b'));
  await assert.rejects(e.enhance(request(contextHandle,'c')),error=>error.code==='SUBSCRIBER_LIMIT');
  assert.equal(e.diagnostics().subscribers,2);gate.resolve(draft);await Promise.all([a,b]);assert.equal(e.diagnostics().subscribers,0);
});

test('process termination waits for close rather than taskkill success and fails closed on timeout',async()=>{
  const child=new EventEmitter();child.pid=42;child.kill=()=>true;
  let eofRequested=false, forceStarted;
  child.stdin={end(){eofRequested=true;}};
  const forced=new Promise(resolve=>{forceStarted=resolve;});
  const killer=new EventEmitter();const lifecycle=watchProcess(child);let resolved=false;
  const stopping=lifecycle.terminate({platform:'win32',stdinGraceMs:5,timeoutMs:1000,spawnProcess:()=>{
    forceStarted();return killer;
  }}).then(()=>{resolved=true;});
  await forced;assert.equal(eofRequested,true);
  killer.emit('close',0);await turn();assert.equal(resolved,false);
  child.emit('close',null,'SIGTERM');await stopping;assert.equal(resolved,true);
  const stuck=new EventEmitter();stuck.kill=()=>true;stuck.stdin={end(){}};
  await assert.rejects(terminateProcessTree(stuck,{timeoutMs:10,platform:'linux'}),error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
  stuck.emit('close',null,'SIGKILL');
});

test('a clean Windows exit is observed separately from late stdio close', async () => {
  const child = new EventEmitter();
  child.pid = 42;
  child.kill = () => { assert.fail('A cleanly exited PID must not be killed'); };
  child.stdin = { end() { child.emit('exit', 0, null); } };
  let forceCalls = 0;
  const lifecycle = watchProcess(child);
  const stopping = lifecycle.terminate({ platform: 'win32', stdinGraceMs: 5, timeoutMs: 1000,
    spawnProcess: () => { forceCalls++; return new EventEmitter(); } });
  await sleep(20);
  assert.equal(lifecycle.isClosed(), false);
  assert.equal(forceCalls, 0);
  child.emit('close', 0, null);
  assert.deepEqual(await stopping, { code: 0, signal: null });
});

test('a clean exit with lingering pipes pauses the queue only until close', async () => {
  const child = new EventEmitter();
  child.pid = 42;
  child.stdin = { end() { child.emit('exit', 0, null); } };
  const queue = createWorkQueue();
  let started = 0;
  const next = () => ++started;
  const isPending = error => error.code === 'PROCESS_CLOSE_PENDING';
  const first = queue.run(() => watchProcess(child).terminate({
    platform: 'win32', stdinGraceMs: 5, timeoutMs: 20,
    spawnProcess: () => { assert.fail('A cleanly exited PID must not be killed'); }
  }));
  const waiting = queue.run(next);
  await Promise.all([assert.rejects(first, isPending), assert.rejects(waiting, isPending)]);
  assert.equal(queue.stats().blocked, true);
  await assert.rejects(queue.run(next), isPending);
  assert.equal(started, 0);
  child.emit('close', 0, null);
  await turn();
  assert.equal(queue.stats().blocked, false);
  assert.equal(await queue.run(next), 1);
});

test('model discovery keeps the current model during delayed close and retries without waiting for the cache TTL', async () => {
  let calls = 0;
  const catalog = createModelCatalog({
    configuredModel: 'gpt-default',
    now: () => 1000,
    discover: async () => {
      if (++calls === 1) throw Object.assign(new Error('connection closing'), { code: 'PROCESS_CLOSE_PENDING' });
      return [{ id: 'gpt-discovered' }];
    }
  });
  assert.deepEqual((await catalog.refresh()).modelOptions.map(model => model.id), ['gpt-default']);
  assert.deepEqual((await catalog.refresh()).modelOptions.map(model => model.id), ['gpt-default', 'gpt-discovered']);
  await catalog.refresh();
  assert.equal(calls, 2);
});

test('pure injected transports without pid or kill have no process to reclaim',async()=>{
  const transport=new EventEmitter();transport.stdin={end(){}};
  await terminateProcessTree(transport,{timeoutMs:10});assert.equal(watchProcess(transport).isClosed(),true);
});
test('a successful parent close cannot hide a failed Windows tree termination',async()=>{
  const child=new EventEmitter();child.pid=42;child.kill=()=>true;
  const killer=new EventEmitter();const life=watchProcess(child);
  const stopped=life.terminate({platform:'win32',timeoutMs:100,spawnProcess:()=>killer});
  const rejected=assert.rejects(stopped,error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
  child.emit('close',null,'SIGTERM');killer.emit('close',1);await rejected;
  await assert.rejects(life.terminate(),error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
});

test('output validation rejects oversized explanations instead of truncating constraints',()=>{
  assert.equal(OUTPUT_JSON_BYTES,262144);assert.equal(STDOUT_LINE_BYTES,1048576);
  assert.throws(()=>validateOutput({...draft,assumptions:['x'.repeat(1001)]}),/过长/);
  assert.throws(()=>validateOutput({...draft,assumptions:Array(21).fill('x')}),/过长/);
  assert.throws(()=>validateOutput({...draft,assumptions:Array(13).fill('x'.repeat(1000))}),/大小上限/);
  assert.throws(()=>validateOutput({...draft,enhanced:'x'.repeat(30001)}),/有效/);
  assert.deepEqual(validateOutput(draft),draft);
});

test('stdout limit measures UTF-8 bytes across chunks and permits many small lines',()=>{
  const lines=[];const reader=createBoundedLines(line=>lines.push(line),6);
  reader.push('中');reader.push('文\n');reader.push('a\nb\nc\nd\n');assert.deepEqual(lines,['中文','a','b','c','d']);
  reader.push('中文');assert.throws(()=>reader.push('字'),/大小上限/);
});

test('final output file is bounded before JSON parsing and handles the exact boundary',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'prompt-v07-output-'));const file=join(dir,'output');
  try {await writeFile(file,'x'.repeat(OUTPUT_JSON_BYTES));assert.equal((await readBoundedOutput(file)).length,OUTPUT_JSON_BYTES);
    await writeFile(file,'x'.repeat(OUTPUT_JSON_BYTES+1));await assert.rejects(readBoundedOutput(file),/大小上限/);
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('Codex adapter rejects an oversized final file and cleans its exited temporary directory',async()=>{
  let directory;
  const spawnProcess=(_binary,args,options)=>{
    directory=options.cwd;const child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();
    child.kill=()=>{setImmediate(()=>child.emit('close',null,'SIGKILL'));return true;};
    setImmediate(async()=>{await writeFile(args[args.indexOf('--output-last-message')+1],'x'.repeat(OUTPUT_JSON_BYTES+1));child.emit('close',0);});
    return child;
  };
  await assert.rejects(codexGenerate('synthetic',{spawnProcess}),/大小上限/);
  await assert.rejects(access(directory));
});
test('Codex cancellation waits for child close and retains temporary files until exit',async()=>{
  let directory,child,killed=false,settled=false;const controller=new AbortController();
  const spawnProcess=(_binary,_args,options)=>{
    directory=options.cwd;child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();
    child.kill=()=>{killed=true;return true;};return child;
  };
  const result=codexGenerate('synthetic',{spawnProcess,signal:controller.signal,terminateTimeoutMs:1000});
  const rejected=assert.rejects(result,/取消/).then(()=>{settled=true;});
  for(let i=0;i<30&&!child;i++)await sleep(2);assert.ok(child);
  controller.abort();await turn();assert.equal(killed,true);assert.equal(settled,false);await access(directory);
  child.emit('close',null,'SIGKILL');await rejected;await assert.rejects(access(directory));
});

test('model discovery waits for injected child exit before returning a catalog',async()=>{
  let child,killRequested=false,resolved=false;
  const spawnProcess=()=>{
    child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();
    child.kill=()=>{killRequested=true;return true;};
    let pending='';child.stdin.on('data',chunk=>{pending+=chunk;const lines=pending.split('\n');pending=lines.pop();for(const line of lines){const m=JSON.parse(line);if(m.id===0)setImmediate(()=>child.stdout.write(JSON.stringify({id:0,result:{}})+'\n'));if(m.method==='model/list')setImmediate(()=>child.stdout.write(JSON.stringify({id:m.id,result:{data:[{model:'test-model'}]}})+'\n'));}});
    return child;
  };
  const result=discoverCodexModels({spawnProcess,terminateTimeoutMs:1000}).then(value=>{resolved=true;return value;});
  for(let i=0;i<8&&!child?.stdin.writableEnded;i++)await turn();
  assert.equal(child.stdin.writableEnded,true);assert.equal(killRequested,false);assert.equal(resolved,false);
  child.emit('close',0);assert.equal((await result)[0].id,'test-model');
});
test('readiness termination failure reaches status and remains blocked without another process',async()=>{
  let child,calls=0;
  const e=createEnhancer({readinessTimeoutMs:5,readinessTerminateTimeoutMs:5,discoverModels:null,readThreadContext:null,
    readinessSpawn:()=>{calls++;child=new EventEmitter();child.kill=()=>true;return child;}});
  await assert.rejects(e.status(),error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
  child.emit('close',null,'SIGKILL');
  await assert.rejects(e.status(),error=>error.code==='PROCESS_EXIT_UNCONFIRMED');assert.equal(calls,1);
});
test('catalog termination failure reaches status and cannot become a cached ordinary fallback',async()=>{
  let calls=0;const failure=Object.assign(new Error('tree not confirmed'),{code:'PROCESS_EXIT_UNCONFIRMED'});
  const e=createEnhancer({generate:async()=>draft,discoverModels:async()=>{calls++;throw failure;}});
  await assert.rejects(e.status(),error=>error.code==='PROCESS_EXIT_UNCONFIRMED');
  await assert.rejects(e.status(),error=>error.code==='PROCESS_EXIT_UNCONFIRMED');assert.equal(calls,1);
});
