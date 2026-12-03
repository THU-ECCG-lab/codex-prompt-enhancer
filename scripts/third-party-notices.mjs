import {readFile,writeFile,mkdir,readdir,realpath} from 'node:fs/promises';
import {dirname,resolve,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const output=join(root,'third-party-licenses');
const reportPath=join(root,'THIRD_PARTY_NOTICES.md');
const check=process.argv.includes('--check');
if(process.argv.slice(2).some(arg=>arg!=='--check'))throw new Error('Usage: node scripts/third-party-notices.mjs [--check]');
const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
if(lock.lockfileVersion!==3 || !lock.packages)throw new Error('A lockfile v3 with installed dependencies is required. Run npm ci first.');
const modules=await realpath(join(root,'node_modules'));
const within=(parent,path)=>{const rel=relative(parent,path);return rel==='' || rel!=='..' && !rel.startsWith('..'+sep) && !resolve(path).startsWith('\\\\') && !/^[A-Za-z]:/.test(rel);};
const slash=value=>value.split(sep).join('/');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const legalName=/^(?:licen[sc]e|copying|notice|copyright|authors)(?:$|[._-])/i;
const legalDirectory=/^(?:licen[sc]es?|legal|notices?)$/i;
const files=new Map(),packages=[],skippedOptional=[];
const add=(path,bytes)=>{
  const prior=files.get(path);
  if(prior && !prior.equals(bytes))throw new Error('Conflicting legal files for the same package version: '+path);
  files.set(path,bytes);
};
async function collect(directory,prefix='',depth=0){
  const selected=[];
  for(const entry of (await readdir(directory,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
    if(entry.isSymbolicLink())throw new Error('Refusing a linked license entry: '+slash(join(prefix,entry.name)));
    const source=join(directory,entry.name),path=slash(join(prefix,entry.name));
    if(entry.isFile() && (depth>0 || legalName.test(entry.name)))selected.push({source,path});
    else if(entry.isDirectory() && depth<4 && (depth>0 || legalDirectory.test(entry.name)))selected.push(...await collect(source,path,depth+1));
  }
  return selected;
}
for(const [lockPath,entry] of Object.entries(lock.packages).sort(([a],[b])=>a.localeCompare(b,'en'))){
  if(!lockPath || entry.dev===true)continue;
  if(!lockPath.startsWith('node_modules/') || entry.link)throw new Error('Unsupported production package entry: '+lockPath);
  const packagePath=resolve(root,lockPath);
  if(!within(modules,packagePath))throw new Error('Dependency path leaves node_modules: '+lockPath);
  let actual;
  try{actual=await realpath(packagePath);}catch(error){if(error.code==='ENOENT' && entry.optional){skippedOptional.push(lockPath);continue;}throw error;}
  if(!within(modules,actual))throw new Error('Dependency resolves outside node_modules: '+lockPath);
  const pkg=JSON.parse(await readFile(join(actual,'package.json'),'utf8'));
  if(typeof pkg.name!=='string' || !/^(?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9._-]+$/.test(pkg.name) ||
    typeof pkg.version!=='string' || !/^[A-Za-z0-9.+_-]+$/.test(pkg.version))throw new Error('Invalid package identity: '+lockPath);
  if(pkg.version!==entry.version)throw new Error('Installed version differs from package-lock.json: '+lockPath);
  const collected=await collect(actual);
  if(!collected.length)throw new Error('No original LICENSE, COPYING or NOTICE material found for '+pkg.name+'. Review this dependency before distributing.');
  const folder=pkg.name+'@'+pkg.version;
  const legal=[];
  for(const item of collected){
    const bytes=await readFile(item.source);
    if(!bytes.length)throw new Error('Empty license file: '+pkg.name+'/'+item.path);
    const target=folder+'/'+item.path;
    add(target,bytes);
    legal.push({path:target,source:item.path,bytes:bytes.length,sha256:hash(bytes)});
  }
  packages.push({name:pkg.name,version:pkg.version,lockPath,declaredLicense:typeof pkg.license==='string'?pkg.license:null,files:legal});
}
const manifest={schemaVersion:1,scope:'All installed production dependencies, including a conservative superset of bundled modules.',packages,skippedOptional};
add('manifest.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
const md=value=>String(value).replaceAll('|','\\|').replace(/[\r\n]/g,' ');
const link=path=>'./third-party-licenses/'+path.split('/').map(encodeURIComponent).join('/');
const rows=packages.map(pkg=>'| '+md(pkg.name)+' | '+md(pkg.version)+' | '+md(pkg.declaredLicense||'Not declared')+' | '+pkg.files.map(file=>'['+md(file.source)+']('+link(file.path)+')').join('<br>')+' |');
const report=Buffer.from([
'# Third-party notices','',
'This distribution includes third-party software. The files linked below are copied byte-for-byte from the installed production dependencies recorded in package-lock.json. This inventory deliberately includes all installed production dependencies, a conservative superset of modules included in the bundles. No development dependency or operating-system component is redistributed by this inventory.','',
'The declared license column is package metadata for navigation only; it does not replace or reinterpret the original license, copyright, NOTICE, or transition text. In particular, @modelcontextprotocol/ext-apps includes upstream relicensing and legacy-contribution terms in its LICENSE file. Preserve that file in full. The project license does not relicense third-party code.','',
'This report is generated locally without network access by node scripts/third-party-notices.mjs. Run the same command with --check to verify it. The JSON manifest contains original-file SHA-256 checksums and package-relative provenance; it contains no machine-specific absolute paths.','',
'| Package | Installed version | Declared metadata (not authoritative) | Original legal files |',
'| --- | --- | --- | --- |',...rows,'',
'Inventory: '+packages.length+' installed production package entries; '+(files.size-1)+' unique legal files.','',
...(skippedOptional.length?['Optional packages not installed on this platform: '+skippedOptional.map(md).join(', ')+'.','']:[]),
'See [the machine-readable manifest](./third-party-licenses/manifest.json) for checksums and source filenames.',''
].join('\n'));

async function existingFiles(directory,prefix=''){
  let entries;try{entries=await readdir(directory,{withFileTypes:true});}catch(error){if(error.code==='ENOENT')return [];throw error;}
  const found=[];
  for(const entry of entries){
    if(entry.isSymbolicLink())throw new Error('Refusing a linked generated legal entry: '+entry.name);
    const path=slash(join(prefix,entry.name));
    if(entry.isDirectory())found.push(...await existingFiles(join(directory,entry.name),path));
    else if(entry.isFile())found.push(path);
  }
  return found;
}
for(const path of await existingFiles(output))if(!files.has(path))throw new Error('Unexpected or stale generated file; review before removing: third-party-licenses/'+path);
async function emit(path,bytes){
  let old;try{old=await readFile(path);}catch(error){if(error.code!=='ENOENT')throw error;}
  if(old?.equals(bytes))return;
  if(check)throw new Error('Third-party legal material is missing or out of date: '+slash(relative(root,path)));
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,bytes);
}
for(const [path,bytes] of files)await emit(join(output,path),bytes);
await emit(reportPath,report);
console.log(JSON.stringify({verified:true,mode:check?'check':'generate',packages:packages.length,legalFiles:files.size-1,bytes:[...files.values()].reduce((sum,bytes)=>sum+bytes.length,0)+report.length,skippedOptional:skippedOptional.length}));
