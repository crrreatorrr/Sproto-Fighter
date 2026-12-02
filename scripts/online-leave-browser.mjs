// Leaving online matchmaking for the main menu must leave local play working.
// A hub session is faked in sessionStorage and the hub's realtime socket is
// accepted but never answers, so the queue sits on "Connecting to the hub…".
// The player picks Main menu, then starts a CPU fight: its countdown has to run.
// No hub, network or controller is involved.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { createServer } = await import('vite');
const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.QA_PORT) || 0, strictPort: !!process.env.QA_PORT }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
let browser;
try {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const payload = Buffer.from(JSON.stringify({ uid: 'qa-player', usn: 'qa', exp: 4102444800 })).toString('base64url');
  await page.addInitScript(token => sessionStorage.setItem('hub:sproto-fighter:session', JSON.stringify({ token })), `e30.${payload}.sig`);
  await page.route(/:7350\//, () => { /* the hub's HTTP API never answers */ });
  await page.routeWebSocket(/:7350\//, () => { /* accepted, never answers */ });
  const setMode = m => page.evaluate(m => { const sel = document.getElementById('mode'); sel.value = m; sel.dispatchEvent(new Event('change', { bubbles: true })); }, m);
  await page.goto(base);
  await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  await setMode('online');
  await page.click('#start-fight');
  await page.waitForFunction(() => /Connecting/.test(document.getElementById('overlay-title').textContent), null, { timeout: 30000 });
  await page.click('#overlay-select');
  await page.waitForFunction(() => !document.getElementById('selection-view').hidden, null, { timeout: 10000 });
  await setMode('cpu');
  await page.click('#start-fight');
  await page.waitForFunction(() => !document.querySelector('#partner-picker')?.hidden || !document.getElementById('fight-view').hidden, null, { timeout: 30000 });
  const cont = await page.$('#partner-picker:not([hidden]) button:has-text("Continue")');
  if (cont) await cont.click();
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 120000 });
  await page.keyboard.press('Enter');
  // The 3-2-1 countdown takes three seconds of play; allow a loaded machine plenty more.
  await page.waitForFunction(() => window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 }).catch(() => undefined);
  const after = await page.evaluate(() => ({ frame: window.neonRelay.snapshot().frame, startDisabled: document.getElementById('start').disabled }));
  assert.equal(after.startDisabled, false, 'the overlay button is usable again after leaving the online queue');
  assert.ok(after.frame > 0, 'the CPU fight after leaving the online queue runs past its countdown');
  assert.deepEqual(errors, []);
  console.log('PASS: leaving the online queue leaves the next local fight playable');
} finally {
  await browser?.close();
  await server.close();
}
