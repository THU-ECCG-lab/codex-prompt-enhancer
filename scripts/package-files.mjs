import {readdir,readFile,lstat} from 'node:fs/promises';
import {resolve,relative,sep,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';

export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
export function containedPath(root,name) {
  if(typeof name!=='string'||!name||name.includes('\\')||name.includes(':')||name.startsWith('/')||name.split('/').some(part=>!part||part==='.'||part==='..'))throw new Error('Unsafe package path: '+name);
  const target=resolve(root,...name.split('/')),relation=relative(resolve(root),target);
  if(!relation||isAbsolute(relation)||relation==='..'||relation.startsWith('..'+sep)||relation.startsWith(sep))throw new Error('Package path escapes its root');
  return target;
}
export async function listFiles(root,prefix='') {
  const base=resolve(root);
  if((await lstat(base)).isSymbolicLink())throw new Error('Package root must not be a symbolic link');
  const result=[];
  for(const item of await readdir(base,{withFileTypes:true})) {
    const name=prefix?prefix+'/'+item.name:item.name;
    if(item.isSymbolicLink())throw new Error('Symbolic links are not allowed: '+name);
    if(item.isDirectory())result.push(...await listFiles(resolve(base,item.name),name));
    else if(item.isFile())result.push(name);else throw new Error('Unsupported file type: '+name);
  }
  return result.sort();
}
export async function inventory(root,{exclude=[]}={}) {
  const ignored=new Set(exclude),result=[];
  for(const path of await listFiles(root)) {
    if(ignored.has(path))continue;
    const bytes=await readFile(containedPath(root,path));
    if(!bytes.length)throw new Error('Empty package file: '+path);
    result.push({path,bytes:bytes.length,sha256:sha256(bytes)});
  }
  return result;
}
export async function verifyInventory(root,manifest) {
  if(!Array.isArray(manifest?.files))throw new Error('Missing package inventory');
  const names=new Set();
  for(const item of manifest.files) {
    containedPath(root,item.path);
    if(names.has(item.path))throw new Error('Duplicate package path');
    names.add(item.path);
  }
  const actual=await inventory(root,{exclude:['PACKAGE_MANIFEST.json']});
  if(JSON.stringify(actual)!==JSON.stringify(manifest.files))throw new Error('Package files, sizes or SHA-256 do not match PACKAGE_MANIFEST.json');
  return actual;
}
