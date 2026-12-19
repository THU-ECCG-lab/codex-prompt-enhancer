import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {resolveCodexCommand} from '../src/codex-command.mjs';
import {watchProcess} from '../src/process-lifecycle.mjs';

export const REQUIRED_EXEC_FLAGS=Object.freeze(['--model','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','--output-schema','--output-last-message','--json','--config']);
const stripAnsi=value=>String(value||'').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'');
const escape=value=>value.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
const hasFlag=(text,flag)=>new RegExp('^\\s*(?:-[\\w?],\\s*)?'+escape(flag)+'(?=[\\s=<,]|$)','m').test(text);
const hasUsage=(text,tokens)=>new RegExp('(?:^|\\n)Usage:\\s*codex(?:\\.exe)?\\s+'+tokens.map(escape).join('\\s+')+'(?:\\s|$)','i').test(text);
const succeeded=result=>result && !result.errorCode && result.status===0;

// Use argument arrays without a shell. No model prompt or auth material is logged.
export function runCodexCommand(command,args,{cwd=process.cwd(),env=process.env,timeoutMs=8000,maxOutputBytes=256*1024,spawnProcess=spawn}={}) {
  return new Promise(resolveResult=>{
    let child;
    try {child=spawnProcess(command.command,[...command.argsPrefix,...args],{cwd,env,windowsHide:true,shell:false,stdio:['pipe','pipe','pipe']});}
    catch(error){resolveResult({status:null,stdout:'',stderr:'',errorCode:error.code||'CLI_START_FAILED'});return;}
    const lifecycle=watchProcess(child);
    let stdout='',stderr='',bytes=0,settled=false,stopping=false;
    const finish=result=>{
      if(settled)return;settled=true;clearTimeout(timer);
      resolveResult({stdout,stderr,...result});
    };
    const stop=errorCode=>{
      if(stopping||settled)return;stopping=true;
      lifecycle.terminate({timeoutMs:3000}).then(()=>finish({status:null,errorCode}),()=>finish({status:null,errorCode:'PROCESS_EXIT_UNCONFIRMED'}));
    };
    const timer=setTimeout(()=>stop('CLI_TIMEOUT'),timeoutMs);
    const consume=(target,chunk)=>{
      if(settled||stopping)return;
      bytes+=Buffer.byteLength(chunk);
      if(bytes>maxOutputBytes){stop('CLI_OUTPUT_LIMIT');return;}
      if(target==='stdout')stdout+=chunk;else stderr+=chunk;
    };
    child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
    child.stdout.on('data',chunk=>consume('stdout',chunk));child.stderr.on('data',chunk=>consume('stderr',chunk));
    child.once('error',error=>{if(lifecycle.isClosed())finish({status:null,errorCode:error.code||'CLI_START_FAILED'});else stop(error.code||'CLI_START_FAILED');});
    child.once('close',(status,signal)=>{if(!stopping)finish({status,signal:signal||null});});
    child.stdin.on('error',()=>{});child.stdin.end();
  });
}

export async function inspectEnvironment({nodeVersion=process.versions.node,binary,env=process.env,cwd=process.cwd(),resolveCommand=resolveCodexCommand,runCommand=runCodexCommand}={}) {
  const report={schemaVersion:1,checkOnly:true,nodeVersion,canInstall:false,launcherKind:null,cliVersion:null,
    login:{status:'unknown'},modelAccess:'not-tested',desktopHost:'not-tested',checks:[]};
  const add=(id,status,message,nextStep,extra={})=>report.checks.push({id,status,message,...(nextStep?{nextStep}:{}),...extra});
  const finish=command=>{
    add('desktop-host','not-tested','CLI checks do not verify the desktop host, persistent panel placement or draft API.',
      'Confirm the supported desktop capabilities in a separate real desktop test. The CLI does not prove GUI isolation.');
    report.canInstall=!report.checks.some(check=>check.status==='failed');
    return {report,command};
  };
  const major=Number(/^v?(\d+)\./.exec(String(nodeVersion))?.[1]);
  if(!Number.isFinite(major)||major<22){
    add('node','failed','Node.js 22 or newer is required.','Install a supported Node.js version, reopen the terminal and run this check again.');
    return finish(null);
  }
  add('node','passed','Node.js meets the minimum version.');
  let command;
  try {command=resolveCommand({binary,env,cwd});}
  catch(error){
    add('codex-launcher','failed','A safe Codex launcher could not be resolved.',
      error.code==='CODEX_INVALID_OVERRIDE'?'Correct or unset PROMPT_CODEX_BIN explicitly; an invalid override is never bypassed.':'Install the official Codex CLI or place its native executable on an absolute PATH entry. Supported npm installations are resolved without running .cmd/.bat files.',
      {code:error.code||'CODEX_LAUNCHER_UNAVAILABLE'});
    return finish(null);
  }
  report.launcherKind=command.kind;
  add('codex-launcher','passed',command.kind==='npm'?'Using the verified official npm JavaScript entry with Node.js.':'Using the resolved native Codex executable.');
  const probe=async args=>{
    try {return await runCommand(command,args,{cwd,env});}
    catch(error){return {status:null,stdout:'',stderr:'',errorCode:error.code||'CLI_PROBE_FAILED'};}
  };
  const fatal=result=>result?.errorCode==='PROCESS_EXIT_UNCONFIRMED';
  const version=await probe(['--version']);
  const versionText=stripAnsi(version.stdout+' '+version.stderr);
  if(!succeeded(version)||!/\bcodex(?:-cli)?\b/i.test(versionText)){
    add('codex-version','failed','The selected launcher did not return a recognized Codex version.',
      fatal(version)?'A probe process may still be running. Close it before retrying; no installation was started.':'Check the Codex installation and PROMPT_CODEX_BIN; do not point it at a general-purpose shell or unrelated program.',
      {code:version.errorCode||'CODEX_VERSION_UNRECOGNIZED'});
    return finish(command);
  }
  report.cliVersion=/\b\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?\b/.exec(versionText)?.[0]||'recognized';
  add('codex-version','passed','Codex reports a recognizable version.');
  const capabilities=[
    {id:'plugin-marketplace-add',tokens:['plugin','marketplace','add'],flags:[]},
    {id:'plugin-marketplace-list',tokens:['plugin','marketplace','list'],flags:['--json']},
    {id:'plugin-add',tokens:['plugin','add'],flags:['--json']},
    {id:'plugin-list',tokens:['plugin','list'],flags:['--json']},
    {id:'exec-flags',tokens:['exec'],flags:REQUIRED_EXEC_FLAGS},
    {id:'app-server',tokens:['app-server'],flags:['--listen']}
  ];
  for(const capability of capabilities){
    const result=await probe([...capability.tokens,'--help']);
    const text=stripAnsi(result.stdout+'\n'+result.stderr);
    const missing=capability.flags.filter(flag=>!hasFlag(text,flag));
    if(!succeeded(result)||!hasUsage(text,capability.tokens)||missing.length){
      add(capability.id,'failed','Required Codex capability is unavailable: '+capability.tokens.join(' ')+'.',
        fatal(result)?'A probe process may still be running. Close it before retrying; no installation was started.':'Update or select a compatible Codex CLI, then rerun the check. Required safety options are not removed to force compatibility.',
        {...(result.errorCode?{code:result.errorCode}:{}),...(missing.length?{missingFlags:missing}:{})});
      if(result.errorCode)return finish(command);
    }else add(capability.id,'passed','Available: '+capability.tokens.join(' ')+(capability.flags.length?' and required options.':'.'));
  }
  const login=await probe(['login','status']);
  const loginText=stripAnsi(login.stdout+' '+login.stderr);
  if(fatal(login)){
    add('login','failed','Login status could not be checked because process exit was not confirmed.',
      'Close any stalled probe before retrying. No plugin registration or installation was started.',{code:login.errorCode});
  }else if(succeeded(login)){
    report.login.status='authenticated';
    add('login','passed','Codex reports a signed-in session. Model access and inference were not tested.');
  }else if(/not logged in|not authenticated|logged out|未登录|尚未登录/i.test(loginText)){
    report.login.status='not-authenticated';
    add('login','warning','Codex is not signed in. This does not prevent plugin installation.',
      'Run codex login in the intended environment before generating a rewrite. No sign-in or model request is performed by this check.');
  }else add('login','warning','Login status is unknown. This does not by itself prevent plugin installation.',
    'Run codex login status in the intended environment. Model access remains unverified.',{...(login.errorCode?{code:login.errorCode}:{})});
  return finish(command);
}

export function formatPreflight(report) {
  const labels={passed:'OK',failed:'BLOCKED',warning:'NOTE','not-tested':'UNVERIFIED'};
  return ['ChatGPT Desktop Prompt Enhancer environment check',...report.checks.flatMap(check=>[
    '['+labels[check.status]+'] '+check.message,...(check.nextStep?['  Next: '+check.nextStep]:[]),
    ...(check.missingFlags?.length?['  Missing options: '+check.missingFlags.join(', ')]:[])
  ]),'Installation prerequisites: '+(report.canInstall?'ready':'blocked')+'.',
    'Model access and desktop-host behavior were not tested. Probes do not generate a rewrite or modify plugin registration.'].join('\n');
}

export function parseCheckArguments(argv,{install=false}={}) {
  if(argv.some(arg=>!['--check','--json'].includes(arg)))throw Object.assign(new Error('Usage: node scripts/'+(install?'install':'preflight')+'.mjs [--check] [--json]'),{code:'INVALID_ARGUMENTS'});
  return {checkOnly:!install||argv.includes('--check'),json:argv.includes('--json')};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const options=parseCheckArguments(process.argv.slice(2));
    const {report}=await inspectEnvironment();
    console.log(options.json?JSON.stringify(report,null,2):formatPreflight(report));
    process.exitCode=report.canInstall?0:1;
  }catch(error){console.error(error.message);process.exitCode=error.code==='INVALID_ARGUMENTS'?2:1;}
}
