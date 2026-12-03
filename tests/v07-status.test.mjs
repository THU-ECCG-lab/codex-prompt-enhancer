import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {createMcp} from '../src/server.mjs';
test('v07 status preserves reload-required cleanup failure across the MCP boundary',async()=>{
  const enhancer={status:async()=>{throw Object.assign(new Error('保存草稿后重新加载插件。'),{code:'PROCESS_EXIT_UNCONFIRMED'});}};
  const server=createMcp({enhancer});
  const client=new Client({name:'status-error-test',version:'1'},{capabilities:{}});
  const [left,right]=InMemoryTransport.createLinkedPair();
  await server.connect(right);await client.connect(left);
  try{const result=await client.callTool({name:'prompt_status',arguments:{}});assert.equal(result.isError,true);assert.equal(result.structuredContent.code,'PROCESS_EXIT_UNCONFIRMED');assert.match(result.content[0].text,/重新加载/);}
  finally{await client.close();await server.close();}
});
