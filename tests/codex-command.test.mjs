import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm, chmod, symlink } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { resolveCodexCommand } from '../src/codex-command.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'codex-command-test-'));
  t.after(async () => { await rm(root, { recursive: true, force: true }); });
  const prefix = join(root, 'Global Tools 中文 & space'), cwd = join(root, 'workspace');
  await Promise.all([mkdir(prefix), mkdir(cwd)]);
  return { root, prefix, cwd };
}
async function officialPackage(prefix, manifest = { name: '@openai/codex', version: '0.0.0-test', type: 'module', bin: { codex: 'bin/codex.js' } }) {
  const root = join(prefix, 'node_modules', '@openai', 'codex'), entry = join(root, 'bin', 'codex.js');
  await mkdir(dirname(entry), { recursive: true });
  await writeFile(join(root, 'package.json'), JSON.stringify(manifest));
  await writeFile(entry, 'console.log(JSON.stringify({argv:process.argv.slice(2),testOnly:true}));\n');
  return entry;
}
async function file(path) { await writeFile(path, 'synthetic file; never launched\n'); await chmod(path, 0o755); }

test('Windows native executable is an absolute launch and wins over a same-directory shim', async t => {
  const f = await fixture(t);
  await file(join(f.prefix, 'codex.exe')); await file(join(f.prefix, 'codex.cmd'));
  const found = resolveCodexCommand({ env: { Path: f.prefix }, platform: 'win32', cwd: f.cwd });
  assert.deepEqual(found, { command: realpathSync(join(f.prefix, 'codex.exe')), argsPrefix: [], kind: 'native' });
});

test('Windows npm-only PATH launches the verified JS with Node; Unicode and shell characters remain argv data', async t => {
  const f = await fixture(t), entry = await officialPackage(f.prefix);
  await file(join(f.prefix, 'codex.cmd'));
  const found = resolveCodexCommand({ env: { Path: f.prefix }, platform: 'win32', cwd: f.cwd });
  assert.deepEqual(found, { command: realpathSync(process.execPath), argsPrefix: [realpathSync(entry)], kind: 'npm' });
  const literal = '原文 & echo never | $(no) %SECRET% "quoted" ' + String.fromCharCode(96) + 'never';
  const result = spawnSync(found.command, [...found.argsPrefix, '--version', literal], { shell: false, encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { argv: ['--version', literal], testOnly: true });
});

test('explicit official npm JS and PowerShell shim resolve without invoking a shell', async t => {
  const f = await fixture(t), entry = await officialPackage(f.prefix), shim = join(f.prefix, 'codex.ps1');
  await file(shim);
  for (const binary of [entry, shim]) {
    const found = resolveCodexCommand({ binary, env: {}, platform: 'win32', cwd: f.cwd });
    assert.equal(found.kind, 'npm'); assert.deepEqual(found.argsPrefix, [realpathSync(entry)]);
  }
});

test('Windows duplicate PATH keys follow Node lexical precedence rather than object insertion order', async t => {
  const f = await fixture(t), other = join(f.root, 'other');
  await mkdir(other); await file(join(f.prefix, 'codex.exe')); await file(join(other, 'codex.exe'));
  const found = resolveCodexCommand({ env: { Path: other, PATH: f.prefix, path: other }, platform: 'win32', cwd: f.cwd });
  assert.equal(found.command, realpathSync(join(f.prefix, 'codex.exe')));
});

test('empty, relative and cwd PATH entries cannot select an executable or package from the checkout', async t => {
  const f = await fixture(t);
  await file(join(f.cwd, 'codex.exe')); await file(join(f.cwd, 'codex.cmd')); await officialPackage(f.cwd);
  const localBin = join(f.cwd, 'node_modules', '.bin'); await mkdir(localBin);
  await file(join(localBin, 'codex.exe'));
  for (const value of ['', '.', 'relative', f.cwd, localBin, ';.;' + f.cwd + ';' + localBin]) {
    assert.throws(() => resolveCodexCommand({ env: { Path: value }, platform: 'win32', cwd: f.cwd }), { code: 'CODEX_NOT_FOUND' });
  }
});

test('an explicit absolute package is allowed while a cwd package is not automatically discovered', async t => {
  const f = await fixture(t), entry = await officialPackage(f.cwd);
  assert.equal(resolveCodexCommand({ binary: entry, env: {}, cwd: f.cwd }).kind, 'npm');
});

test('invalid explicit overrides fail closed even when another CLI exists on PATH', async t => {
  const f = await fixture(t); await file(join(f.prefix, 'codex.exe'));
  for (const binary of ['', 'missing-codex', join(f.root, 'missing.exe'), './codex.exe', 'C:codex.exe', 'codex --dangerous']) {
    assert.throws(() => resolveCodexCommand({ binary, env: { Path: f.prefix }, platform: 'win32', cwd: f.cwd }), { code: 'CODEX_INVALID_OVERRIDE' });
  }
  for (const value of ['', 'missing-codex']) {
    assert.throws(() => resolveCodexCommand({ env: { PROMPT_CODEX_BIN: value, Path: f.prefix }, platform: 'win32', cwd: f.cwd }), { code: 'CODEX_INVALID_OVERRIDE' });
  }
});

test('explicit binary wins over the environment and supports native executable names on PATH', async t => {
  const f = await fixture(t); await file(join(f.prefix, 'custom.exe'));
  const found = resolveCodexCommand({ binary: 'custom', env: { Path: f.prefix, PROMPT_CODEX_BIN: 'missing' }, platform: 'win32', cwd: f.cwd });
  assert.equal(found.command, realpathSync(join(f.prefix, 'custom.exe')));
});

test('a broken first PATH launcher cannot silently select a later CLI', async t => {
  const f = await fixture(t), later = join(f.root, 'later'); await mkdir(later);
  await file(join(f.prefix, 'codex.cmd')); await file(join(later, 'codex.exe'));
  assert.throws(() => resolveCodexCommand({ env: { Path: f.prefix + ';' + later }, platform: 'win32', cwd: f.cwd }), { code: 'CODEX_UNSUPPORTED_LAUNCHER' });
});

test('npm entry must have the exact official name and declared bin; arbitrary JS never runs', async t => {
  const f = await fixture(t), manifest = join(f.prefix, 'node_modules', '@openai', 'codex', 'package.json');
  await officialPackage(f.prefix); await file(join(f.prefix, 'codex.cmd'));
  for (const value of [null, {}, { name: 'lookalike', bin: { codex: 'bin/codex.js' } },
    { name: '@openai/codex', bin: { codex: '../other.js' } }, { name: '@openai/codex', bin: 'bin/codex.js' }]) {
    await writeFile(manifest, JSON.stringify(value));
    assert.throws(() => resolveCodexCommand({ env: { Path: f.prefix }, platform: 'win32', cwd: f.cwd }), { code: 'CODEX_UNSUPPORTED_LAUNCHER' });
  }
  const arbitrary = join(f.root, 'codex.js'); await file(arbitrary);
  assert.throws(() => resolveCodexCommand({ binary: arbitrary, cwd: f.cwd }), { code: 'CODEX_INVALID_OVERRIDE' });
});

test('oversized npm metadata is rejected before parsing', async t => {
  const f = await fixture(t), entry = await officialPackage(f.prefix);
  await writeFile(join(dirname(dirname(entry)), 'package.json'), ' '.repeat(128 * 1024 + 1));
  assert.throws(() => resolveCodexCommand({ binary: entry, cwd: f.cwd }), { code: 'CODEX_INVALID_OVERRIDE' });
});

test('POSIX native executable and npm symlink preserve the same safe invocation contract', { skip: process.platform === 'win32' }, async t => {
  const f = await fixture(t), native = join(f.prefix, 'codex'); await file(native);
  assert.equal(resolveCodexCommand({ env: { PATH: f.prefix }, cwd: f.cwd }).kind, 'native');
  await rm(native); const entry = await officialPackage(f.prefix); await symlink(entry, native);
  const found = resolveCodexCommand({ env: { PATH: f.prefix }, cwd: f.cwd });
  assert.equal(found.kind, 'npm'); assert.deepEqual(found.argsPrefix, [realpathSync(entry)]);
});

test('npm entry symlinks cannot escape the verified package', { skip: process.platform === 'win32' }, async t => {
  const f = await fixture(t), entry = await officialPackage(f.prefix), outside = join(f.root, 'outside.js');
  await file(outside); await rm(entry); await symlink(outside, entry);
  assert.throws(() => resolveCodexCommand({ binary: entry, cwd: f.cwd }), { code: 'CODEX_INVALID_OVERRIDE' });
});

test('an absolute external npm node_modules/.bin PATH works without searching the current project', async t => {
  const f = await fixture(t), entry = await officialPackage(f.prefix), bin = join(f.prefix, 'node_modules', '.bin');
  await mkdir(bin); await file(join(bin, 'codex.cmd'));
  const found = resolveCodexCommand({ env: { Path: bin }, platform: 'win32', cwd: f.cwd });
  assert.equal(found.kind, 'npm'); assert.deepEqual(found.argsPrefix, [realpathSync(entry)]);
});
