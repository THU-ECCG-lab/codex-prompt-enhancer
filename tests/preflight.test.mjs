import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,sep,basename} from 'node:path';
import {inspectEnvironment,runCodexCommand,REQUIRED_EXEC_FLAGS,parseCheckArguments} from '../scripts/preflight.mjs';
import {installPlugin} from '../scripts/install.mjs';
import {inventory} from '../scripts/package-files.mjs';

const launcher={command:process.execPath,argsPrefix:['synthetic-official-codex-entry.js'],kind:'npm'};
const ok=stdout=>({status:0,stdout,stderr:''});
function help(tokens){
  const key=tokens.join(' ');
  const flags=key==='exec'?REQUIRED_EXEC_FLAGS:key==='app-server'?['--listen']:key==='plugin marketplace add'?[]:['--json'];
  return 'Usage: codex '+key+' [OPTIONS]\nOptions:\n'+flags.map(flag=>'  '+flag+' <VALUE>').join('\n')+'\n';
}
function fixtureRunner({login='signed-out',override,installed=[],marketplaces=[],root}={}){
  const calls=[];
  const runCommand=async(command,args,options)=>{
    calls.push({command,args:[...args],env:options.env});
    const custom=override?.(args);if(custom!==undefined)return custom;
    const key=args.join(' ');
    if(key==='--version')return ok('codex-cli 1.2.3');
    if(args.at(-1)==='--help')return ok(help(args.slice(0,-1)));
    if(key==='login status')return login==='signed-out'?{status:1,stdout:'Not logged in',stderr:''}:login==='signed-in'?ok('Logged in using a synthetic session'):{status:2,stdout:'',stderr:'Unable to determine status'};
    if(key==='plugin list --json')return ok(JSON.stringify({installed}));
    if(key==='plugin marketplace list --json')return ok(JSON.stringify({marketplaces}));
    if(args[0]==='plugin'&&args[1]==='marketplace'&&args[2]==='add')return ok('Synthetic registration only');
    if(args[0]==='plugin'&&args[1]==='add')return ok(JSON.stringify({version:'1.2.3',installedPath:join(root,'plugin')}));
    throw new Error('Unexpected command: '+key);
  };
  return {calls,runCommand,resolveCommand:()=>launcher};
}
const writes=calls=>calls.filter(({args})=>args[0]==='plugin'&&args.includes('add')&&!args.includes('--help'));
async function packageFixture(){
  const root=await mkdtemp(join(tmpdir(),'codex-preflight-test-'));
  await mkdir(join(root,'.agents','plugins'),{recursive:true});await mkdir(join(root,'plugin','dist'),{recursive:true});
  await writeFile(join(root,'.agents','plugins','marketplace.json'),JSON.stringify({name:'codex-prompt-enhancer',plugins:[{name:'research-prompt-preview',source:{source:'local',path:'./plugin'}}]}));
  await writeFile(join(root,'plugin','plugin.json'),JSON.stringify({name:'research-prompt-preview',version:'1.2.3'}));
  await writeFile(join(root,'plugin','dist','server.mjs'),'// Synthetic package; no server is launched.\n');
  await writeFile(join(root,'plugin','PACKAGE_MANIFEST.json'),JSON.stringify({name:'research-prompt-preview',version:'1.2.3',files:await inventory(join(root,'plugin'))}));
  return root;
}
async function cleanup(root){
  const target=resolve(root),base=resolve(tmpdir())+sep;
  assert.ok(target.startsWith(base)&&basename(target).startsWith('codex-preflight-test-'));
  await rm(target,{recursive:true,force:true});
}

test('preflight rejects old Node before resolving or running any CLI',async()=>{
  let calls=0;
  const {report}=await inspectEnvironment({nodeVersion:'20.19.0',resolveCommand:()=>{calls++;return launcher;},runCommand:()=>{calls++;}});
  assert.equal(calls,0);assert.equal(report.canInstall,false);assert.equal(report.checks[0].id,'node');
});
test('preflight reports an invalid explicit launcher without fallback or exposing its path',async()=>{
  const secretPath='private-path-must-not-be-printed';
  const {report}=await inspectEnvironment({resolveCommand:()=>{throw Object.assign(new Error(secretPath),{code:'CODEX_INVALID_OVERRIDE'});}});
  assert.equal(report.canInstall,false);assert.equal(report.checks.find(check=>check.id==='codex-launcher').code,'CODEX_INVALID_OVERRIDE');
  assert.ok(!JSON.stringify(report).includes(secretPath));
});
test('preflight treats sign-in as a generation prerequisite, not an installation requirement',async()=>{
  const fake=fixtureRunner(),env={CODEX_HOME:'synthetic-home'};
  const {report}=await inspectEnvironment({...fake,nodeVersion:'22.12.0',env});
  assert.equal(report.canInstall,true);assert.equal(report.launcherKind,'npm');
  assert.equal(report.login.status,'not-authenticated');assert.equal(report.modelAccess,'not-tested');assert.equal(report.desktopHost,'not-tested');
  assert.equal(writes(fake.calls).length,0);
  assert.ok(fake.calls.every(call=>call.env===env));
  assert.ok(fake.calls.every(({args})=>args.at(-1)==='--help'||['--version','login status'].includes(args.join(' '))));
});
test('unrecognized login state is explicit and does not claim model or desktop readiness',async()=>{
  const fake=fixtureRunner({login:'unknown'});
  const {report}=await inspectEnvironment(fake);
  assert.equal(report.canInstall,true);assert.equal(report.login.status,'unknown');
  assert.equal(report.checks.find(check=>check.id==='login').status,'warning');
  assert.equal(report.desktopHost,'not-tested');assert.equal(report.modelAccess,'not-tested');
});
test('missing marketplace commands and required JSON support block installation',async()=>{
  for(const missing of ['plugin marketplace add','plugin marketplace list','plugin add','plugin list']){
    const fake=fixtureRunner({override:args=>args.join(' ')===missing+' --help'?{status:2,stdout:'',stderr:'unsupported command'}:undefined});
    const {report}=await inspectEnvironment(fake);
    assert.equal(report.canInstall,false,missing);assert.ok(report.checks.some(check=>check.status==='failed'&&check.message.includes(missing)));
    assert.equal(writes(fake.calls).length,0);
  }
});
test('preflight rejects exec that lacks a safety flag and app-server without stdio listen support',async()=>{
  for(const target of ['exec','app-server']){
    const fake=fixtureRunner({override:args=>args.join(' ')===target+' --help'?ok(help([target]).replace(target==='exec'?'  --ignore-user-config <VALUE>\n':'  --listen <VALUE>\n','')):undefined});
    const {report}=await inspectEnvironment(fake);
    assert.equal(report.canInstall,false);
    const check=report.checks.find(check=>check.id===(target==='exec'?'exec-flags':'app-server'));
    assert.ok(check.missingFlags.includes(target==='exec'?'--ignore-user-config':'--listen'));
    assert.match(check.nextStep,/safety options are not removed/);
  }
});
test('preflight stops further probes if a process exit cannot be confirmed',async()=>{
  const fake=fixtureRunner({override:args=>args[0]==='plugin'?{status:null,stdout:'',stderr:'',errorCode:'PROCESS_EXIT_UNCONFIRMED'}:undefined});
  const {report}=await inspectEnvironment(fake);
  assert.equal(report.canInstall,false);assert.equal(fake.calls.length,2);
  assert.ok(report.checks.some(check=>check.code==='PROCESS_EXIT_UNCONFIRMED'));
});
test('a resolved npm JavaScript entry runs through Node without a native Codex executable or shell',async()=>{
  const root=await packageFixture();
  try{
    const directory=join(root,'npm launcher & fixture');await mkdir(directory);
    const entry=join(directory,'codex entry.js');
    const helpMap=Object.fromEntries([['plugin','marketplace','add'],['plugin','marketplace','list'],['plugin','add'],['plugin','list'],['exec'],['app-server']].map(tokens=>[tokens.join(' '),help(tokens)]));
    await writeFile(entry,'const args=process.argv.slice(2);const helps='+JSON.stringify(helpMap)+';const key=args.join(" ");if(key==="--version")console.log("codex-cli 1.2.3");else if(key==="login status"){console.log("Not logged in");process.exitCode=1;}else if(args.at(-1)==="--help"&&helps[args.slice(0,-1).join(" ")])console.log(helps[args.slice(0,-1).join(" ")]);else{process.stderr.write("Unexpected command; no inference is allowed");process.exitCode=99;}\n');
    const {report}=await inspectEnvironment({cwd:root,resolveCommand:()=>({command:process.execPath,argsPrefix:[entry],kind:'npm'}),runCommand:runCodexCommand,env:{...process.env,CODEX_HOME:join(root,'unused-home')}});
    assert.equal(report.canInstall,true,JSON.stringify(report.checks));assert.equal(report.login.status,'not-authenticated');
  }finally{await cleanup(root);}
});
test('installer --check validates package and source conflicts with zero mutation commands',async()=>{
  const root=await packageFixture();
  try{
    const fake=fixtureRunner({root}),env={CODEX_HOME:'synthetic-isolated-home'};
    const result=await installPlugin({root,checkOnly:true,...fake,env});
    assert.equal(result.ok,true);assert.equal(result.outcome,'checked');
    assert.deepEqual(result.installation,{marketplaceAdded:false,pluginInstalled:false});
    assert.equal(writes(fake.calls).length,0);assert.ok(fake.calls.every(call=>call.env===env));
    assert.ok(fake.calls.some(({args})=>args.join(' ')==='plugin marketplace list --json'));
  }finally{await cleanup(root);}
});
test('installer blocks unsupported CLI before registration, installation or inventory operations',async()=>{
  const root=await packageFixture();
  try{
    const fake=fixtureRunner({root,override:args=>args.join(' ')==='plugin add --help'?{status:2,stdout:'',stderr:'unsupported'}:undefined});
    const result=await installPlugin({root,...fake});
    assert.equal(result.ok,false);assert.equal(writes(fake.calls).length,0);
    assert.ok(!fake.calls.some(({args})=>args.join(' ')==='plugin list --json'));
  }finally{await cleanup(root);}
});
test('installer preserves old enabled-source and different-marketplace-directory safeguards',async()=>{
  const root=await packageFixture();
  try{
    const oldSource=fixtureRunner({root,installed:[{name:'research-prompt-preview',marketplaceName:'other-source',enabled:true}]});
    assert.equal((await installPlugin({root,checkOnly:true,...oldSource})).ok,false);assert.equal(writes(oldSource.calls).length,0);
    const other=join(root,'other-checkout');await mkdir(other);
    const oldPath=fixtureRunner({root,marketplaces:[{name:'codex-prompt-enhancer',root:other}]});
    assert.equal((await installPlugin({root,...oldPath})).ok,false);assert.equal(writes(oldPath.calls).length,0);
  }finally{await cleanup(root);}
});
test('installer refuses malformed inventories and changed package bytes before any writes',async()=>{
  const root=await packageFixture();
  try{
    const fake=fixtureRunner({root,override:args=>args.join(' ')==='plugin list --json'?ok('{}'):undefined});
    assert.equal((await installPlugin({root,...fake})).ok,false);assert.equal(writes(fake.calls).length,0);
    await writeFile(join(root,'plugin','dist','server.mjs'),'changed');
    let resolverCalled=false;
    await assert.rejects(installPlugin({root,resolveCommand:()=>{resolverCalled=true;return launcher;}}),error=>error.code==='PACKAGE_INVALID');
    assert.equal(resolverCalled,false);
  }finally{await cleanup(root);}
});
test('synthetic installation runs mutation commands only after successful probes and conflict checks',async()=>{
  const root=await packageFixture();
  try{
    const fake=fixtureRunner({root});
    const result=await installPlugin({root,...fake});
    assert.equal(result.ok,true);assert.equal(result.outcome,'installed');
    assert.equal(result.report.login.status,'not-authenticated');
    assert.deepEqual(writes(fake.calls).map(call=>call.args.slice(0,3)),[['plugin','marketplace','add'],['plugin','add','research-prompt-preview@codex-prompt-enhancer']]);
    const firstWrite=fake.calls.findIndex(call=>writes([call]).length);
    assert.ok(fake.calls.slice(0,firstWrite).some(({args})=>args.join(' ')==='plugin marketplace list --json'));
  }finally{await cleanup(root);}
});
test('an already installed disabled version is not silently enabled or overwritten',async()=>{
  const root=await packageFixture();
  try{
    const fake=fixtureRunner({root,installed:[{name:'research-prompt-preview',marketplaceName:'codex-prompt-enhancer',version:'1.2.3',enabled:false}]});
    const result=await installPlugin({root,...fake});
    assert.equal(result.outcome,'already-installed');assert.equal(writes(fake.calls).length,0);
    assert.equal(result.report.checks.find(check=>check.id==='already-installed').status,'warning');
  }finally{await cleanup(root);}
});
test('check arguments keep diagnostics read-only and reject unrecognized installation switches',()=>{
  assert.deepEqual(parseCheckArguments(['--check','--json'],{install:true}),{checkOnly:true,json:true});
  assert.equal(parseCheckArguments([]).checkOnly,true);
  assert.throws(()=>parseCheckArguments(['--force'],{install:true}),error=>error.code==='INVALID_ARGUMENTS');
});

test('post-install verification errors hide the installed path and report that installation may have completed',async()=>{
  const root=await packageFixture();
  try{
    const missingPath=join(root,'private-installed-cache-that-does-not-exist');
    const fake=fixtureRunner({root,override:args=>args[0]==='plugin'&&args[1]==='add'&&!args.includes('--help')
      ?ok(JSON.stringify({version:'1.2.3',installedPath:missingPath})):undefined});
    await assert.rejects(installPlugin({root,...fake}),error=>{
      assert.equal(error.code,'INSTALL_VERIFY_FAILED');
      const visible=error.message+' '+error.nextStep;
      assert.ok(!visible.includes(root));assert.ok(!visible.includes(missingPath));assert.ok(!visible.includes('ENOENT'));
      assert.match(error.nextStep,/installation may already have completed/i);
      assert.match(error.nextStep,/codex plugin list --json/);
      assert.match(error.nextStep,/Existing plugins were not removed/);
      return true;
    });
    assert.equal(writes(fake.calls).length,2);
    assert.ok(!fake.calls.some(({args})=>args.includes('remove')||args.includes('uninstall')));
  }finally{await cleanup(root);}
});
