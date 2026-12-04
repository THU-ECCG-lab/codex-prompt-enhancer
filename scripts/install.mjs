// All probes and conflict checks run before the first registration/install command.
import {readFile,realpath} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verifyInventory} from './package-files.mjs';
import {inspectEnvironment,runCodexCommand,formatPreflight,parseCheckArguments} from './preflight.mjs';
import {resolveCodexCommand} from '../src/codex-command.mjs';
const defaultRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const failure=(code,message,nextStep)=>Object.assign(new Error(message),{code,nextStep});

async function inspectPackage(root){
  try{
    const runtime=resolve(root,'plugin');
    const plugin=JSON.parse(await readFile(resolve(runtime,'plugin.json'),'utf8'));
    const catalog=JSON.parse(await readFile(resolve(root,'.agents/plugins/marketplace.json'),'utf8'));
    const manifest=JSON.parse(await readFile(resolve(runtime,'PACKAGE_MANIFEST.json'),'utf8'));
    if(catalog.name!=='codex-prompt-enhancer'||plugin.name!=='research-prompt-preview'||plugin.version!==manifest.version||manifest.name!==plugin.name)throw new Error('Unexpected package identity');
    if(!Array.isArray(catalog.plugins)||catalog.plugins.length!==1||catalog.plugins[0].name!==plugin.name||catalog.plugins[0].source?.source!=='local'||catalog.plugins[0].source?.path!=='./plugin')throw new Error('Marketplace does not reference the included plugin');
    await verifyInventory(runtime,manifest);
    return {runtime,plugin,catalog,manifest};
  }catch{
    throw failure('PACKAGE_INVALID','The local plugin package is missing, changed or inconsistent.',
      'Use a verified prebuilt Release, or run npm ci and npm run build from a source checkout. No installation was started.');
  }
}

export async function installPlugin({root=defaultRoot,checkOnly=false,nodeVersion=process.versions.node,binary,env=process.env,
  resolveCommand=resolveCodexCommand,runCommand=runCodexCommand,platform=process.platform}={}) {
  root=resolve(root);
  const {plugin,catalog,manifest}=await inspectPackage(root);
  const {report,command}=await inspectEnvironment({nodeVersion,binary,env,cwd:root,resolveCommand,runCommand});
  report.checks.unshift({id:'package',status:'passed',message:'Included plugin files match the package identity and SHA-256 inventory.'});
  const result={ok:false,outcome:'blocked',version:plugin.version,report,installation:{marketplaceAdded:false,pluginInstalled:false}};
  const block=(id,message,nextStep)=>{
    report.checks.push({id,status:'failed',message,nextStep});report.canInstall=false;
    return result;
  };
  if(!report.canInstall)return result;
  async function invoke(args,{write=false,json=false}={}){
    let output;
    try {output=await runCommand(command,args,{cwd:root,env,timeoutMs:write?30000:8000,maxOutputBytes:8*1024*1024});}
    catch(error){throw failure(error.code||'CLI_FAILED','The Codex command could not complete.',
      write?'Inspect Codex plugin state before retrying; registration or installation may have started.':'Check the CLI and rerun --check. No installation was started.');}
    if(output.errorCode||output.status!==0)throw failure(output.errorCode||'CLI_FAILED','Codex could not complete '+args.slice(0,3).join(' ')+'.',
      write?'Inspect Codex plugin state before retrying; existing plugins were not removed.':'Check the CLI and rerun --check. No installation was started.');
    if(!json)return output;
    try{return JSON.parse(output.stdout);}catch{throw failure('CLI_JSON_INVALID','Codex returned an unexpected response format.',
      write?'Inspect the plugin state before retrying; a CLI operation may already have completed.':'Select a compatible CLI and rerun --check. No installation was started.');}
  }
  const installed=await invoke(['plugin','list','--json'],{json:true});
  if(!Array.isArray(installed?.installed)||installed.installed.some(item=>!item||typeof item!=='object'))return block('plugin-state','Plugin inventory could not be validated.','Use a compatible Codex CLI and rerun --check; no installation was started.');
  const collision=installed.installed.find(item=>item.name===plugin.name&&item.marketplaceName!==catalog.name&&item.enabled!==false);
  if(collision)return block('source-conflict','An enabled copy from another marketplace already exists.',
    'Copy important drafts and standing instructions, then disable that older source in the intended Codex environment. No plugin was changed and drafts are not migrated automatically.');
  const current=installed.installed.find(item=>item.name===plugin.name&&item.marketplaceName===catalog.name&&item.version===plugin.version);
  if(current){
    report.checks.push({id:'already-installed',status:current.enabled===false?'warning':'passed',
      message:'This version is already installed; nothing was overwritten.',
      ...(current.enabled===false?{nextStep:'Enable it in the intended Codex environment when ready; this script does not override an intentional disabled state.'}:{})});
    return {...result,ok:true,outcome:checkOnly?'checked':'already-installed'};
  }
  const marketplaces=await invoke(['plugin','marketplace','list','--json'],{json:true});
  if(!Array.isArray(marketplaces?.marketplaces)||marketplaces.marketplaces.some(item=>!item||typeof item!=='object'))return block('marketplace-state','Marketplace inventory could not be validated.','Use a compatible Codex CLI and rerun --check; no installation was started.');
  const existing=marketplaces.marketplaces.find(item=>item.name===catalog.name);
  const canonical=async path=>{const value=await realpath(path);return platform==='win32'?value.toLowerCase():value;};
  if(existing){
    let same=false;
    try{same=typeof existing.root==='string'&&await canonical(existing.root)===await canonical(root);}catch{}
    if(!same)return block('marketplace-conflict','This marketplace is registered at another or unavailable directory.',
      'Use the registered checkout or review that environment’s marketplace configuration. No configuration was changed.');
  }
  report.checks.push({id:'source-conflicts',status:'passed',message:'No conflicting enabled source or marketplace directory was found.'});
  if(checkOnly)return {...result,ok:true,outcome:'checked'};
  if(!existing){
    await invoke(['plugin','marketplace','add',root],{write:true});
    result.installation.marketplaceAdded=true;
  }
  const added=await invoke(['plugin','add',plugin.name+'@'+catalog.name,'--json'],{write:true,json:true});
  if(added.version!==plugin.version||!added.installedPath)throw failure('INSTALL_RESPONSE_INVALID','Installation returned an unexpected version or missing directory.',
    'Inspect Codex plugin state before retrying; a CLI operation has already run.');
  try {await verifyInventory(added.installedPath,manifest);}
  catch {throw failure('INSTALL_VERIFY_FAILED','Codex reported installation, but the installed files could not be verified.',
    'The installation may already have completed. Run codex plugin list --json and review the plugin state before retrying. Existing plugins were not removed.');}
  result.installation.pluginInstalled=true;
  return {...result,ok:true,outcome:'installed'};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  let options;
  try{
    options=parseCheckArguments(process.argv.slice(2),{install:true});
    const result=await installPlugin({checkOnly:options.checkOnly});
    if(options.json)console.log(JSON.stringify(result,null,2));
    else{
      console.log(formatPreflight(result.report));
      if(result.outcome==='checked')console.log('Read-only check finished. No marketplace or plugin was changed. CODEX_HOME was inherited unchanged.');
      if(result.outcome==='already-installed')console.log('This version is already installed. Nothing was overwritten.');
      if(result.outcome==='installed')console.log('Installed and verified v'+result.version+'. Save drafts, fully quit the intended Codex desktop, wait for that instance to finish exiting, then reopen it and open the prompt enhancer panel. Avoid rapid relaunches; do not force-kill shared processes or clear state.');
    }
    process.exitCode=result.ok?0:1;
  }catch(error){
    const record={ok:false,outcome:'error',error:{code:error.code||'INSTALL_FAILED',message:error.message,...(error.nextStep?{nextStep:error.nextStep}:{})}};
    if(options?.json)console.error(JSON.stringify(record,null,2));else console.error(error.message+(error.nextStep?'\nNext: '+error.nextStep:''));
    process.exitCode=error.code==='INVALID_ARGUMENTS'?2:1;
  }
}
