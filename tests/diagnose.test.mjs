import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseEnvironment,formatDiagnostics,parseDiagnosticArguments} from '../scripts/diagnose.mjs';
import {REQUIRED_EXEC_FLAGS} from '../scripts/preflight.mjs';

const privateText='PRIVATE-path-account-project-token-must-not-leak';
const launcher={command:'C:\\'+privateText+'\\codex.exe',argsPrefix:[],kind:'native'};
const ok=stdout=>({status:0,stdout,stderr:''});
function fixture({login='authenticated',override,kind='native'}={}) {
  const calls=[];
  return {calls,resolveCommand:()=>({...launcher,kind}),runCommand:async(command,args,options)=>{
    calls.push({command,args:[...args],options});
    const custom=override?.(args,calls.length);if(custom!==undefined)return custom;
    if(args.join(' ')==='--version')return ok('codex-cli 1.2.3\n'+privateText);
    if(args.join(' ')==='login status')return login==='authenticated'?ok('Logged in as '+privateText):login==='not-authenticated'?{status:1,stdout:'Not logged in '+privateText,stderr:''}:{status:3,stdout:'',stderr:privateText};
    if(args.at(-1)==='--help'){
      const tokens=args.slice(0,-1),key=tokens.join(' ');
      const flags=key==='exec'?REQUIRED_EXEC_FLAGS:key==='app-server'?['--listen']:key==='plugin marketplace add'?[]:['--json'];
      return ok('Usage: codex '+key+' [OPTIONS]\n'+flags.map(flag=>'  '+flag+' <VALUE>').join('\n')+'\n'+privateText);
    }
    throw new Error(privateText);
  }};
}

test('diagnostic runs only bounded local CLI version, help and login probes',async()=>{
  const fake=fixture(),env={CODEX_HOME:privateText,HTTPS_PROXY:'http://user:secret@'+privateText,OPENAI_API_KEY:privateText};
  const report=await diagnoseEnvironment({...fake,env});
  assert.equal(report.environment.prerequisitesPassed,true);
  assert.equal(report.environment.cliVersion,'1.2.3');
  assert.equal(report.environment.loginStatus,'authenticated');
  assert.equal(fake.calls.length,8);
  assert.ok(fake.calls.every(({args})=>args.at(-1)==='--help'||['--version','login status'].includes(args.join(' '))));
  assert.ok(fake.calls.every(({options})=>options.env===env&&options.timeoutMs<=5000&&options.timeoutMs>0&&options.maxOutputBytes===128*1024));
  assert.ok(report.notTested.includes('network-connectivity'));
  assert.ok(report.notTested.includes('installed-plugin-environment'));
  assert.ok(!JSON.stringify(report).includes(privateText));
  assert.ok(!formatDiagnostics(report).includes(privateText));
  assert.equal(report.settings.proxy.httpsProxyPresent,true);
  assert.equal(report.executionPolicy.runtimeModel,'not-observed');
});

test('no proxy endpoints, arbitrary configuration strings or raw error codes escape',async()=>{
  const fake=fixture({override:args=>args[0]==='--version'?{status:1,stdout:privateText,stderr:privateText,errorCode:privateText}:undefined});
  const report=await diagnoseEnvironment({...fake,env:{PROMPT_CODEX_BIN:privateText,PROMPT_CODEX_MODEL:privateText,PROMPT_CODEX_EFFORT:privateText,PROMPT_BACKEND:privateText,CODEX_HOME:privateText,HTTP_PROXY:privateText,NO_PROXY:privateText}});
  assert.equal(report.environment.prerequisitesPassed,false);
  assert.equal(report.environment.checks.find(x=>x.code)?.code,'CLI_PROBE_FAILED');
  assert.equal(report.settings.enhancementModelOverridePresent,true);
  assert.equal(report.settings.backendOverridePresent,true);
  assert.ok(!JSON.stringify(report).includes(privateText));
});

test('Windows environment presence matches resolver case and does not echo values',async()=>{
  const fake=fixture();
  const report=await diagnoseEnvironment({...fake,platform:'win32',env:{https_proxy:privateText,ALL_PROXY:privateText,prompt_codex_bin:privateText,codex_home:privateText}});
  assert.equal(report.settings.proxy.httpsProxyPresent,true);
  assert.equal(report.settings.proxy.allProxyPresent,true);
  assert.equal(report.settings.launcherOverridePresent,true);
  assert.equal(report.settings.codexHomeOverridePresent,true);
  assert.ok(!JSON.stringify(report).includes(privateText));
});

test('npm selection is a public-v1.0.0 risk, not an asserted root cause',async()=>{
  const fake=fixture({kind:'npm'});
  const report=await diagnoseEnvironment({...fake,env:{}});
  assert.equal(report.environment.launcherKind,'npm');
  assert.ok(report.findings.includes('npm-launcher-selected-public-v1.0.0-compatibility-risk'));
  assert.ok(report.findings.includes('terminal-is-not-proof-of-desktop-child-environment'));
});

test('CLI authentication is independent of model/network success',async()=>{
  for(const login of ['authenticated','not-authenticated','unknown']) {
    const report=await diagnoseEnvironment({...fixture({login}),env:{}});
    assert.equal(report.environment.loginStatus,login);
    assert.ok(report.notTested.includes('model-permission'));
    assert.ok(report.notTested.includes('network-connectivity'));
    assert.equal(report.environment.prerequisitesPassed,true);
  }
});

test('total budget prevents further subprocesses without misreporting process termination',async()=>{
  let clock=0;
  const fake=fixture({override:args=>{if(args[0]==='--version'){clock=40;return ok('codex-cli 1.2.3');}}});
  const report=await diagnoseEnvironment({...fake,env:{},now:()=>clock,totalBudgetMs:30});
  assert.equal(fake.calls.length,1);
  assert.equal(report.measurements.probes,1);
  assert.equal(report.environment.prerequisitesPassed,false);
  assert.ok(report.environment.checks.some(check=>check.code==='DIAGNOSTIC_BUDGET_EXCEEDED'));
  assert.ok(!report.findings.includes('process-exit-unconfirmed-stop-retries'));
});

test('a probe timeout or unconfirmed exit stops further probes and preserves classification',async()=>{
  for(const code of ['CLI_TIMEOUT','PROCESS_EXIT_UNCONFIRMED']){
    const fake=fixture({override:args=>args[0]==='plugin'?{status:null,stdout:privateText,stderr:privateText,errorCode:code}:undefined});
    const report=await diagnoseEnvironment({...fake,env:{}});
    assert.equal(fake.calls.length,2);
    assert.equal(report.environment.prerequisitesPassed,false);
    assert.ok(report.environment.checks.some(check=>check.code===code));
    assert.ok(!JSON.stringify(report).includes(privateText));
  }
});

test('resolver exceptions are sanitized and do not spawn any process',async()=>{
  let runs=0;
  const report=await diagnoseEnvironment({env:{},resolveCommand:()=>{throw Object.assign(new Error(privateText),{code:'CODEX_INVALID_OVERRIDE'});},runCommand:()=>{runs++;}});
  assert.equal(runs,0);
  assert.equal(report.environment.prerequisitesPassed,false);
  assert.ok(report.environment.checks.some(check=>check.code==='CODEX_INVALID_OVERRIDE'));
  assert.ok(!JSON.stringify(report).includes(privateText));
});

test('older Node exits before resolving the CLI and extreme limits stay bounded',async()=>{
  let calls=0;
  const report=await diagnoseEnvironment({env:{},nodeVersion:'20.1.0',resolveCommand:()=>{calls++;return launcher;},totalBudgetMs:1e20,probeTimeoutMs:1e20});
  assert.equal(calls,0);assert.equal(report.environment.prerequisitesPassed,false);
  assert.equal(report.measurements.probeBudgetMs,30000);assert.equal(report.measurements.perProbeTimeoutMs,5000);
});

test('diagnostic accepts JSON only and never echoes unknown argument content',()=>{
  assert.deepEqual(parseDiagnosticArguments([]),{json:false});
  assert.deepEqual(parseDiagnosticArguments(['--json']),{json:true});
  assert.throws(()=>parseDiagnosticArguments(['--json','--json']),/Usage:/);
  assert.throws(()=>parseDiagnosticArguments([privateText]),error=>error.code==='INVALID_ARGUMENTS'&&!error.message.includes(privateText));
});

test('POSIX lowercase proxy variables count as present without exporting their values',async()=>{
  const report=await diagnoseEnvironment({...fixture(),platform:'linux',env:{https_proxy:privateText,http_proxy:privateText}});
  assert.equal(report.settings.proxy.httpsProxyPresent,true);
  assert.equal(report.settings.proxy.httpProxyPresent,true);
  assert.ok(!JSON.stringify(report).includes(privateText));
});
