import test from 'node:test';
import assert from 'node:assert/strict';
import { usagePresentation, modelEvidence, modelDisplayName, createAutoScheduler, safeDiagnosticRecord } from '../src/ui/usage.mjs';

test('model labels distinguish configuration, runtime and service evidence', () => {
  assert.equal(modelEvidence({ requested: 'configured' }), '请求模型：configured');
  assert.equal(modelEvidence({ requested: 'configured', runtime: 'runtime' }), 'CLI 报告：runtime');
  assert.equal(modelEvidence({ requested: 'configured', runtime: 'runtime', confirmed: 'service' }), '服务返回：service');
  assert.equal(modelEvidence({}), '模型信息未返回');
});
test('token breakdown does not count cached input or reasoning twice', () => {
  const result = usagePresentation({ model: { runtime: 'sol' }, usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200, cachedInputTokens: 500, reasoningOutputTokens: 50 }, elapsedMs: 2400, cacheStatus: 'miss' });
  assert.match(result.summary, /本次 1,200 token · 2.4 秒/);
  assert.equal(result.rows.find(([label]) => label === '本次总量')[1], '1,200 token');
});
test('local reuse shows no new call and labels original usage as historical', () => {
  const result = usagePresentation({ model: { requested: 'sol' }, usage: { totalTokens: 1200 }, cacheStatus: 'hit' });
  assert.match(result.summary, /已复用 · 新增调用 0/);
  assert.doesNotMatch(result.summary, /本次 1,200/);
  assert.equal(result.rows.find(([label]) => label === '原始生成用量')[1], '1,200 token');
});
test('missing usage and unreported details never become zero', () => {
  const result = usagePresentation({ model: {}, usage: null, status: 'cancelled' });
  assert.match(result.summary, /用量未返回/);
  assert.equal(result.rows.find(([label]) => label === '输入')[1], '未返回');
  assert.equal(result.rows.find(([label]) => label === '状态')[1], '已取消');
});

function fakeTime() {
  let now = 0, id = 0;
  const timers = new Map();
  return {
    clock: () => now,
    setTimer: (fn, delay) => { const key = ++id; timers.set(key, { at: now + delay, fn }); return key; },
    clearTimer: key => timers.delete(key),
    tick(ms) {
      const end = now + ms;
      while (true) {
        const due = [...timers].filter(([, task]) => task.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]); now = due[1].at; due[1].fn();
      }
      now = end;
    },
  };
}
test('automatic enhancement stays off until enabled and waits for IME completion', () => {
  const time = fakeTime(); let calls = 0;
  const scheduler = createAutoScheduler({ ...time, run: () => calls++ });
  scheduler.edit(); time.tick(10000); assert.equal(calls, 0);
  scheduler.enable(true); scheduler.composition(true); scheduler.edit(); time.tick(10000); assert.equal(calls, 0);
  scheduler.composition(false); time.tick(2999); assert.equal(calls, 0); time.tick(1); assert.equal(calls, 1);
});
test('automatic edits queue only the newest state while busy and honor 8 second interval', () => {
  const time = fakeTime(); const values = []; let value = 'a';
  const scheduler = createAutoScheduler({ ...time, run: () => { values.push(value); scheduler.started(); } });
  scheduler.enable(true); scheduler.edit(); time.tick(3000); assert.deepEqual(values, ['a']);
  value = 'b'; scheduler.edit(); time.tick(1000); value = 'c'; scheduler.edit(); time.tick(3000);
  assert.deepEqual(values, ['a']); scheduler.busy(false);
  time.tick(3999); assert.deepEqual(values, ['a']); time.tick(1); assert.deepEqual(values, ['a', 'c']);
});
test('cancelling auto work prevents a queued request after a manual candidate edit', () => {
  const time = fakeTime(); let calls = 0;
  const scheduler = createAutoScheduler({ ...time, run: () => calls++ });
  scheduler.enable(true); scheduler.edit(); scheduler.cancel(); time.tick(10000); assert.equal(calls, 0);
});


test('diagnostics retain bounded facts and omit prompt, paths, tokens and arbitrary fields',()=>{
  const inference={elapsedMs:90001,model:{requested:'private-model-name'},diagnostic:{code:'CODEX_TIMEOUT',phase:'turn-started',classification:'network',launcher:'npm',inputBytes:50,eventCount:2,retryObserved:true,timeoutMs:90000,configMode:'isolated-user-config',authSource:'inherited-codex-home',stderr:'secret stderr',original:'private prompt',proxyEnvironment:{httpsProxyPresent:true,proxyUrl:'http://user:password@private'}}};
  const safe=safeDiagnosticRecord(inference);
  assert.equal(safe.code,'CODEX_TIMEOUT');assert.equal(safe.retryObserved,true);
  assert.deepEqual(safe.proxyEnvironment,{httpsProxyPresent:true});
  assert.doesNotMatch(JSON.stringify(safe),/private|password|secret/);
  for(const language of ['zh-CN','en']){
    const view=usagePresentation(inference,'',language);
    assert.ok(view.rows.some(row=>row[1]==='CODEX_TIMEOUT'));
    assert.ok(view.rows.some(row=>row[1]===(language==='en'?'Network or reconnect':'网络或重连')));
  }
  const bad=safeDiagnosticRecord({diagnostic:{code:'private error',phase:'private phase',classification:'private class',eventCount:Infinity,inputBytes:-1}});
  assert.deepEqual(bad,{schemaVersion:1});
});


test('actual state recording exposes safe live diagnostics without persisting diagnostic history',async()=>{
  const {createState,recordInference,serializeState,hydrateState}=await import('../src/ui/state.mjs');
  const state=createState({scopeKey:'diagnostic-state',initialPrompt:'Exact original'});
  recordInference(state,{generationId:'g1',newModelCalls:1,elapsedMs:90,diagnostic:{code:'CODEX_TIMEOUT',phase:'turn-started',classification:'network',stderr:'sensitive'},usage:null});
  assert.equal(safeDiagnosticRecord(state.lastInference).code,'CODEX_TIMEOUT');
  assert.ok(usagePresentation(state.lastInference).rows.some(row=>row[1]==='CODEX_TIMEOUT'));
  assert.doesNotMatch(JSON.stringify(state.usageLedger),/diagnostic|sensitive/);
  const saved=serializeState(state);
  assert.doesNotMatch(saved,/diagnostic\":|sensitive|CODEX_TIMEOUT/);
  const restored=hydrateState(saved,'diagnostic-state');
  assert.equal(restored.input,'Exact original');assert.equal(safeDiagnosticRecord(restored.lastInference),null);
});


test('friendly model names retain exact IDs and never relabel unknown models',()=>{
  assert.equal(modelDisplayName('gpt-6.2-sol'),'GPT-6.2 Sol');
  assert.equal(modelDisplayName('custom-model'),'custom-model');
  const options=[{id:'model-a',label:'Directory label'}];
  const view=usagePresentation(null,'model-a','en',options);
  assert.match(view.summary,/Next request: Directory label.*No calls yet/);
  assert.deepEqual(view.rows,[['Next request model','Directory label (model-a)']]);
  assert.doesNotMatch(view.summary,/unconfirmed|failed|Service returned/);
});

test('request, CLI report and service response remain independent of the next selection',()=>{
  const record={model:{requested:'request-a',runtime:'runtime-b',confirmed:'service-c'},usage:{totalTokens:12},status:'completed'};
  for(const lang of ['zh-CN','en']){
    const view=usagePresentation(record,'next-d',lang);
    assert.match(view.summary,/service-c/);
    assert.doesNotMatch(view.summary,/next-d/);
    assert.deepEqual(view.rows.slice(0,4).map(row=>row[1]),['next-d','request-a','runtime-b','service-c']);
  }
});

test('successful token usage does not manufacture a service model confirmation',()=>{
  const record={model:{requested:'gpt-6.2-sol'},status:'completed',usage:{totalTokens:123}};
  const view=usagePresentation(record,'gpt-6.2-sol');
  assert.match(view.summary,/请求模型：GPT-6.2 Sol/);
  assert.match(view.summary,/123 token/);
  assert.equal(view.rows.find(row=>row[0]==='服务返回模型')[1],'未返回；实际模型尚未确认');
  assert.equal(view.rows.find(row=>row[0]==='状态')[1],'已完成');
  assert.equal(record.model.confirmed,undefined);
});

test('historical model evidence survives cache reuse and restored records',()=>{
  const record={model:{requested:'old-request',confirmed:'old-service'},usage:{totalTokens:10}};
  for(const extra of [{cacheStatus:'hit'},{cacheStatus:'shared'},{restoredRecord:true},{previousQuestion:true}]){
    const view=usagePresentation({...record,...extra},'new-selection','en');
    assert.match(view.summary,/Service returned: old-service/);
    assert.equal(view.rows.find(row=>row[0]==='Recorded request model')[1],'old-request');
    assert.equal(view.rows.find(row=>row[0]==='Next request model')[1],'new-selection');
  }
});

test('failed and cancelled requests show outcome separately from model evidence',()=>{
  const failure=usagePresentation({model:{requested:'a',confirmed:'reported'},status:'failed',usage:{totalTokens:12}},'a');
  assert.match(failure.summary,/服务返回：reported.*未完成/);
  const cancelled=usagePresentation({model:{requested:'a'},status:'cancelled',newModelCalls:0,usage:null},'a','en');
  assert.match(cancelled.summary,/Cancelled/);
  assert.match(cancelled.rows.find(row=>row[0]==='Call')[1],/No separate generation/);
  assert.equal(cancelled.rows.find(row=>row[0]==='Total this call')[1],'Usage not reported');
});


test('changed model or effort labels old usage and time as historical',()=>{
  const record={model:{requested:'old'},usage:{totalTokens:10},elapsedMs:500};
  for(const extra of [{next:'new'},{next:'old',previousSettings:true}]){
    const view=usagePresentation({...record,...extra},extra.next,'en');
    assert.match(view.summary,/Previous settings/);
    assert.doesNotMatch(view.summary,/This call:/);
    assert.equal(view.rows.find(row=>row[0]==='Original generation usage')[1],'10 tokens');
    assert.equal(view.rows.find(row=>row[0]==='Original generation time')[1],'0.5 s');
  }
});
