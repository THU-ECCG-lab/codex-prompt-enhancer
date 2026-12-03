// Uses the supported Codex CLI. Does not directly rewrite host config or remove other plugins.
import {readFile,realpath} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {verifyInventory} from './package-files.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),runtime=resolve(root,'plugin');
const plugin=JSON.parse(await readFile(resolve(runtime,'plugin.json'),'utf8'));
const catalog=JSON.parse(await readFile(resolve(root,'.agents/plugins/marketplace.json'),'utf8'));
const manifest=JSON.parse(await readFile(resolve(runtime,'PACKAGE_MANIFEST.json'),'utf8'));
if(Number(process.versions.node.split('.')[0])<22)throw new Error('Node.js 22 or newer is required');
if(catalog.name!=='codex-prompt-enhancer'||plugin.name!=='research-prompt-preview'||plugin.version!==manifest.version||manifest.name!==plugin.name)throw new Error('Unexpected package identity');
if(!Array.isArray(catalog.plugins)||catalog.plugins.length!==1||catalog.plugins[0].name!==plugin.name||catalog.plugins[0].source?.source!=='local'||catalog.plugins[0].source?.path!=='./plugin')throw new Error('Marketplace must reference exactly the included ./plugin directory');
await verifyInventory(runtime,manifest);
const binary=process.env.PROMPT_CODEX_BIN||'codex';
function cli(args) {
  const result=spawnSync(binary,args,{cwd:root,encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,shell:false});
  if(result.error)throw new Error('Could not start Codex. Add its native executable to PATH or set PROMPT_CODEX_BIN. No install was performed.');
  if(result.status!==0)throw new Error('Codex command failed: codex '+args.join(' ')+'\n'+(result.stderr||result.stdout).slice(-4000));
  try{return JSON.parse(result.stdout);}catch{throw new Error('Codex did not return the expected JSON response');}
}
const installed=cli(['plugin','list','--json']);
const collision=installed.installed?.find(item=>item.name===plugin.name&&item.marketplaceName!==catalog.name&&item.enabled!==false);
if(collision)throw new Error('An enabled copy from another marketplace already exists. Save your original and rewrite, then disable the older source in Codex before installing this public package. Existing drafts are not migrated automatically. No changes were made.');
const current=installed.installed?.find(item=>item.name===plugin.name&&item.marketplaceName===catalog.name&&item.version===plugin.version);
if(current) {console.log('Version '+plugin.version+' is already installed. Nothing was overwritten.');process.exit(0);}
const marketplaces=cli(['plugin','marketplace','list','--json']);
const existing=marketplaces.marketplaces?.find(item=>item.name===catalog.name);
const canonical=async path=>{const value=await realpath(path);return process.platform==='win32'?value.toLowerCase():value;};
if(existing&&await canonical(existing.root)!==await canonical(root))throw new Error('This marketplace is registered at another directory. Use its existing checkout or review the marketplace configuration. No changes were made.');
if(!existing) {
  const result=spawnSync(binary,['plugin','marketplace','add',root],{cwd:root,encoding:'utf8',windowsHide:true,shell:false});
  if(result.error||result.status!==0)throw new Error('Marketplace registration failed. Existing plugin installations were not removed.');
}
const result=cli(['plugin','add',plugin.name+'@'+catalog.name,'--json']);
if(result.version!==plugin.version||!result.installedPath)throw new Error('Installation returned an unexpected version or missing directory; inspect Codex before retrying.');
await verifyInventory(result.installedPath,manifest);
console.log('Installed and verified Codex Prompt Enhancer v'+plugin.version+'.');
console.log('Save current drafts, fully quit and reopen Codex, then ask: Open the prompt enhancer panel.');
