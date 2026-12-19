import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {inspectEnvironment,runCodexCommand,REQUIRED_EXEC_FLAGS} from './preflight.mjs';

const knownCodes=new Set(['CODEX_NOT_FOUND','CODEX_INVALID_OVERRIDE','CODEX_UNSUPPORTED_LAUNCHER','CODEX_LAUNCHER_UNAVAILABLE','CODEX_VERSION_UNRECOGNIZED','CLI_START_FAILED','CLI_PROBE_FAILED','CLI_TIMEOUT','CLI_OUTPUT_LIMIT','PROCESS_EXIT_UNCONFIRMED','DIAGNOSTIC_BUDGET_EXCEEDED','ENOENT','EACCES','EPERM','EINVAL']);
const knownChecks=new Set(['node','codex-launcher','codex-version','plugin-marketplace-add','plugin-marketplace-list','plugin-add','plugin-list','exec-flags','app-server','login','desktop-host']);
const knownFlags=new Set([...REQUIRED_EXEC_FLAGS,'--listen']);
const safeCode=code=>knownCodes.has(code)?code:'CLI_PROBE_FAILED';
const safeVersion=value=>typeof value==='string'&&value.length<=96&&/^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]{1,64})?$/.test(value)?value:null;
const status=value=>['passed','failed','warning','not-tested'].includes(value)?value:'not-tested';
function isConfigured(env,name,platform) {
  // Match the Windows resolver's case-insensitive, sorted-key rule. Values are
  // inspected only for presence; no path, proxy URL, key or model slug is exported.
  const key=platform==='win32'?Object.keys(env).sort().find(key=>key.toLowerCase()===name.toLowerCase()):name;
  return key!==undefined&&typeof env[key]==='string'&&env[key].length>0;
}
function safePreflight(report) {
  return {
    nodeVersion:safeVersion(report?.nodeVersion),
    launcherKind:['native','npm'].includes(report?.launcherKind)?report.launcherKind:null,
    cliVersion:safeVersion(report?.cliVersion),
    prerequisitesPassed:report?.canInstall===true,
    loginStatus:['authenticated','not-authenticated','unknown'].includes(report?.login?.status)?report.login.status:'unknown',
    checks:Array.isArray(report?.checks)?report.checks.filter(check=>knownChecks.has(check?.id)).slice(0,12).map(check=>({
      id:check.id,status:status(check.status),
      ...(check.code?{code:safeCode(check.code)}:{}),
      ...(Array.isArray(check.missingFlags)?{missingFlags:check.missingFlags.filter(flag=>knownFlags.has(flag)).slice(0,REQUIRED_EXEC_FLAGS.length)}:{})
    })):[]
  };
}

/** One explicit local check. No inference, app-server, chat/config/auth-file reads,
 * network probe, plugin mutation, persistent process or raw command output. The
 * CLI may perform its normal log/cache housekeeping during harmless probes. */
export async function diagnoseEnvironment({env=process.env,cwd=process.cwd(),platform=process.platform,
  nodeVersion=process.versions.node,resolveCommand,runCommand=runCodexCommand,
  now=Date.now,totalBudgetMs=30000,probeTimeoutMs=5000}={}) {
  const started=now();
  const budget=Number.isFinite(totalBudgetMs)?Math.max(1,Math.min(30000,totalBudgetMs)):30000;
  const perProbe=Number.isFinite(probeTimeoutMs)?Math.max(1,Math.min(5000,probeTimeoutMs)):5000;
  let probes=0;
  const boundedRun=async(command,args,options)=>{
    const remaining=budget-Math.max(0,now()-started);
    if(remaining<=0)return {status:null,stdout:'',stderr:'',errorCode:'DIAGNOSTIC_BUDGET_EXCEEDED'};
    probes++;
    return runCommand(command,args,{...options,timeoutMs:Math.max(1,Math.min(perProbe,remaining)),maxOutputBytes:128*1024});
  };
  let environment;
  try {
    const {report}=await inspectEnvironment({env,cwd,nodeVersion,resolveCommand,runCommand:boundedRun});
    environment=safePreflight(report);
  }catch(error){
    environment={nodeVersion:safeVersion(nodeVersion),launcherKind:null,cliVersion:null,prerequisitesPassed:false,loginStatus:'unknown',
      checks:[{id:'codex-launcher',status:'failed',code:safeCode(error?.code)}]};
  }
  const present=name=>isConfigured(env,name,platform);
  const proxyPresent=name=>present(name)||present(name.toLowerCase());
  const proxy={httpsProxyPresent:proxyPresent('HTTPS_PROXY'),httpProxyPresent:proxyPresent('HTTP_PROXY'),allProxyPresent:proxyPresent('ALL_PROXY'),noProxyPresent:proxyPresent('NO_PROXY')};
  const report={schemaVersion:1,checkOnly:true,scope:'current-terminal-environment',environment,
    settings:{codexHomeOverridePresent:present('CODEX_HOME'),launcherOverridePresent:present('PROMPT_CODEX_BIN'),enhancementModelOverridePresent:present('PROMPT_CODEX_MODEL'),enhancementEffortOverridePresent:present('PROMPT_CODEX_EFFORT'),backendOverridePresent:present('PROMPT_BACKEND'),proxy},
    executionPolicy:{backend:'local-codex-cli-by-default',modelSelection:'panel-selection-or-enhancer-default',activeChatModel:'not-observed',runtimeModel:'not-observed',userConfig:'ignored-by-enhancement-exec',authentication:'selected-cli-environment',proxyEnvironment:'inherited-from-plugin-server'},
    notTested:['model-request','model-permission','network-connectivity','desktop-proxy-settings','desktop-host-connection','chat-context','installed-plugin-environment','panel-draft-state'],
    measurements:{probes,elapsedMs:Math.max(0,Math.round(now()-started)),probeBudgetMs:budget,perProbeTimeoutMs:perProbe,maximumProbeOutputBytes:128*1024},
    findings:[]};
  if(!environment.prerequisitesPassed)report.findings.push('cli-prerequisites-blocked');
  if(environment.launcherKind==='npm')report.findings.push('npm-launcher-selected-public-v1.0.0-compatibility-risk');
  if(environment.loginStatus==='not-authenticated')report.findings.push('cli-login-required');
  if(environment.loginStatus==='unknown')report.findings.push('cli-login-unknown');
  if(environment.checks.some(check=>check.code==='CLI_TIMEOUT'||check.code==='DIAGNOSTIC_BUDGET_EXCEEDED'))report.findings.push('local-cli-probe-timeout');
  if(environment.checks.some(check=>check.code==='PROCESS_EXIT_UNCONFIRMED'))report.findings.push('process-exit-unconfirmed-stop-retries');
  report.findings.push('desktop-and-child-cli-network-settings-may-differ','terminal-is-not-proof-of-desktop-child-environment','context-and-inference-not-tested');
  return report;
}

export function formatDiagnostics(report) {
  const env=report.environment;
  return ['ChatGPT Desktop Prompt Enhancer: local, redacted diagnostic',
    'Scope: this terminal environment; not proof of the installed desktop plugin environment.',
    'CLI: '+(env.cliVersion||'unconfirmed')+'; launcher: '+(env.launcherKind||'unresolved')+'; login: '+env.loginStatus+'.',
    'CLI prerequisites: '+(env.prerequisitesPassed?'passed':'blocked')+'. Model and network access were NOT tested.',
    ...env.checks.filter(check=>check.status!=='passed').map(check=>'['+check.status+'] '+check.id+(check.code?' ('+check.code+')':'')),
    'Proxy environment variables present: '+Object.entries(report.settings.proxy).filter(([,value])=>value).map(([name])=>name).join(', ')+'. Values are not exported.',
    'Enhancement runs a separate local Codex CLI with explicit model selection and --ignore-user-config.',
    'A working desktop chat does not prove the child CLI has the same proxy settings, model or access.',
    'No model request, app-server, chat read, plugin install, proxy change or draft access was performed.',
    'Codex may create its normal CLI logs/cache. This is not a zero-filesystem-write guarantee.',
    'Use --json for the bounded report; see docs/troubleshooting.md for interpretation.'].join('\n');
}
export function parseDiagnosticArguments(argv) {
  if(argv.some(arg=>arg!=='--json')||argv.filter(arg=>arg==='--json').length>1)throw Object.assign(new Error('Usage: node scripts/diagnose.mjs [--json]'),{code:'INVALID_ARGUMENTS'});
  return {json:argv.includes('--json')};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try {
    const options=parseDiagnosticArguments(process.argv.slice(2));
    const report=await diagnoseEnvironment();
    console.log(options.json?JSON.stringify(report,null,2):formatDiagnostics(report));
    process.exitCode=report.environment.prerequisitesPassed?0:1;
  }catch(error){
    console.error(error?.code==='INVALID_ARGUMENTS'?'Usage: node scripts/diagnose.mjs [--json]':'Diagnostic could not complete; no raw error details are exported.');
    process.exitCode=error?.code==='INVALID_ARGUMENTS'?2:1;
  }
}
