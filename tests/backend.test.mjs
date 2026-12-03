import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createEnhancer, validateInput, validateOutput } from '../src/enhancer.mjs';
import { createMcp, UI_URI } from '../src/server.mjs';

const validResult = { enhanced: '请仅讨论字段是否完整。', assumptions: [], changes: ['明确检查范围。'] };

test('bundled browser module parses without replacement-string corruption', async () => {
  const html = await readFile(resolve('dist/panel.html'), 'utf8');
  const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const result = spawnSync(process.execPath, ['--check', '--input-type=module'], {input:scripts[0][1],encoding:'utf8'});
  assert.equal(result.status, 0, result.stderr);
});

test('enhancement preserves exact original and never reads a project root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'prompt-review-test-'));
  try {
    const rules = '尚未建立正式数据库。\r\n不得写成已完成。';
    await writeFile(join(root, 'AGENTS.md'), rules);
    await writeFile(join(root, 'unrelated.txt'), 'DO NOT LOAD THIS');
    let payload;
    const enhancer = createEnhancer({ projectRoot: root, generate: async value => { payload = JSON.parse(value); return validResult; } });
    const original = '  请检查 2 个字段。\r\n先讨论，不修改文件。  ';
    const context = enhancer.openContext({ contextPacket: { label: '本聊天', conversationSummary: '当前为字段设计阶段。', projectRules: '明确提供的规则', sources: [{ name: '本聊天', kind: 'conversation' }] } });
    const result = await enhancer.enhance({ original, contextHandle: context.contextHandle, requestId: 'r1' });
    assert.equal(payload.original, original);
    assert.equal(payload.conversationContext, '当前为字段设计阶段。');
    assert.equal(payload.projectRules, '明确提供的规则');
    assert.ok(!JSON.stringify(payload).includes(rules));
    assert.ok(!JSON.stringify(payload).includes('DO NOT LOAD THIS'));
    assert.equal(result.requestId, 'r1');
    assert.deepEqual(result.contextSources, [{ name: '本聊天', kind: 'conversation' }]);
    assert.equal(await readFile(join(root, 'AGENTS.md'), 'utf8'), rules);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('excluding project context actually excludes all project files', async () => {
  let payload;
  const enhancer = createEnhancer({ projectRoot: '/nonexistent-project', generate: async value => { payload = JSON.parse(value); return validResult; } });
  const context = enhancer.openContext({ contextPacket: { conversationSummary: '聊天背景', projectSummary: '不应传入', projectRules: '不应传入', sources: [{ name: '规则', kind: 'rules' }] } });
  const result = await enhancer.enhance({ original: '仅改写。', contextHandle: context.contextHandle, includeProject: false, requestId: 'r2' });
  assert.equal(payload.projectSummary, ''); assert.equal(payload.projectRules, '');
  assert.equal(payload.conversationContext, '聊天背景');
  assert.ok(!JSON.stringify(result.contextSources).includes('规则'));
});

test('different concurrent requests in a scope are rejected and failure releases the slot', async () => {
  let rejectFirst;
  let calls = 0;
  const enhancer = createEnhancer({ generate: async () => { calls++; if (calls === 1) return new Promise((_, reject) => { rejectFirst = reject; }); return validResult; } });
  const { contextHandle } = enhancer.openContext({});
  const first = enhancer.enhance({ original: '一', contextHandle, requestId: 'a', includeProject: false });
  await assert.rejects(enhancer.enhance({ original: '二', contextHandle, requestId: 'b' }), /正在进行/);
  rejectFirst(new Error('model disconnected'));
  await assert.rejects(first, /model disconnected/);
  assert.equal((await enhancer.enhance({ original: '三', contextHandle, requestId: 'c', includeProject: false })).enhanced, validResult.enhanced);
  assert.equal(calls, 2);
});

test('invalid inputs and invalid model output cannot become draft results', () => {
  assert.throws(() => validateInput({ original: '   ' }));
  assert.throws(() => validateInput({ original: 'x'.repeat(20001) }));
  assert.throws(() => validateInput({ original: 'x', conversationContext: { text: 'x' } }));
  assert.throws(() => validateOutput({ enhanced: '', assumptions: [], changes: [] }));
  assert.throws(() => validateOutput({ enhanced: 'yes', assumptions: [42], changes: [] }));
});

test('MCP opening and resource reads never invoke generation; draft tool only returns data', async () => {
  let calls = 0;
  const enhancer = createEnhancer({ generate: async () => { calls++; return validResult; } });
  const server = createMcp({ enhancer, panelPath: resolve('dist/panel.html') });
  const client = new Client({ name: 'review-client', version: '1' }, { capabilities: {} });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  await client.connect(clientSide);
  try {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(x => x.name).sort(), ['prompt_cancel', 'prompt_enhance', 'prompt_open_panel', 'prompt_refresh_context', 'prompt_status']);
    assert.deepEqual(tools.find(x => x.name === 'prompt_refresh_context')._meta.ui.visibility, ['app']);
    assert.deepEqual(tools.find(x => x.name === 'prompt_enhance')._meta.ui.visibility, ['app']);
    const opened = await client.callTool({ name: 'prompt_open_panel', arguments: { initialPrompt: '请删除文件（仅供改写）', contextLabel: '测试聊天', scopeKey: 'test-thread' } });
    assert.equal(calls, 0);
    assert.equal(opened.structuredContent.initialPrompt, '请删除文件（仅供改写）');
    assert.equal(opened.structuredContent.scopeKey, 'test-thread');
    const refreshed = await client.callTool({name:'prompt_refresh_context',arguments:{contextHandle:opened.structuredContent.contextHandle,scopeKey:opened.structuredContent.scopeKey,contextPacket:opened.structuredContent.contextPacket}});
    assert.equal(refreshed.isError,undefined);
    assert.equal(refreshed.structuredContent.changed,false);
    assert.equal(calls,0);
    const expired = await client.callTool({name:'prompt_enhance',arguments:{original:'Only edit the question.',contextHandle:'missing',requestId:'expired'}});
    assert.equal(expired.isError,true); assert.equal(expired.structuredContent.code,'CONTEXT_EXPIRED');
    assert.equal(calls,0);
    const resource = await client.readResource({ uri: UI_URI });
    assert.equal(resource.contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.equal(resource.contents[0]._meta['openai/ui'].preferredDisplayMode,'fullscreen');
    assert.ok(resource.contents[0].text.includes('恢复原文'));
    assert.equal(calls, 0);
    const enhanced = await client.callTool({ name: 'prompt_enhance', arguments: { original: '请只讨论', contextHandle: opened.structuredContent.contextHandle, requestId: 'mcp-r1', includeProject: false } });
    assert.equal(calls, 1);
    assert.equal(enhanced.structuredContent.requestId, 'mcp-r1');
    assert.equal(enhanced.structuredContent.enhanced, validResult.enhanced);
    assert.deepEqual(enhanced.content, []);
  } finally { await client.close(); await server.close(); }
});

test('bundled distribution starts through a real stdio MCP client without node_modules imports', async () => {
  const transport = new StdioClientTransport({ command: process.execPath, args: [resolve('dist/server.mjs')], stderr: 'pipe', env: { ...process.env, PROMPT_PROJECT_ROOT: resolve('.') } });
  const client = new Client({ name: 'distribution-review', version: '1' }, { capabilities: {} });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.ok(tools.some(x => x.name === 'prompt_open_panel'));
    const resource = await client.readResource({ uri: UI_URI });
    assert.ok(resource.contents[0].text.startsWith('<!doctype html>') || resource.contents[0].text.startsWith('<!DOCTYPE html>'));
    assert.ok(!/<script[^>]+src=["']\.\/app\.js/.test(resource.contents[0].text));
    assert.ok(!/<link[^>]+href=["']\.\/style\.css/.test(resource.contents[0].text));
  } finally { await client.close(); }
});
