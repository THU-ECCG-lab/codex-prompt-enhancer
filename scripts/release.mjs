// Reproducible ZIP from a strict allowlist; only Node built-ins are used.
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {deflateRawSync} from 'node:zlib';
import {listFiles,containedPath,sha256} from './package-files.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const pkg=JSON.parse(await readFile(resolve(root,'package.json'),'utf8'));
const output=resolve(root,'release','v'+pkg.version);
try {await access(output);throw new Error('Release output already exists; never overwrite a published release');}
catch(error){if(error.code!=='ENOENT')throw error;}
await import('./build.mjs');
const selected=['README.md','README.zh-CN.md','LICENSE','THIRD_PARTY_NOTICES.md','.agents/plugins/marketplace.json','scripts/install.mjs','scripts/preflight.mjs','scripts/diagnose.mjs','scripts/package-files.mjs','src/codex-command.mjs','src/process-lifecycle.mjs'];
for(const file of ['CHANGELOG.md','SECURITY.md','CONTRIBUTING.md']){try{await access(resolve(root,file));selected.push(file);}catch(error){if(error.code!=='ENOENT')throw error;}}
for(const dir of ['plugin','third-party-licenses'])for(const file of await listFiles(resolve(root,dir)))selected.push(dir+'/'+file);
try{for(const file of await listFiles(resolve(root,'docs')))if(/\.(?:md|png|jpg|jpeg|webp|svg)$/i.test(file))selected.push('docs/'+file);}
catch(error){if(error.code!=='ENOENT')throw error;}
selected.sort();
const entries=[];
for(const file of selected)entries.push({name:'codex-prompt-enhancer-'+pkg.version+'/'+file,bytes:await readFile(containedPath(root,file))});
entries.push({name:'codex-prompt-enhancer-'+pkg.version+'/INSTALL.txt',bytes:Buffer.from(
  'ChatGPT Desktop Prompt Enhancer v'+pkg.version+'\n\n'+(pkg.version.includes('-')?'PRE-RELEASE: check the release notes before installing.\n\n':'')+
  'Only local Codex sessions in the ChatGPT desktop app are supported.\n目前仅支持 ChatGPT 桌面端的 Codex 本地模式。\nRead docs/installation.md and docs/upgrading.md before installation or a source change.\nRequires Node.js >=22 and a compatible Codex CLI.\nRead-only environment and package check:\n  node scripts/install.mjs --check\n\nInstall in the intended environment only after checks pass:\n  node scripts/install.mjs\n\nSign in with codex login before generating rewrites; installation itself does not call a model.\nCLI checks do not verify desktop-host capabilities.\n\nFor redacted CLI diagnostics (no model call): node scripts/diagnose.mjs --json.\n\nHigh reasoning effort (high/xhigh/max), long originals or large context may exceed the 90-second generation deadline. Try low/medium, shorten or split the text, or choose another available model. Timeout alone does not identify its cause.\n\nKeep the registered directory in a stable location. Save drafts, fully quit the intended ChatGPT desktop app, wait for that instance to finish exiting, then reopen it.\nExisting installations may require a marketplace source switch. Preserve the old package and source details. Do not uninstall the plugin or clear storage to bypass a conflict. Sources are not migrated automatically.\nSee README.md or README.zh-CN.md for features, updates and validation limitations.\n')});
entries.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc32=bytes=>{let n=0xffffffff;for(const byte of bytes)n=crcTable[(n^byte)&255]^(n>>>8);return(n^0xffffffff)>>>0;};
const local=[],central=[];let offset=0;
for(const {name,bytes} of entries) {
  const filename=Buffer.from(name,'utf8'),compressed=deflateRawSync(bytes,{level:9});
  if(filename.length>65535||bytes.length>100*1024*1024)throw new Error('Release entry exceeds the supported size limit');
  const crc=crc32(bytes),header=Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt16LE(8,8);header.writeUInt16LE(0x21,12);
  header.writeUInt32LE(crc,14);header.writeUInt32LE(compressed.length,18);header.writeUInt32LE(bytes.length,22);header.writeUInt16LE(filename.length,26);
  local.push(header,filename,compressed);
  const directory=Buffer.alloc(46);
  directory.writeUInt32LE(0x02014b50,0);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(0x800,8);directory.writeUInt16LE(8,10);directory.writeUInt16LE(0x21,14);
  directory.writeUInt32LE(crc,16);directory.writeUInt32LE(compressed.length,20);directory.writeUInt32LE(bytes.length,24);directory.writeUInt16LE(filename.length,28);directory.writeUInt32LE(offset,42);
  central.push(directory,filename);offset+=header.length+filename.length+compressed.length;
}
if(entries.length>65535||offset>0xffffffff)throw new Error('ZIP64 packages are not supported');
const centralBytes=Buffer.concat(central),end=Buffer.alloc(22);
end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(centralBytes.length,12);end.writeUInt32LE(offset,16);
const zip=Buffer.concat([...local,centralBytes,end]),name='codex-prompt-enhancer-v'+pkg.version+'.zip';
await mkdir(dirname(output),{recursive:true});await mkdir(output);
await writeFile(resolve(output,name),zip,{flag:'wx'});
await writeFile(resolve(output,'SHA256SUMS.txt'),sha256(zip)+'  '+name+'\n',{flag:'wx'});
await writeFile(resolve(output,'release-manifest.json'),JSON.stringify({version:pkg.version,archive:name,sha256:sha256(zip),bytes:zip.length,files:entries.map(({name,bytes})=>({path:name,bytes:bytes.length,sha256:sha256(bytes)}))},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({version:pkg.version,archive:name,bytes:zip.length,files:entries.length,sha256:sha256(zip)}));
