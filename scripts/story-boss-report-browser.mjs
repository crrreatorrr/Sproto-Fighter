// A story boss win is saved at the KO, so its hub report has to go out then too. Restarting
// (R, the Restart button) or leaving between the KO and the result screen used to keep the
// saved win but never send `fighter.boss_defeated`, so the boss's Tickets were never paid.
// A hub visit is faked: a cached session in sessionStorage and a stub Nakama HTTP API that
// records every RPC. The story save already clears every encounter before the first Relic
// guardian. The test page exposes the match state so the guardian can be finished off in one
// blow; the KO itself, the save and the report run through the real game.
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
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  const errors = [], rpcs = [];
  page.on('pageerror', e => errors.push(e.message));
  const player = 'qa-player';
  const payload = Buffer.from(JSON.stringify({ uid: player, usn: 'qa', exp: 4102444800 })).toString('base64url');
  const token = `e30.${payload}.sig`;
  await page.addInitScript(([token, player]) => sessionStorage.setItem('hub:sproto-fighter:session', JSON.stringify({ game: 'sproto-fighter', playerId: player, ranked: false, sid: player, token, effects: {}, relics: [], ticketsCapLeft: 200 })), [token, player]);
  await page.route(/:7350\/v2\/rpc\//, async route => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
    const body = JSON.parse(route.request().postData() || '{}');
    rpcs.push({ id, body });
    const answer = id === 'profile.get' ? { playerId: player, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: Date.now() }
      : id === 'save.get' || id === 'save.put' ? { data: null, updatedAt: 0 }
      : id === 'tickets.balance' ? { balance: 40, sessionCapLeft: 200, dailyCapLeft: 1000, serverTime: Date.now() }
      : id === 'session.event' ? { tickets: 20, granted_items: [] } : {};
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer) });
  });
  await page.routeWebSocket(/:7350\//, () => { /* no realtime needed */ });
  // Test hook only: let the page reach the live match state.
  await page.route(/\/src\/main\.ts(\?|$)/, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.__qaState = () => state;\n' });
  });
  await page.goto(base);
  await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  const guardian = await page.evaluate(async player => {
    const { STORY_ENCOUNTERS, STORY_SAVE_KEY } = await import('/src/storyProgress.ts');
    const index = STORY_ENCOUNTERS.findIndex(e => e.opponent === 'sproto3215');
    localStorage.setItem(`${STORY_SAVE_KEY}@${player}`, JSON.stringify({ version: 3, cleared: STORY_ENCOUNTERS.slice(0, index).map(e => e.id), unlocked: ['highsproto', 'bront'], godModeUnlocked: false }));
    return STORY_ENCOUNTERS[index].opponent;
  }, player);
  await page.reload();
  await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  await page.waitForFunction(() => document.getElementById('hub-label').classList.contains('linked'), null, { timeout: 30000 });
  await page.click('#story-worlds');
  await page.click('#partner-confirm');
  // Continue from the story map to the next encounter, skipping any cutscene on the way.
  // Stop as soon as a launch starts: the journey buttons hide while it loads, and on a slow
  // machine a second click on a hidden "Start encounter" would wait out its whole timeout.
  const launched = () => page.evaluate(() => { const s = window.neonRelay.storySnapshot(); return s.active || s.launching; });
  for (let i = 0; i < 12 && !(await launched()); i++) {
    const skip = page.getByRole('button', { name: 'Skip cutscene' });
    const next = page.locator('#journey-actions button:visible').first();
    if (await skip.isVisible().catch(() => false)) await skip.click();
    else if (await next.isVisible().catch(() => false)) await next.click();
    await page.waitForTimeout(400);
  }
  await page.waitForFunction(o => window.neonRelay.storySnapshot().opponent === o && !window.neonRelay.storySnapshot().launching, guardian, { timeout: 120000 });
  assert.equal(await page.evaluate(() => window.neonRelay.replay().godMode), false, 'the fixture fights without God Mode');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 60000 }).catch(() => undefined);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 });
  // The guardian drops to 0 life; the game's own step then decides the KO, saves the win and reports it.
  await page.evaluate(() => { window.__qaState().fighters[1].hp = 0; });
  await page.waitForFunction(() => window.neonRelay.snapshot().winner !== null, null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => window.neonRelay.snapshot().winner), 0, 'the player won');
  // Restart straight after the KO, before the result screen.
  await page.click('#reset');
  await page.waitForTimeout(1500);
  const saved = await page.evaluate(async player => {
    const { STORY_ENCOUNTERS, STORY_SAVE_KEY } = await import('/src/storyProgress.ts');
    const save = JSON.parse(localStorage.getItem(`${STORY_SAVE_KEY}@${player}`) || 'null');
    return save.cleared.includes(STORY_ENCOUNTERS.find(e => e.opponent === 'sproto3215').id);
  }, player);
  assert.equal(saved, true, 'the KO saved the guardian win');
  const reports = rpcs.filter(r => r.id === 'session.event' && r.body.eventId === 'fighter.boss_defeated');
  assert.equal(reports.length, 1, 'the saved boss win was reported to the hub exactly once: ' + JSON.stringify(rpcs.map(r => r.id)));
  assert.equal(reports[0].body.data.boss, guardian);
  assert.deepEqual(errors, []);
  console.log('PASS: a story boss win saved at the KO is reported even when the player restarts right away');
} finally {
  await browser?.close();
  await server.close();
}
