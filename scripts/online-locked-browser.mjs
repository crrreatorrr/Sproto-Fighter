// The hub cancels a duel with `fighter_locked` when a player's hub account has not unlocked their fighter.
// The game must say whose fighter it was and what to do, and lead back to the fighter select. The hub is
// faked: a session in sessionStorage and a realtime socket that queues, matches and then cancels.
// The second search follows a finished fight, whose leftover result used to hide every online notice.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { createServer } = await import('vite');
const { newWords } = await import('./lib/one-login-words.mjs');
const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.QA_PORT) || 0, strictPort: !!process.env.QA_PORT, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
let browser;
try {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [], hellos = [];
  let oneLogin = false;
  const payload = Buffer.from(JSON.stringify({ uid: 'qa-player', usn: 'qa', exp: 4102444800 })).toString('base64url');
  // As the SDK keeps a running visit: it resumes nothing less.
  const session = JSON.stringify({ game: 'sproto-fighter', playerId: 'qa-player', ranked: false, sid: 'qa-session', token: `e30.${payload}.sig`, effects: {}, relics: [], ticketsCapLeft: 200 });
  /** The hub's side of one duel, up to the refusal: ticket, match, HELLO, CANCEL. */
  await context.routeWebSocket(/:7350\//, ws => ws.onMessage(raw => {
    const message = JSON.parse(raw), reply = body => ws.send(JSON.stringify(body));
    if (message.matchmaker_add) {
      reply({ cid: message.cid, matchmaker_ticket: { ticket: 'qa-ticket' } });
      reply({ matchmaker_matched: { ticket: 'qa-ticket', match_id: 'qa-match', users: [], self: {} } });
    } else if (message.match_join) reply({ cid: message.cid, match: { match_id: 'qa-match', authoritative: true, presences: [], size: 2, self: {} } });
    else if (message.match_data_send) {
      hellos.push(JSON.parse(Buffer.from(message.match_data_send.data, 'base64').toString()));
      const cancel = Buffer.from(JSON.stringify({ status: 'cancelled', reason: 'fighter_locked', seat: 0 })).toString('base64');
      reply({ match_data: { match_id: 'qa-match', op_code: '7', data: cancel, presence: null, reliable: true } });
    } else if (message.cid) reply({ cid: message.cid });
  }));
  // Test hook only: end a local round.
  await context.route(/\/src\/main\.ts(\?|$)/, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.__qa = { state: () => state };\n' });
  });
  await context.route(/:7350\//, route => {
    // The hub's HTTP API knows the player and answers nothing else.
    if (route.request().url().includes('/rpc/profile.get')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ playerId: 'qa-player', relics: [], effects: {}, ticketsCapLeft: 200, serverTime: Date.now() }) });
  });
  const visit = async storage => {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(([session, storage]) => {
      sessionStorage.setItem('hub:sproto-fighter:session', session);
      for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
    }, [session, storage]);
    await page.goto(base);
    await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
    oneLogin = await page.evaluate(async () => (await import('/src/hub/nextSdk.ts')).ONE_LOGIN);
    if (!oneLogin) await page.waitForFunction(() => document.getElementById('hub-label').textContent === '● HUB LINKED / BAR ARCADE', null, { timeout: 30000 });
    return page;
  };
  /** An SDK before 0.17.0: nothing on the screen speaks of what that version brings. */
  const nothingNew = async (page, where) => { if (!oneLogin) assert.deepEqual(await page.evaluate(newWords), [], where); };
  const search = async (page, mode) => {
    await page.evaluate(m => { const sel = document.getElementById('mode'); sel.value = m; sel.dispatchEvent(new Event('change', { bubbles: true })); }, mode);
    await page.click('#start-fight');
  };
  const notice = page => page.waitForFunction(() => {
    const text = id => document.getElementById(id).textContent;
    return !document.getElementById('overlay').hidden && /locked/.test(text('overlay-title')) && { title: text('overlay-title'), copy: text('overlay-copy'), button: text('start'), kicker: text('overlay-kicker') };
  }, null, { timeout: 30000 }).then(handle => handle.jsonValue());
  const backAtSelect = page => page.waitForFunction(() => !document.getElementById('selection-view').hidden && document.getElementById('fight-view').hidden, null, { timeout: 10000 });

  // The opponent's fighter: a starter needs no Relic, so it cannot be this player's.
  const page = await visit({});
  await nothingNew(page, 'fighter select');
  for (const menu of ['#settings', '#controller-settings']) { await page.click(menu); await nothingNew(page, menu); await page.click('#close-settings'); }
  await search(page, 'online-wager');
  const theirs = await notice(page);
  await nothingNew(page, 'the notice');
  assert.equal(theirs.title, 'Your opponent’s fighter is locked');
  assert.match(theirs.copy, /No Tickets were taken\./);
  assert.equal(theirs.button, 'Back to fighter select');
  await page.click('#start');
  await backAtSelect(page);
  assert.equal(await page.textContent('#selection-announcement'), theirs.copy, 'the advice stays readable on the fighter select');
  assert.equal(await page.isEnabled('#start-fight'), true, 'the player can search again');
  assert.equal(hellos.length, 1, 'the fighter went to the hub once');

  // The same search after a finished fight: its leftover result used to hide this notice, so "Searching…" never ended.
  await page.evaluate(() => { const sel = document.getElementById('mode'); sel.value = 'cpu'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('#start-fight');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
  await nothingNew(page, 'partner select');
  await page.click('#partner-confirm');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 60000 }).catch(() => undefined);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'fight' && window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 });
  await page.evaluate(() => { window.__qa.state().fighters[1].hp = 0; });
  await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'result' && !document.getElementById('overlay').hidden, null, { timeout: 60000 });
  await nothingNew(page, 'the result');
  await page.keyboard.press('Escape');
  await backAtSelect(page);
  await search(page, 'online');
  assert.equal((await notice(page)).title, 'Your opponent’s fighter is locked', 'a finished fight does not hide the notice');
  assert.equal(hellos.length, 2);
  await page.close();

  // This player's own fighter: an old save that recruited Captain Green in the story still picks him, but the hub wants the Relic.
  // A signed-in visit keeps its save under the player's id.
  const own = await visit({ 'sproto-arena-story-v3@qa-player': JSON.stringify({ version: 3, cleared: [], unlocked: ['sproto3215'], godModeUnlocked: false }) });
  await own.click('.portrait-choice[data-fighter="sproto3215"]');
  await search(own, 'online');
  const mine = await notice(own);
  assert.equal(hellos.at(-1).fighter, 'sproto3215', 'the old save could pick him');
  assert.match(mine.title, / is locked$/);
  assert.match(mine.copy, /Genesis Block Shard/, 'names the Relic to earn');
  assert.doesNotMatch(mine.copy, /Tickets/, 'nothing about a stake in a free match');
  assert.equal(mine.button, 'Choose another fighter');
  await own.click('#start');
  await backAtSelect(own);
  assert.equal(await own.textContent('#selection-announcement'), mine.copy);
  assert.equal(await own.getAttribute('#choose-player', 'aria-pressed'), 'true', 'ready to choose this player’s fighter');
  if (!oneLogin) {
    await own.click('#story-worlds');
    await own.click('#partner-confirm');
    await own.waitForSelector('.campaign-window');
    await nothingNew(own, 'the story map');
  }
  assert.deepEqual(errors, []);
  console.log('PASS: a locked fighter in an online duel is explained and leads back to the fighter select');
} finally {
  await browser?.close();
  await server.close();
}
