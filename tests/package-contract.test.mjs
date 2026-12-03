import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,sep} from 'node:path';
import {containedPath,inventory,verifyInventory} from '../scripts/package-files.mjs';
test('release paths reject traversal, Windows drives, alternate data streams and ambiguous separators',()=>{
  const root=resolve('plugin');
  for(const path of ['../secret','a/../../secret','/etc/passwd','C:/outside','C:relative','folder/C:/x','file:stream','a\\..\\b','a//b','./file','a/./b',''])assert.throws(()=>containedPath(root,path),path);
  assert.equal(containedPath(root,'dist/server.mjs'),join(root,'dist','server.mjs'));
});
test('package inventory detects modified, extra and missing files without trusting supplied hashes',async()=>{
  const base=resolve(tmpdir()),directory=await mkdtemp(join(base,'codex-prompt-package-test-'));
  try {
    await mkdir(join(directory,'dist'));await writeFile(join(directory,'dist','server.mjs'),'export const demo = true;\n');
    const manifest={files:await inventory(directory)};await writeFile(join(directory,'PACKAGE_MANIFEST.json'),JSON.stringify(manifest));
    assert.equal((await verifyInventory(directory,manifest)).length,1);
    await writeFile(join(directory,'dist','server.mjs'),'changed');await assert.rejects(verifyInventory(directory,manifest),/do not match/);
    await writeFile(join(directory,'dist','server.mjs'),'export const demo = true;\n');
    await writeFile(join(directory,'unexpected.txt'),'extra');await assert.rejects(verifyInventory(directory,manifest),/do not match/);
    await rm(join(directory,'unexpected.txt'));await rm(join(directory,'dist','server.mjs'));
    await assert.rejects(verifyInventory(directory,manifest),/do not match/);
  } finally {
    const target=resolve(directory);assert.ok(target.startsWith(base+sep)&&target.slice(base.length+1).startsWith('codex-prompt-package-test-'));
    await rm(target,{recursive:true,force:true});
  }
});
