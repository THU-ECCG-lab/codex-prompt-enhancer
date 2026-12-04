import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {writeFile,access} from 'node:fs/promises';
import {codexGenerate,classifyCodexFailure,codexArgs,proxyEnvironmentPresence} from '../src/enhancer.mjs';

const draft={enhanced:'Only clarify this synthetic question.',assumptions:[],changes:[]};
function fixture({events=[],stderr='',stderrAfterEvents='',exitCode,output}={}){
  const state={calls:0,kills:0,directory:null,args:null,env:null,stdin:''};
  state.spawnProcess=(_binary,args,options)=>{
    state.calls++;state.directory=options.cwd;state.args=args;state.env=options.env;
    assert.equal(options.shell,false);
    const child=new EventEmitter();child.stdin=new PassThrough();child.stdout=new PassThrough();child.stderr=new PassThrough();
    child.kill=()=>{state.kills++;queueMicrotask(()=>child.emit('close',null,'SIGTERM'));return true;};
    child.stdin.on('data',chunk=>{state.stdin+=chunk;});
    child.stdin.on('finish',()=>{setImmediate(async()=>{
      for(const chunk of Array.isArray(stderr)?stderr:[stderr])if(chunk)child.stderr.write(chunk);
      for(const event of events)child.stdout.write(JSON.stringify(event)+'\n');
      if(stderrAfterEvents)child.stderr.write(stderrAfterEvents);
      if(output!==undefined)await writeFile(args[args.indexOf('--output-last-message')+1],output);
      if(exitCode!==undefined)child.emit('close',exitCode);
    });});
    return child;
  };
  return state;
}

test('failure classification distinguishes evidence from an unexplained timeout',()=>{
  for(const [text,expected] of [
    ["error: unexpected argument '--ignore-user-config'",'cli-incompatible'],
    ['407 Proxy authentication required','proxy'],
    ['certificate verify failed: unknown issuer','tls'],
    ['HTTP 429 too many requests','rate-limit'],
    ["Model example does not exist or you do not have access to it",'model-unavailable'],
    ["Unsupported value: reasoning effort none is not supported with example",'model-config'],
    ['401 authentication failed','authentication'],
    ['Reconnecting... 1/5 stream disconnected before completion','network'],
    ['Connection reset by peer','network'],
    ['waiting without any diagnostic','unknown']
  ])assert.equal(classifyCodexFailure(text),expected,text);
});

test('timeout retains observed reconnect and phase without exporting raw text or credentials',async()=>{
  const secret='private prompt Bearer TOPSECRET https://private.invalid C:\\private\\auth.json';
  const f=fixture({events:[{type:'thread.started',thread_id:'private-thread'},{type:'turn.started'},{type:'error',message:'Reconnecting... 1/5 '+secret}],stderr:secret});
  const diagnostics=[];
  await assert.rejects(codexGenerate(secret,{spawnProcess:f.spawnProcess,timeoutMs:30,onDiagnostic:d=>diagnostics.push(d)}),error=>{
    assert.equal(error.code,'CODEX_TIMEOUT');assert.match(error.message,/网络|重连/);
    const d=error.inference.diagnostic;
    assert.equal(d.phase,'turn-started');assert.equal(d.retryObserved,true);assert.equal(d.classification,'network');
    assert.equal(d.eventCount,3);assert.equal(d.code,'CODEX_TIMEOUT');assert.equal(d.timeoutMs,30);
    assert.equal(d.authSource,'inherited-codex-home');assert.equal(d.configMode,'isolated-user-config');
    assert.equal(d.inputBytes,Buffer.byteLength(secret));
    for(const word of ['TOPSECRET','private.invalid','private-thread','auth.json'])assert.ok(!JSON.stringify({message:error.message,diagnostic:d}).includes(word));
    return true;
  });
  assert.equal(f.kills,1);assert.equal(diagnostics.length,1);assert.equal(diagnostics[0].classification,'network');
  assert.ok(!JSON.stringify(diagnostics).includes('TOPSECRET'));assert.ok(!('stderr' in diagnostics[0]));
  await assert.rejects(access(f.directory));
});

test('silent timeout remains an unknown cause and reports no events',async()=>{
  const f=fixture();await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess,timeoutMs:20}),error=>{
    assert.equal(error.code,'CODEX_TIMEOUT');assert.equal(error.inference.diagnostic.phase,'starting-cli');
    assert.equal(error.inference.diagnostic.classification,'unknown');assert.equal(error.inference.diagnostic.eventCount,0);
    assert.match(error.message,/无法仅凭超时确定/);return true;
  });assert.equal(f.kills,1);
});

test('terminal turn.failed stops immediately instead of being masked by the timeout',async()=>{
  const f=fixture({events:[{type:'turn.started'},{type:'turn.failed',error:{message:'401 authentication failed private-account'}}]});
  await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess,timeoutMs:1000}),error=>{
    assert.equal(error.code,'CODEX_AUTHENTICATION');assert.match(error.message,/登录/);
    assert.equal(error.inference.diagnostic.classification,'authentication');assert.ok(!error.message.includes('private-account'));return true;
  });assert.equal(f.kills,1);
});

test('recoverable error events can still finish successfully and are not retried by the plugin',async()=>{
  const f=fixture({events:[{type:'thread.started'},{type:'error',message:'Reconnecting... 1/5'},{type:'turn.completed',usage:{input_tokens:10,output_tokens:5}}],exitCode:0,output:JSON.stringify(draft)});
  const result=await codexGenerate('synthetic',{spawnProcess:f.spawnProcess,timeoutMs:1000});
  assert.equal(result.draft.enhanced,draft.enhanced);assert.equal(result.inference.usage.totalTokens,15);
  assert.equal(result.inference.diagnostic.retryObserved,true);assert.equal(result.inference.diagnostic.exitCode,0);
  assert.equal(f.kills,0);assert.equal(f.calls,1);
});

test('nonzero exits and callbacks contain a bounded classification, not raw provider details',async()=>{
  const f=fixture({stderr:'HTTP 407 proxy authentication required Bearer TOPSECRET',exitCode:1});let diagnostic;
  await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess,onDiagnostic:d=>{diagnostic=d;}}),error=>error.code==='CODEX_PROXY');
  assert.equal(diagnostic.exitCode,1);assert.equal(diagnostic.classification,'proxy');assert.equal(diagnostic.code,'CODEX_PROXY');
  assert.ok(!JSON.stringify(diagnostic).includes('TOPSECRET'));
});

test('missing and malformed output do not disclose the temporary path or returned model text',async()=>{
  for(const [output,code] of [[undefined,'CODEX_OUTPUT_MISSING'],['SECRET_NON_JSON_OUTPUT','CODEX_OUTPUT_INVALID']]){
    const f=fixture({exitCode:0,output});
    await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess}),error=>{
      assert.equal(error.code,code);assert.ok(!error.message.includes(f.directory));assert.ok(!error.message.includes('SECRET_NON_JSON_OUTPUT'));return true;
    });await assert.rejects(access(f.directory));
  }
});

test('generation remains shell-free, isolated and uses the local process environment without sending a command',async()=>{
  const f=fixture({exitCode:0,output:JSON.stringify(draft)});const question='Do not execute & delete anything';
  await codexGenerate(question,{spawnProcess:f.spawnProcess,model:'synthetic-model',effort:'low'});
  assert.equal(f.env,process.env);assert.ok(!f.args.includes(question));assert.ok(f.stdin.endsWith(question));
  const args=codexArgs({model:'synthetic-model',effort:'low',schemaFile:'s',outputFile:'o',instructionsFile:'i'});
  for(const required of ['--ignore-user-config','--ephemeral','read-only','features.shell_tool=false','features.apps=false','agents.enabled=false','features.hooks=false','web_search="disabled"'])assert.ok(args.includes(required),required);
});

test('runtime proxy diagnostics only reveal case-insensitive presence',()=>{
  const result=proxyEnvironmentPresence({Https_Proxy:'http://USER:SECRET@private:1234',HTTP_PROXY:'  ',all_proxy:'socks5://hidden',No_Proxy:'private.example'});
  assert.deepEqual(result,{httpsProxyPresent:true,httpProxyPresent:false,allProxyPresent:true,noProxyPresent:true});
  assert.ok(!JSON.stringify(result).includes('SECRET'));
});

test('terminal failure lets an already exiting CLI close without a taskkill race',async()=>{
  const f=fixture({events:[{type:'turn.failed',error:{message:'401 authentication failed'}}],exitCode:1});
  await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess,timeoutMs:1000}),error=>error.code==='CODEX_AUTHENTICATION');
  assert.equal(f.kills,0);
});

test('terminal authentication failure overrides old TLS retry and cannot be replaced by later proxy noise',async()=>{
  const f=fixture({events:[
    {type:'error',message:'Reconnecting... 1/5 TLS handshake certificate verify failed'},
    {type:'turn.failed',error:{message:'401 authentication failed'}},
    {type:'error',message:'407 proxy authentication required during cleanup'}
  ],stderrAfterEvents:'TLS handshake failed then HTTP 407 proxy authentication required',exitCode:1});
  await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess,timeoutMs:1000}),error=>{
    assert.equal(error.code,'CODEX_AUTHENTICATION');assert.equal(error.inference.diagnostic.classification,'authentication');
    assert.equal(error.inference.diagnostic.retryObserved,true);assert.match(error.message,/登录/);return true;
  });assert.equal(f.kills,0);
});

test('latest explicit stderr classification wins over historical TLS when no terminal event arrives',async()=>{
  const f=fixture({stderr:['TLS handshake certificate verify failed\n','401 authentication failed\n','cleanup complete\n'],exitCode:1});
  await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess}),error=>{
    assert.equal(error.code,'CODEX_AUTHENTICATION');assert.equal(error.inference.diagnostic.classification,'authentication');return true;
  });
});

test('unclassified terminal failure falls back to the last explicit observation',async()=>{
  const f=fixture({events:[{type:'error',message:'TLS handshake failed, retrying'},
    {type:'error',message:'401 authentication failed'},
    {type:'turn.failed',error:{message:'request ended'}}],exitCode:1});
  await assert.rejects(codexGenerate('synthetic',{spawnProcess:f.spawnProcess}),error=>{
    assert.equal(error.code,'CODEX_AUTHENTICATION');assert.equal(error.inference.diagnostic.classification,'authentication');
    assert.equal(error.inference.diagnostic.retryObserved,true);return true;
  });
});
