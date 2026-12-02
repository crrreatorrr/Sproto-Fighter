// Escape and controller B are Back on a finished round's screen and on TUTORIAL COMPLETE: they return to the
// fighter select instead of resuming a round that is over (which replayed the tutorial's win jingle).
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
  // Test hook only: reach the live round and the tutorial coach.
  await page.route(/\/src\/main\.ts(\?|$)/, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.__qa = { state: () => state, coach: tutorialCoach };\n' });
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
  await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  const selectionOpen = () => page.evaluate(() => !document.getElementById('fight-view') || document.getElementById('fight-view').hidden);
  async function fight(mode) {
    await page.selectOption('#mode', mode);
    await page.click('#start-fight');
    await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
    await page.click('#partner-confirm');
    await page.waitForFunction(() => !document.getElementById('fight-view').hidden, null, { timeout: 120000 });
    await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 60000 }).catch(() => undefined);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'fight' && window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 });
  }

  await fight('cpu');
  await page.evaluate(() => { window.__qa.state().fighters[1].hp = 0; });
  await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'result' && !document.getElementById('overlay').hidden, null, { timeout: 60000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('fight-view').hidden, null, { timeout: 5000 });
  assert.ok(await selectionOpen(), 'Escape on the result screen goes back to the fighter select');

  await fight('tutorial');
  const frame = await page.evaluate(() => { const coach = window.__qa.coach; coach.skipTo(5); coach.complete = true; return window.neonRelay.snapshot().frame; });
  await page.waitForFunction(() => document.getElementById('overlay-title').textContent === 'TUTORIAL COMPLETE' && !document.getElementById('overlay').hidden, null, { timeout: 10000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.getElementById('fight-view').hidden, null, { timeout: 5000 });
  assert.ok(await selectionOpen(), 'Escape on TUTORIAL COMPLETE goes back instead of resuming the finished round (which replayed its jingle)');
  assert.ok(frame >= 0);
  assert.deepEqual(errors, []);
  console.log('PASS: Escape backs out of a result screen and TUTORIAL COMPLETE');
} finally {
  await browser?.close();
  await server.close();
}
