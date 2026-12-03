// Public README screenshots from the real UI with synthetic content only.
// Build first. Never attaches to a user's browser, reads real chats or calls a model.
// Usage: node tests/public-screenshots.mjs [new-output-directory]
// Optional: PROMPT_TEST_BROWSER points to an existing Chrome/Chromium executable.
import assert from 'node:assert/strict';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(process.argv[2] || join(root, 'docs', 'images'));
const names = ['panel-zh.png', 'panel-en.png', 'panel-dark.png'];
const exists = async path => { try { await access(path); return true; } catch (error) { if (error.code === 'ENOENT') return false; throw error; } };
for (const name of names) assert.equal(await exists(join(output, name)), false, 'Refusing to overwrite ' + join(output, name));
await access(join(root, 'dist', 'panel.html'));
await mkdir(output, { recursive: true });

const examples = {
  'zh-CN': {
    original: '按我们已经确认的要求，看看这个工作流有什么问题。不要改文件。',
    rewrite: '请依据当前对话中已确认的要求，审查现有工作流，说明发现的不一致之处；若缺少影响判断的信息，请明确指出。不要修改文件。'
  },
  en: {
    original: "Review this workflow against the requirements we agreed on. Don't edit any files.",
    rewrite: 'Please review the current workflow against the requirements already confirmed in this chat. Explain any mismatches you find, and identify any missing information that prevents a conclusion. Do not edit files.'
  }
};
const width = 480;
let server, browser, logs = '';
const errors = [], screenshots = [];
const wait = async (check, message, timeout = 12000) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (await check()) return;
    await new Promise(resolveWait => setTimeout(resolveWait, 70));
  }
  throw new Error(message);
};

async function createScene(language, theme, { comparison = false, settingsOpen = false } = {}) {
  const context = await browser.newContext({ viewport: { width: width + 40, height: 1100 }, colorScheme: theme });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && url.port === '41747' ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:41747');
  // Adjust only the synthetic host wrapper. The product's CSS is unchanged.
  await page.addStyleTag({ content: 'body{margin:0!important}#layout{display:block!important}#layout>section,body>h1{display:none!important}iframe{box-sizing:content-box!important;width:' + width + 'px!important;max-width:none!important;border:0!important;border-radius:0!important;position:static!important}' });
  await wait(() => page.frames().some(frame => new URL(frame.url() || 'about:blank').pathname === '/panel'), 'Panel iframe did not mount');
  const frame = page.frames().find(frame => new URL(frame.url() || 'about:blank').pathname === '/panel');
  await wait(async () => {
    const reconnect = frame.locator('#reconnect');
    if (await reconnect.isVisible()) await reconnect.click();
    return !(await frame.locator('#enhance').isDisabled());
  }, 'Synthetic host did not become ready');

  await frame.locator('#settingsDetails > summary').click();
  await frame.locator('#languageSelect').selectOption(language);
  await frame.locator('#themeSelect').selectOption(theme);
  await frame.locator('#settingsDetails > summary').click();
  await frame.locator('#originalTab').click();
  await frame.locator('#originalInput').fill(examples[language].original);
  await frame.locator('#enhance').click();
  await wait(async () => (await frame.locator('#candidateInput').inputValue()).startsWith(examples[language].original), 'Synthetic generation did not return the current input');
  await wait(async () => !(await frame.locator('#stageDraft').isDisabled()), 'Candidate did not become usable');

  // The fixture has intentionally generic mock copy. Edit through the real UI
  // to use the documented, hand-written example in the selected language.
  // This is a synthetic illustration, never a claim about model quality.
  await frame.locator('#candidateInput').fill(examples[language].rewrite);
  await frame.locator('h1').click();
  assert.equal(await frame.locator('#originalInput').inputValue(), examples[language].original);
  assert.equal(await frame.locator('#candidateInput').inputValue(), examples[language].rewrite);
  assert.equal(await frame.locator('html').getAttribute('lang'), language);
  assert.equal(await frame.locator('html').getAttribute('data-theme'), theme);
  if (comparison) await frame.locator('#compareToggle').click();
  if (settingsOpen) await frame.locator('#settingsDetails > summary').click();

  // Reset native editor scrolling after filling; do not crop or edit the image.
  await frame.evaluate(() => {
    for (const editor of document.querySelectorAll('textarea')) {
      editor.scrollTop = 0;
      editor.scrollLeft = 0;
    }
    window.scrollTo(0, 0);
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await frame.evaluate(() => new Promise(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))));
  return { context, page, frame };
}

async function capture(name, language, theme, options) {
  const { context, page, frame } = await createScene(language, theme, options);
  try {
    const geometry = await frame.evaluate(() => {
      const visible = element => {
        const rect = element.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
          if (parent.tagName === 'DETAILS' && !parent.open && !element.closest('summary')) return false;
        }
        return true;
      };
      const controls = [...document.querySelectorAll('button,select')].filter(visible).map(element => {
        const rect = element.getBoundingClientRect();
        return { id: element.id, left: rect.left, right: rect.right, fits: element.scrollWidth <= element.clientWidth + 1 && element.scrollHeight <= element.clientHeight + 1 };
      });
      return {
        innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        workspaceHeight: document.querySelector('#workspace').getBoundingClientRect().height,
        controls,
        editors: [...document.querySelectorAll('.editor textarea')].filter(visible).map(element => ({
          id: element.id, scrollTop: element.scrollTop, scrollLeft: element.scrollLeft,
          horizontalOverflow: element.scrollWidth > element.clientWidth + 1,
          contentHeight: element.scrollHeight, viewportHeight: element.clientHeight
        }))
      };
    });
    assert.equal(geometry.innerWidth, width);
    assert.ok(geometry.scrollWidth <= width + 1, 'Horizontal page overflow');
    assert.deepEqual(geometry.controls.filter(control => !control.fits || control.left < -1 || control.right > width + 1), [], 'A control is clipped');
    assert.ok(geometry.editors.every(editor => editor.scrollTop === 0 && editor.scrollLeft === 0 && !editor.horizontalOverflow), 'Editor scrolling is not at the beginning');
    assert.ok((await page.locator('#result').textContent()).includes('尚未提交草稿'), 'Screenshot workflow must not adopt or send a draft');
    const png = await frame.locator('#workspace').screenshot({ animations: 'disabled' });
    await writeFile(join(output, name), png, { flag: 'wx' });
    screenshots.push({ name, language, theme, ...geometry });
  } finally { await context.close(); }
}

try {
  server = spawn(process.execPath, ['tests/v07-host-fixture.mjs'], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stderr.on('data', chunk => { logs = (logs + chunk).slice(-4000); });
  await new Promise((ready, reject) => {
    const timer = setTimeout(() => reject(new Error('Fixture did not start: ' + logs)), 10000);
    const fail = error => { clearTimeout(timer); reject(error); };
    server.once('error', fail);
    server.once('exit', code => fail(new Error('Fixture exited: ' + code + ' ' + logs)));
    server.stdout.on('data', chunk => {
      if (String(chunk).includes('41747')) { clearTimeout(timer); ready(); }
    });
  });
  browser = await chromium.launch({ headless: true, ...(process.env.PROMPT_TEST_BROWSER ? { executablePath: process.env.PROMPT_TEST_BROWSER } : {}) });
  await capture('panel-zh.png', 'zh-CN', 'light');
  await capture('panel-en.png', 'en', 'light', { settingsOpen: true });
  await capture('panel-dark.png', 'zh-CN', 'dark', { comparison: true });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ verified: true, output, syntheticExamples: true, realModelCalls: 0, realChatReads: 0, realChatSends: 0, screenshots, errors }, null, 2));
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    await new Promise(resolveExit => {
      const timer = setTimeout(resolveExit, 2000);
      server.once('exit', () => { clearTimeout(timer); resolveExit(); });
      server.kill();
    });
  }
}
