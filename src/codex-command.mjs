import { spawn } from 'node:child_process';
import { accessSync, constants, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path';

const MAX_PACKAGE_BYTES = 128 * 1024;
const fail = (code, message) => Object.assign(new Error(message), { code });
const unsupported = () => fail('CODEX_UNSUPPORTED_LAUNCHER',
  'Codex launcher is not a native executable or a verified @openai/codex npm entry. Set PROMPT_CODEX_BIN to an absolute native executable or the official bin/codex.js.');
const isWithin = (root, file) => {
  const part = relative(root, file);
  return part === '' || (!isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep));
};
function regularFile(file) {
  try { return statSync(file).isFile(); } catch { return false; }
}
function envValue(env, name, platform) {
  // Match Node's Windows rule when both PATH and Path were supplied.
  const key = platform === 'win32' ? Object.keys(env).sort().find(key => key.toLowerCase() === name.toLowerCase()) : name;
  return key === undefined ? undefined : env[key];
}
function npmCommand(entry, nodePath) {
  const realEntry = realpathSync(entry);
  const root = dirname(dirname(realEntry));
  // Only the declared official entry is accepted, never an arbitrary .js file
  // or a package resolved relative to the caller's working directory.
  if (basename(realEntry) !== 'codex.js' || basename(dirname(realEntry)) !== 'bin' ||
      basename(root) !== 'codex' || basename(dirname(root)) !== '@openai' ||
      basename(dirname(dirname(root))) !== 'node_modules') throw unsupported();
  const manifestPath = join(root, 'package.json');
  if (!regularFile(manifestPath) || statSync(manifestPath).size > MAX_PACKAGE_BYTES ||
      !isWithin(root, realpathSync(manifestPath))) throw unsupported();
  let manifest;
  try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { throw unsupported(); }
  if (!manifest || manifest.name !== '@openai/codex' ||
      !['bin/codex.js', './bin/codex.js'].includes(manifest.bin?.codex) ||
      !regularFile(realEntry) || !isWithin(root, realEntry)) throw unsupported();
  if (typeof nodePath !== 'string' || !isAbsolute(nodePath) || !regularFile(nodePath)) {
    throw fail('CODEX_NOT_FOUND', 'The current Node.js executable is unavailable.');
  }
  return { command: realpathSync(nodePath), argsPrefix: [realEntry], kind: 'npm' };
}
function inspectCandidate(candidate, { platform, nodePath, automatic, cwd }) {
  if (!regularFile(candidate)) return null;
  const real = realpathSync(candidate);
  // Automatic lookup must not turn a package in the current checkout into an
  // executable. An explicit absolute override can intentionally select one.
  if (automatic && isWithin(cwd, real)) return null;
  const extension = extname(real).toLowerCase();
  if (extension === '.js' || extension === '.mjs') return npmCommand(real, nodePath);
  const launcherExtension = extname(candidate).toLowerCase();
  if (['.cmd', '.ps1', '.bat'].includes(launcherExtension) || ['.cmd', '.ps1', '.bat'].includes(extension)) {
    // Accept npm's global prefix and a literal node_modules/.bin directory.
    // Do not execute shim contents or walk arbitrary parent directories.
    const directory = dirname(real);
    const modules = basename(directory) === '.bin' && basename(dirname(directory)) === 'node_modules'
      ? dirname(directory) : join(directory, 'node_modules');
    const entry = join(modules, '@openai', 'codex', 'bin', 'codex.js');
    if (!regularFile(entry)) throw unsupported();
    if (automatic && isWithin(cwd, realpathSync(entry))) return null;
    return npmCommand(entry, nodePath);
  }
  if (platform === 'win32' && !['.exe', '.com'].includes(extension)) throw unsupported();
  if (platform !== 'win32') {
    try { accessSync(real, constants.X_OK); } catch { return null; }
  }
  return { command: real, argsPrefix: [], kind: 'native' };
}
function searchPath(name, options) {
  const value = envValue(options.env, 'PATH', options.platform);
  // Bounded, synchronous metadata reads only; no subprocess, cache or watcher.
  const entries = typeof value === 'string' && value.length <= 128 * 1024
    ? value.split(options.platform === 'win32' ? ';' : ':').slice(0, 256) : [];
  const names = options.platform === 'win32' && !extname(name)
    ? [name + '.exe', name + '.com', name + '.cmd', name + '.ps1', name + '.bat']
    : [name];
  for (let directory of entries) {
    directory = directory.trim();
    if (directory.startsWith('"') && directory.endsWith('"')) directory = directory.slice(1, -1);
    if (!directory || !isAbsolute(directory)) continue;
    let realDirectory;
    try { realDirectory = realpathSync(directory); } catch { continue; }
    if (isWithin(options.cwd, realDirectory)) continue;
    for (const filename of names) {
      const found = inspectCandidate(join(realDirectory, filename), options);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Resolve a shell-free Codex launch. Never spawns a process or searches cwd.
 * Windows npm shims are replaced with this Node executable + the verified
 * package's declared bin/codex.js. Explicit overrides fail closed.
 */
export function resolveCodexCommand({ binary, env = process.env, platform = process.platform,
  nodePath = process.execPath, cwd = process.cwd() } = {}) {
  const configured = binary !== undefined ? binary : envValue(env, 'PROMPT_CODEX_BIN', platform);
  const explicit = configured !== undefined;
  const target = explicit ? configured : 'codex';
  if (typeof target !== 'string' || !target.trim() || target.includes('\0')) {
    throw fail('CODEX_INVALID_OVERRIDE', 'PROMPT_CODEX_BIN must name one executable or the official npm bin/codex.js, without command arguments.');
  }
  const options = { env, platform, nodePath, automatic: !explicit, cwd: realpathSync(cwd) };
  try {
    let found;
    if (isAbsolute(target)) found = inspectCandidate(target, options);
    else {
      // Drive-relative and cwd-relative paths are intentionally unsupported.
      if (/[\\/]/.test(target) || (platform === 'win32' && target.includes(':'))) throw unsupported();
      found = searchPath(target, options);
    }
    if (found) return found;
  } catch (error) {
    if (!explicit) throw error;
    throw fail('CODEX_INVALID_OVERRIDE', 'PROMPT_CODEX_BIN could not be resolved safely. Correct that setting; another Codex installation was not selected.');
  }
  throw fail(explicit ? 'CODEX_INVALID_OVERRIDE' : 'CODEX_NOT_FOUND', explicit
    ? 'PROMPT_CODEX_BIN does not identify an available Codex executable. Another installation was not selected.'
    : 'Codex was not found on an absolute PATH entry. Install Codex or set PROMPT_CODEX_BIN to its absolute native executable or official npm bin/codex.js.');
}

/**
 * Preserve existing offline spawn injection. An injected resolver exercises
 * real resolution with a fake spawn; production always uses the safe resolver.
 */
export function resolveCodexForSpawn({ binary, spawnProcess = spawn, resolveCommand } = {}) {
  if (resolveCommand) return resolveCommand({ binary });
  if (spawnProcess !== spawn) return { command: binary ?? process.env.PROMPT_CODEX_BIN ?? 'codex', argsPrefix: [], kind: 'injected' };
  return resolveCodexCommand({ binary });
}
