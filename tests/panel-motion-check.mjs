// Isolated synthetic host: interaction timing, accessibility and bounded idle work.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
const output=resolve(process.argv[2]||'artifacts/motion');
await mkdir(output,{recursive:false});
const version=JSON.parse(await readFile('package.json','utf8')).version;
const origin='http://127.0.0.1:41844';
const server=spawn(process.execPath,['tests/v07-host-fixture.mjs'],{cwd:process.cwd(),env:{...process.env,PROMPT_FIXTURE_PORT:'41844'},windowsHide:true,stdio:['ignore','pipe','pipe']});
let browser;
const errors=[],checks=[];
try{
 await new Promise((resolveReady,reject)=>{
  const timer=setTimeout(()=>reject(Error('Fixture startup timeout')),10000);
  server.stdout.on('data',text=>{if(String(text).includes(origin)){clearTimeout(timer);resolveReady();}});
  server.on('error',reject);
 });
 browser=await chromium.launch({headless:true,executablePath:process.env.PROMPT_TEST_BROWSER||undefined});
 const context=await browser.newContext({viewport:{width:1120,height:1000},colorScheme:'light'});
 await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);
 const frame=page.frames().find(f=>f.url().endsWith('/panel'));
 const idle=()=>frame.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'));
 await frame.locator('#reconnect').waitFor({state:'visible'});await frame.locator('#reconnect').click();
 await frame.waitForFunction(()=>!document.querySelector('#enhance').disabled);
 await page.locator('iframe').evaluate(el=>{el.style.width='420px';el.style.height='1000px';el.style.maxWidth='none';});
 await idle();
 assert.match(await frame.locator('body').evaluate(e=>getComputedStyle(e).fontFamily),/^"Microsoft YaHei UI"/);
 assert.equal(await frame.locator('#originalTab').evaluate(e=>getComputedStyle(e).fontSize),'14px');
 const original=await frame.locator('#originalInput').inputValue();
 const expand=await frame.evaluate(async()=>{
  const details=document.querySelector('#fixedDetails'),field=document.querySelector('#fixedConstraints');
  const height=()=>details.getBoundingClientRect().height;
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const collapsed=height();details.open=true;
  await pause(70);const mid=height();await pause(720);const opened=height();
  field.focus();details.open=false;details.querySelector('summary').focus();field.focus();
  const focusEscaped=document.activeElement!==field;
  await pause(70);const closing=height();await pause(720);const closed=height();
  return {collapsed,mid,opened,closing,closed,focusEscaped,supported:CSS.supports('interpolate-size','allow-keywords')&&CSS.supports('selector(details::details-content)')&&CSS.supports('interactivity','inert')};
 });
 if(expand.supported){
  assert.ok(expand.mid>expand.collapsed&&expand.mid<expand.opened,JSON.stringify(expand));
  assert.ok(expand.closing>expand.closed&&expand.closing<expand.opened,JSON.stringify(expand));
 }
 assert.ok(Math.abs(expand.closed-expand.collapsed)<1);
 assert.equal(expand.focusEscaped,true,JSON.stringify(expand));
 checks.push('Disclosure opens and closes through intermediate sizes; closed inputs are not focusable');
 await frame.locator('#collapsePanel').click();
 assert.equal(await frame.locator('#panelBody').evaluate(e=>e.inert),true);
 assert.equal(await frame.locator('#panelBody').getAttribute('aria-hidden'),'true');
 await idle();assert.equal(await frame.locator('#panelBody').isVisible(),false);
 await frame.locator('#collapsePanel').click();await idle();
 assert.equal(await frame.locator('#panelBody').evaluate(e=>e.inert),false);
 assert.equal(await frame.locator('#originalInput').inputValue(),original);
 // Interrupt a transition before it finishes; the latest click wins.
 await frame.evaluate(async()=>{
  const pause=ms=>new Promise(r=>setTimeout(r,ms)),toggle=document.querySelector('#collapsePanel');
  for(let i=0;i<6;i++){toggle.click();await pause(35);}
  const detail=document.querySelector('#contextDetails');
  for(let i=0;i<6;i++){detail.open=!detail.open;await pause(35);}
 });
 await idle();
 assert.equal(await frame.locator('#panelBody').isVisible(),true);
 assert.equal(await frame.locator('#contextDetails').evaluate(e=>e.open),false);
 checks.push('Panel collapse is inert immediately, rapid reversals settle correctly and text survives');
 await frame.locator('#compareToggle').click();await idle();
 assert.equal(await frame.locator('.editor:visible').count(),2);
 assert.equal(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await frame.locator('#compareToggle').click();await idle();
 await frame.locator('#enhance').click();
 await frame.waitForFunction(()=>document.querySelector('#enhance').getAttribute('aria-busy')==='true');
 await frame.waitForFunction(()=>document.querySelector('#candidateInput').value&&!document.querySelector('#stageDraft').disabled);
 await page.locator('#slowRead').click();
 await frame.locator('#stageDraft').click();
 await frame.waitForFunction(()=>document.querySelector('#stageDraft').getAttribute('aria-busy')==='true');
 assert.ok(!/已加入/.test(await frame.locator('#stageDraft').textContent()));
 await frame.waitForFunction(()=>document.querySelector('#stageDraft').dataset.progress==='complete');
 assert.equal(await frame.locator('#stageDraft').textContent(),'已加入 · 未发送');
 assert.equal(await frame.locator('#stageDraft [data-icon="adopt"]').count(),1);
 await idle();
 assert.equal(JSON.parse(await page.locator('#result').textContent()).send,false);
 await frame.locator('#refreshContext').click();
 await frame.waitForFunction(()=>document.querySelector('#refreshContext').getAttribute('aria-busy')==='true');
 await frame.waitForFunction(()=>document.querySelector('#refreshContext').getAttribute('aria-busy')==='false');
 await page.locator('#slowRead').click();
 checks.push('Compare keeps both editors readable; pending adoption waits for the real host result and never sends');
 await frame.locator('#restoreOriginal').click();await idle();
 await frame.locator('#fixedDetails>summary').click();await idle();
 await frame.locator('#fixedConstraints').fill('保留原文与撤销；采用后由我手动发送。');
 for(const theme of ['light','dark']){
  await page.locator(theme==='light'?'#hostLight':'#hostDark').click();await idle();
  await frame.locator('#workspace').screenshot({path:join(output,'expanded-'+theme+'.png'),animations:'disabled'});
 }
 await frame.locator('#fixedDetails>summary').click();await idle();
 const layout=[];
 for(const width of [320,360,420,540,820]){
  await page.locator('iframe').evaluate((el,w)=>el.style.width=w+'px',width);
  for(const lang of ['zh-CN','en']){
   await frame.locator('#settingsDetails>summary').click();await idle();
   await frame.locator('#languageSelect').selectOption(lang);
   assert.equal(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await frame.locator('#settingsDetails>summary').click();await idle();
   assert.equal(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   layout.push({width,lang,overflow:false});
  }
 }
 checks.push('Chinese/English expanded and folded settings stay within 320–820px');
 await page.emulateMedia({reducedMotion:'reduce'});
 await frame.locator('#settingsDetails>summary').click();
 await frame.locator('#originalTab').click();
 assert.equal(await frame.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length),0);
 await frame.locator('#clearDraft').click();
 assert.equal(await frame.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length),0);
 await frame.locator('#undo').click();
 await frame.locator('#settingsDetails>summary').click();
 await page.emulateMedia({reducedMotion:'no-preference'});
 await idle();
 const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
 const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.filter(m=>['JSHeapUsedSize','Nodes','JSEventListeners'].includes(m.name)).map(m=>[m.name,m.value]));
 await cdp.send('HeapProfiler.collectGarbage');const before=await metrics();
 await frame.evaluate(async()=>{
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  for(let i=0;i<20;i++){
   document.querySelector('#fixedDetails').open=true;await pause(740);
   document.querySelector('#fixedDetails').open=false;await pause(740);
  }
 });
 await idle();await cdp.send('HeapProfiler.collectGarbage');const after=await metrics();
 assert.equal(after.JSEventListeners,before.JSEventListeners);
 assert.ok(after.Nodes<=before.Nodes+8);
 assert.equal(await frame.evaluate(()=>document.getAnimations().length),0);
 checks.push('Reduced motion has immediate states; 40 disclosure changes leave no animations or growing listeners');
 // Exercise the native fallback by removing only progressive enhancement rules.
 await frame.evaluate(()=>{
  function remove(group){for(let i=group.cssRules.length-1;i>=0;i--){const rule=group.cssRules[i];if(rule.conditionText?.includes('interpolate-size'))group.deleteRule(i);else if(rule.cssRules)remove(rule);}}
  for(const sheet of document.styleSheets)remove(sheet);
 });
 await frame.locator('#contextDetails>summary').click();await idle();
 assert.equal(await frame.locator('#conversationContext').isVisible(),true);
 await frame.locator('#contextDetails>summary').click();await idle();
 assert.equal(await frame.locator('#conversationContext').isVisible(),false);
 await frame.locator('#collapsePanel').click();await idle();
 assert.equal(await frame.locator('#panelBody').isVisible(),false);
 await frame.locator('#collapsePanel').click();await idle();
 assert.equal(await frame.locator('#panelBody').isVisible(),true);
 checks.push('Removing optional size transitions preserves native disclosure and panel operation');
 assert.deepEqual(errors,[]);
 const report={verified:true,version,checks,expand,layout,before,after,realModelCalls:0,realChatSends:0,realTranscriptReads:0,scope:'Synthetic headless host; heap includes fixture frame.'};
 await writeFile(join(output,'result.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(report));
}finally{await browser?.close();if(server.exitCode===null)server.kill();}
