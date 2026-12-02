// The partner picker keeps answering the keyboard after a click on an empty part of the
// screen leaves nothing focused: arrows move into the portraits and Escape goes back.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { createServer } = await import('vite');
const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.QA_PORT) || 0, strictPort: !!process.env.QA_PORT }, logLevel: 'error' });
await server.listen();
let browser;
try {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
  await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  const state = () => page.evaluate(() => ({ open: !document.getElementById('partner-picker').hidden, focus: document.activeElement?.closest?.('.selection-grid') ? 'portrait' : document.activeElement?.id || document.activeElement?.tagName }));
  await page.click('#start-fight');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden);
  const blank = async () => { const box = await page.locator('#partner-picker-title').boundingBox(); await page.mouse.click(box.x + 2, box.y + box.height / 2); };
  await blank();
  assert.equal((await state()).focus, 'BODY', 'the click leaves nothing focused');
  await page.keyboard.press('ArrowDown');
  assert.deepEqual(await state(), { open: true, focus: 'portrait' }, 'ArrowDown moves into the portraits');
  await blank();
  await page.keyboard.press('Escape');
  assert.equal((await state()).open, false, 'Escape goes back to the fighter select');
  assert.deepEqual(errors, []);
  console.log('PASS: partner picker answers the keyboard with nothing focused');
} finally {
  await browser?.close();
  await server.close();
}
