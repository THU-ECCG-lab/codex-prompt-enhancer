// An isolated headless browser; never attaches to the user's browser or composer.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
const output=resolve(process.argv[2] || 'artifacts/browser');
const origin='http://127.0.0.1:'+(process.env.PROMPT_FIXTURE_PORT||41747);
await mkdir(dirname(output),{recursive:true});
const version=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8')).version;
await mkdir(output); // Refuse to overwrite an earlier verification.
const server=spawn(process.execPath,['tests/v07-host-fixture.mjs'],{cwd:process.cwd(),windowsHide:true,stdio:['ignore','pipe','pipe']});
let logs=''; server.stderr.on('data',x=>{logs=(logs+x).slice(-4000);});
let browser, page, frame;
const contextTrace=[];
const checks=[],errors=[];
const wait=async(fn,message,ms=10000)=>{const until=Date.now()+ms;while(Date.now()<until){if(await fn())return;await new Promise(r=>setTimeout(r,80));}throw new Error(message);};
try{
  await new Promise((resolveReady,reject)=>{const timer=setTimeout(()=>reject(Error('Fixture did not start: '+logs)),10000);server.once('error',reject);server.once('exit',code=>reject(Error('Fixture exited: '+code+' '+logs)));server.stdout.on('data',x=>{if(String(x).includes(origin)){clearTimeout(timer);resolveReady();}});});
  browser=await chromium.launch({headless:true,executablePath:process.env.PROMPT_TEST_BROWSER || undefined});
  const context=await browser.newContext({viewport:{width:1280,height:900},colorScheme:'light'});
  await context.addInitScript(()=>{const original=Storage.prototype.setItem;window.__draftWrites=0;Storage.prototype.setItem=function(key,value){if(key.startsWith('research-prompt-preview:v1:'))window.__draftWrites++;return original.call(this,key,value);};});
  await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  page.on('response',async response=>{
    if(new URL(response.url()).pathname!=='/tool')return;
    try {
      const request=response.request().postDataJSON(), data=await response.json(), result=data.result?.structuredContent;
      contextTrace.push({tool:request.name,forceRead:request.arguments?.forceRead,refreshes:data.refreshes,reads:data.reads,messageVersion:data.messageVersion,summary:result?.contextPacket?.conversationSummary,sync:result?.sync,error:result?.error});
      if(contextTrace.length>40)contextTrace.shift();
    } catch {}
  });
  await page.goto(origin);
  await wait(()=>page.frames().some(f=>f.url().includes('/panel')),'No embedded panel');
  frame=page.frames().find(f=>f.url().includes('/panel'));
  await wait(()=>frame.locator('#reconnect').isVisible(),'Missing in-place reconnect after initial status failure');
  await frame.locator('#reconnect').click();
  await wait(async()=>!(await frame.locator('#enhance').isDisabled()),'Reconnect did not enable generation');
  checks.push('Initial connection failure recovers in the same panel');
  assert.match(await frame.locator('#usageSummary').textContent(),/待调用：GPT-6.2 Sol.*尚未调用/);
  await frame.locator('#usageDetails>summary').click();
  assert.match(await frame.locator('#usageBreakdown').textContent(),/下次请求模型.*gpt-6.2-sol/);
  await frame.locator('#workspace').screenshot({path:join(output,'model-before-call.png')});
  await frame.locator('#usageDetails>summary').click();
  const a='第一问：请比较 1.20 的两种记录方法，只讨论，不修改文件。';
  await frame.locator('#fixedDetails>summary').click();
  await frame.locator('#fixedConstraints').fill('只讨论，不修改文件。保留数字与单位。');
  await frame.locator('#fixedDetails>summary').click();
  await frame.locator('#originalInput').fill(a);await frame.locator('#enhance').click();
  await wait(async()=>(await frame.locator('#candidateInput').inputValue()).startsWith(a),'First question did not generate');
  assert.ok((await page.locator('#payload').textContent()).includes('本聊天固定约束'));
  checks.push('Fixed constraints reach the generation payload');
  await frame.locator('#usageDetails>summary').click();
  assert.match(await frame.locator('#usageSummary').textContent(),/请求模型：GPT-6.2 Sol/);
  assert.match(await frame.locator('#usageBreakdown').textContent(),/实际模型尚未确认/);
  assert.match(await frame.locator('#usageBreakdown').textContent(),/已完成/);
  const callsBeforeSelection=await page.locator('#calls').textContent();
  await frame.locator('#settingsDetails>summary').click();
  await frame.locator('#modelSelect').selectOption('gpt-6.2-astra');
  assert.match(await frame.locator('#usageSummary').textContent(),/请求模型：GPT-6.2 Sol.*上次配置/);
  const evidence=await frame.locator('#usageBreakdown').textContent();
  assert.match(evidence,/下次请求模型GPT-6.2 Astra \(gpt-6.2-astra\)/);
  assert.match(evidence,/本条记录请求模型GPT-6.2 Sol \(gpt-6.2-sol\)/);
  assert.match(await frame.locator('#modelLatencyNote').textContent(),/high \/ xhigh \/ max.*可能导致增强超时/);
  await frame.locator('#workspace').screenshot({path:join(output,'model-evidence-zh.png')});
  await frame.locator('#languageSelect').selectOption('en');
  assert.equal(await frame.locator('label[for="modelSelect"]').textContent(),'Next request model');
  assert.match(await frame.locator('#usageSummary').textContent(),/Requested: GPT-6.2 Sol.*Previous settings/);
  assert.match(await frame.locator('#usageBreakdown').textContent(),/actual model unconfirmed/);
  assert.match(await frame.locator('#modelLatencyNote').textContent(),/may lead to a timeout.*low \/ medium/);
  await frame.locator('#workspace').screenshot({path:join(output,'model-evidence-en.png')});
  assert.equal(await frame.locator('#originalInput').inputValue(),a);
  assert.equal(await page.locator('#calls').textContent(),callsBeforeSelection);
  await frame.locator('#languageSelect').selectOption('zh-CN');
  await frame.locator('#modelSelect').selectOption('gpt-6.2-sol');
  await frame.locator('#settingsDetails>summary').click();
  await frame.locator('#usageDetails>summary').click();
  checks.push('Next model and historical evidence stay separate in both languages; changing display sends no model request');
  await frame.locator('#originalTab').click();
  const b='第二问：请保留 3 个选项与 1.20，只评估，不实施。';
  await frame.locator('#originalInput').fill(b);await frame.locator('#enhance').click();
  await wait(async()=>(await frame.locator('#candidateInput').inputValue()).startsWith(b),'Second question reused prior candidate');
  await frame.locator('#restoreOriginal').click();
  assert.equal(await frame.locator('#candidateInput').inputValue(),b);
  await frame.locator('#undo').click();
  assert.ok((await frame.locator('#candidateInput').inputValue()).startsWith(b));
  checks.push('Directly replacing original, restore and undo all stay on the current question');
  await page.locator('#newMessage').click();
  // The synthetic host mutates context asynchronously; await its acknowledgement before refreshing.
  await wait(async()=>(await page.locator('#transcript').textContent()).includes('对话更新编号：1'),'Synthetic conversation update was not acknowledged');
  // Hold a focus refresh in flight to reproduce the manual-click loss deterministically.
  let releaseBackground, finishBackground, backgroundHeld=false;
  const backgroundFinished=new Promise(resolveFinished=>{finishBackground=resolveFinished;});
  const backgroundGate=new Promise(resolveGate=>{releaseBackground=resolveGate;});
  const holdBackground=async route=>{
    const request=route.request().postDataJSON();
    if(!backgroundHeld && request.name==='prompt_refresh_context' && request.arguments?.forceRead===false){
      backgroundHeld=true;await backgroundGate;
      try { await route.continue(); } finally { finishBackground(); }
      return;
    }
    await route.continue();
  };
  await page.route(origin+'/tool',holdBackground);
  try {
    await frame.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await wait(()=>backgroundHeld,'Focus refresh was not intercepted');
    assert.equal(await frame.locator('#refreshContext').isDisabled(),false,'Background focus refresh swallowed the manual refresh button');
    await frame.locator('#refreshContext').click();
  } finally {
    releaseBackground();
    if(backgroundHeld)await backgroundFinished;
    await page.unroute(origin+'/tool',holdBackground);
  }
  await wait(()=>contextTrace.some(entry=>entry.tool==='prompt_refresh_context' && entry.forceRead===true && entry.messageVersion===1),'Manual refresh did not force a read after the background check');
  await wait(async()=>(await frame.locator('#liveContext').textContent()).includes('对话更新编号：1'),'Refreshed panel did not receive the new background');
  await wait(()=>frame.locator('#acknowledgeCandidate').isVisible(),'New background did not require review');
  const candidate=await frame.locator('#candidateInput').inputValue();
  await frame.locator('#candidateTab').click();
  await frame.locator('#candidateInput').fill(candidate+' ');
  assert.equal(await frame.locator('#stageDraft').isDisabled(),true);
  await frame.locator('#acknowledgeCandidate').click();
  await wait(async()=>!(await frame.locator('#stageDraft').isDisabled()),'Explicit review did not enable draft');
  await frame.locator('#stageDraft').click();
  await wait(async()=>(await page.locator('#result').textContent()).includes('"send": false'),'Adoption was not an unsent draft');
  let adopted=JSON.parse(await page.locator('#result').textContent());
  assert.equal(adopted.send,false);assert.equal(adopted.target,'active');assert.equal(adopted.draftCount,1);
  assert.equal(await frame.locator('#panelBody').isVisible(),true);
  checks.push('New background requires explicit review; whitespace does not bypass; adoption stays open and send:false');
  await page.locator('#restartService').click();
  await wait(async()=>(await page.locator('#service').textContent())==='服务重启：1','Synthetic service restart was not acknowledged');
  const manualRefresh=async label=>{
    const previous=contextTrace.filter(entry=>entry.tool==='prompt_refresh_context' && entry.forceRead===true).length;
    await frame.locator('#refreshContext').click();
    await wait(()=>contextTrace.filter(entry=>entry.tool==='prompt_refresh_context' && entry.forceRead===true).length>previous,label+' did not return a forced read');
    await wait(async()=>!(await frame.locator('#refreshContext').isDisabled()),label+' did not finish');
  };
  await manualRefresh('Restart refresh');
  assert.equal(await frame.locator('#originalInput').inputValue(),b);
  checks.push('Service restart recovery preserves text in the same panel');
  const writes=await frame.evaluate(()=>window.__draftWrites);
  await manualRefresh('Unchanged refresh');
  assert.equal(await frame.evaluate(()=>window.__draftWrites),writes);
  assert.equal(await frame.locator('#textDiff').evaluate(e=>e.childNodes.length),0);
  checks.push('Unchanged refresh does not write draft storage; folded diff has no retained DOM');
  await frame.locator('#originalTab').click();
  await page.locator('#imeCommit').click();
  assert.equal(await frame.locator('#originalInput').inputValue(),'新的中文问题：只讨论指标，不执行。');
  await frame.locator('#enhance').click();
  await wait(async()=>(await frame.locator('#candidateInput').inputValue()).startsWith('新的中文问题'),'IME commit was replaced');
  await frame.locator('#restoreOriginal').click();
  assert.equal(await frame.locator('#candidateInput').inputValue(),'新的中文问题：只讨论指标，不执行。');
  checks.push('Composition event ordering retains the new Chinese input');
  await frame.locator('#workspace').screenshot({path:join(output,'panel-light.png')});
  await page.locator('#hostDark').click();
  await wait(async()=>await frame.locator('html').getAttribute('data-theme')==='dark','Theme did not update');
  await frame.locator('#workspace').screenshot({path:join(output,'panel-dark.png')});
  await page.setViewportSize({width:390,height:900});
  await frame.locator('#fixedDetails>summary').click();
  await frame.locator('#workspace').screenshot({path:join(output,'panel-narrow.png')});
  assert.equal(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  checks.push('Light, dark and narrow panel render without horizontal overflow');
  await frame.locator('#originalTab').click();
  const failedOriginal='合成超时测试：只整理问题，不修改文件。';
  await frame.locator('#originalInput').fill(failedOriginal);
  await page.request.post(origin+'/fixture/failGeneration');
  await frame.locator('#enhance').click();
  await wait(async()=>(await frame.locator('#notice').textContent()).includes('增强超时'),'Missing classified failure');
  await frame.locator('#usageDetails>summary').click();
  await wait(()=>frame.locator('#copyDiagnostic').isVisible(),'Safe diagnostic was lost in state recording');
  assert.match(await frame.locator('#usageBreakdown').textContent(),/CODEX_TIMEOUT/);
  assert.match(await frame.locator('#usageSummary').textContent(),/未完成/);
  assert.match(await frame.locator('#usageBreakdown').textContent(),/状态未完成/);
  await frame.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedDiagnostic=text;}}}));
  await frame.locator('#copyDiagnostic').click();
  const diagnosticText=await frame.evaluate(()=>window.__copiedDiagnostic);
  assert.equal(JSON.parse(diagnosticText).code,'CODEX_TIMEOUT');
  assert.doesNotMatch(diagnosticText,/PRIVATE-DO-NOT-COPY|合成超时测试/);
  assert.equal(await frame.locator('#originalInput').inputValue(),failedOriginal);
  await frame.locator('#restoreOriginal').click();
  assert.equal(await frame.locator('#candidateInput').inputValue(),failedOriginal);
  const savedDrafts=await frame.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('research-prompt-preview:v1:')).map(key=>localStorage.getItem(key)).join(''));
  assert.doesNotMatch(savedDrafts,/CODEX_TIMEOUT|PRIVATE-DO-NOT-COPY/);
  checks.push('Failure diagnostics survive real UI state, copy safely, preserve original and stay out of stored history');
  await frame.locator('#originalTab').click();
  await frame.locator('#originalInput').fill('长'.repeat(20001));
  await wait(()=>frame.locator('#inputWarning').isVisible(),'Missing oversized-input warning');
  assert.equal((await frame.locator('#originalInput').inputValue()).length,20001);
  assert.equal(await frame.locator('#enhance').isDisabled(),true);
  checks.push('Oversized original is preserved and blocked before model invocation');
  const retainedOriginal='恢复测试：只核对最新的合成背景。';
  await frame.locator('#originalInput').fill(retainedOriginal);
  await frame.locator('#enhance').click();
  await wait(async()=>(await frame.locator('#candidateInput').inputValue()).startsWith(retainedOriginal),'Missing draft before the recovery test');
  const retainedCandidate=await frame.locator('#candidateInput').inputValue();
  const modelCount=async()=>(await page.locator('#calls').textContent()).split('；')[0];
  const callsBeforeFatal=await modelCount();
  const draftBeforeFatal=await page.locator('#result').textContent();
  await page.request.post(origin+'/fixture/fatal');
  await frame.locator('#enhance').click();
  await wait(()=>frame.locator('#reloadWarning').isVisible(),'Unconfirmed exit did not show a recovery instruction');
  assert.match(await frame.locator('#reloadWarning').textContent(),/完全退出桌面应用/);
  assert.match(await frame.locator('#notice').textContent(),/后台进程退出未确认/);
  assert.equal(await frame.locator('#reconnect').isVisible(),false);
  assert.equal(await frame.locator('#refreshContext').isDisabled(),true);
  assert.equal(await frame.locator('#enhance').isDisabled(),true);
  assert.equal(await frame.locator('#stageDraft').isDisabled(),true);
  assert.equal(await frame.locator('#originalInput').inputValue(),retainedOriginal);
  assert.equal(await frame.locator('#candidateInput').inputValue(),retainedCandidate);
  assert.equal(await modelCount(),callsBeforeFatal);
  await frame.locator('#settingsDetails>summary').click();
  await frame.locator('#languageSelect').selectOption('en');
  assert.match(await frame.locator('#reloadWarning').textContent(),/fully quit the desktop app/);
  await frame.locator('#languageSelect').selectOption('zh-CN');
  await frame.locator('#settingsDetails>summary').click();
  checks.push('An unconfirmed exit before generation stops retries, keeps drafts and gives the correct recovery action in both languages');

  async function remountPanel(number) {
    await page.locator('#remount').click();
    await wait(()=>page.frames().some(item=>item.url()===origin+'/panel?mount='+number),'Synthetic panel did not reopen');
    frame=page.frames().find(item=>item.url()===origin+'/panel?mount='+number);
  }
  await remountPanel(1);
  await wait(()=>frame.locator('#reloadWarning').isVisible(),'Reopening the panel should not bypass the original service lock');
  assert.equal(await frame.locator('#originalInput').inputValue(),retainedOriginal);
  assert.equal(await frame.locator('#candidateInput').inputValue(),retainedCandidate);
  assert.equal(await modelCount(),callsBeforeFatal);

  await page.locator('#restartService').click();
  await wait(async()=>(await page.locator('#service').textContent())==='服务重启：2','Recovery service restart was not acknowledged');
  await remountPanel(2);
  await wait(async()=>!(await frame.locator('#enhance').isDisabled()),'New service did not allow generation');
  assert.equal(await frame.locator('#originalInput').inputValue(),retainedOriginal);
  assert.equal(await frame.locator('#candidateInput').inputValue(),retainedCandidate);
  await frame.locator('#enhance').click();
  await wait(async()=>(await frame.locator('#notice').textContent()).includes('候选稿可编辑'),'New service could not generate again');
  assert.equal(await page.locator('#result').textContent(),draftBeforeFatal);
  checks.push('Panel reopen preserves the service lock and drafts; real service replacement restores generation in the same simulated chat');
  assert.deepEqual(errors,[]);
  const record={verified:true,version,checks,errors,realModelCalls:0,realChatSends:0,realTranscriptReads:0,headless:true};
  await writeFile(join(output,'result.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(record));
}catch(error){
  let syntheticState;
  try {
    syntheticState={host:await page.locator('#transcript').textContent(),panel:await frame.evaluate(()=>({liveContext:document.querySelector('#liveContext')?.textContent,notice:document.querySelector('#notice')?.textContent,candidate:document.querySelector('#candidateInput')?.value,reviewHidden:document.querySelector('#acknowledgeCandidate')?.hidden,workspace:document.querySelector('#workspace')?.dataset,visibility:document.visibilityState,drafts:Object.keys(localStorage).filter(key=>key.startsWith('research-prompt-preview:v1:')).map(key=>localStorage.getItem(key))}))};
    await frame.locator('#workspace').screenshot({path:join(output,'failure.png')});
  } catch {}
  await writeFile(join(output,'failure.json'),JSON.stringify({message:error.message,errors,logs,checks,syntheticState,contextTrace},null,2)+'\n',{flag:'wx'});throw error;
}finally{await browser?.close();if(server.exitCode===null)server.kill();}
