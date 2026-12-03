import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join,resolve,sep} from 'node:path';
import {createPreviewServer} from '../src/server.mjs';

test('preview rejects invalid URLs and unauthorized callers without crashing or invoking generation',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'prompt-preview-security-'));
  const panelPath=join(directory,'panel.html');
  await writeFile(panelPath,'<!doctype html><html><head></head><body>synthetic panel</body></html>');
  let statuses=0,generations=0;
  const server=createPreviewServer({panelPath,enhancer:{
    status:()=>{statuses++;return {ready:true};},
    enhance:()=>{generations++;throw new Error('Generation is forbidden in this test');}
  }});
  try{
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const port=server.address().port;
    const request=(path,{headers={},method='GET',body}={})=>new Promise((resolve,reject)=>{
      const req=http.request({hostname:'127.0.0.1',port,path,method,headers,agent:false},res=>{
        let text='';res.setEncoding('utf8');res.on('data',chunk=>{text+=chunk;});
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,text}));
      });
      req.on('error',reject);req.end(body);
    });
    assert.equal((await request('http://[')).status,400);
    assert.equal((await request('/',{headers:{Host:'not-local.invalid'}})).status,403);
    assert.equal((await request('/',{headers:{Origin:'https://not-local.invalid'}})).status,403);
    assert.equal((await request('/api/status')).status,403);
    assert.equal((await request('/api/status',{headers:{'X-Preview-Token':'x'.repeat(64)}})).status,403);
    assert.equal((await request('/api/status',{headers:{'X-Preview-Token':'0'.repeat(64)}})).status,403);
    const page=await request('/');
    assert.equal(page.status,200);
    assert.match(page.headers['content-security-policy'],/frame-ancestors 'none'/);
    assert.equal(page.headers['cache-control'],'no-store');
    const token=page.text.match(/name="preview-token" content="([a-f0-9]{64})"/)?.[1];
    assert.ok(token);
    assert.equal((await request('/api/status',{headers:{'X-Preview-Token':token,Origin:'null'}})).status,403);
    const allowed=await request('/api/status',{headers:{'X-Preview-Token':token,Origin:'http://127.0.0.1:'+port}});
    assert.equal(allowed.status,200);
    assert.deepEqual(JSON.parse(allowed.text),{ready:true});
    assert.equal(statuses,1);
    assert.equal(generations,0);
  }finally{
    await new Promise(resolve=>server.close(resolve));
    const cleanupPath=resolve(directory),tempRoot=resolve(tmpdir())+sep;
    assert.ok(cleanupPath.startsWith(tempRoot) && basename(cleanupPath).startsWith('prompt-preview-security-'));
    await rm(cleanupPath,{recursive:true,force:true});
  }
});
