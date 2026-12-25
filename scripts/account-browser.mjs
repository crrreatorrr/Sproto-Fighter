// The hub account in the real page: Sign in and back, the question about this device's progress, the items, the end of the
// hub session, which must never interrupt a fight, and the title for an online win. The hub is the SDK's own mock, run here: the page's requests to
// Nakama are answered by it, and the hub's page is left out.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { createServer } = await import('vite');
const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.QA_PORT) || 0, strictPort: !!process.env.QA_PORT, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
let browser;
try {
  const { createMockHub } = await server.ssrLoadModule('@metaverse/hub-sdk/mock');
  let hub = createMockHub({ player: { name: 'kenji' } });
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  /** Nakama's HTTP API over the mock's client. A refusal is a 200 with `error`, or the HTTP status it names. */
  await context.route(/:7350\/v2\//, async route => {
    const request = route.request(), url = new URL(request.url()), body = JSON.parse(request.postData() || '{}');
    const token = (request.headers().authorization ?? '').replace(/^Bearer /, '');
    const answer = (status, value) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) }).catch(() => {});
    try {
      if (url.pathname.endsWith('/authenticate/custom')) return await answer(200, await hub.client.authenticateCustom(body.id, false, body.vars));
      if (url.pathname.endsWith('/session/refresh')) return await answer(200, await hub.client.sessionRefresh(body.token));
      return await answer(200, await hub.client.rpc(decodeURIComponent(url.pathname.split('/').pop()), body, { token }));
    } catch (error) {
      if (!error.code) return route.abort();
      return error.code === 'rpc_failed' ? answer(error.status ?? 500, { message: error.message }) : answer(200, { ...error.details, error: error.code, message: error.message });
    }
  });
  // The realtime socket finds an opponent at once; `duel` sends what the hub's match would.
  let socket = null, joined = 0, rejoin = true;
  await context.routeWebSocket(/:7350\//, ws => {
    socket = ws;
    ws.onMessage(raw => {
      const { cid, matchmaker_add, match_join } = JSON.parse(String(raw));
      if (!cid) return;
      if (match_join && !rejoin) return ws.send(JSON.stringify({ cid, error: { code: 3, message: 'match_over' } }));
      ws.send(JSON.stringify(matchmaker_add ? { cid, matchmaker_ticket: { ticket: 't1' } } : match_join ? { cid, match: { match_id: 'm1.node', authoritative: true, presences: [] } } : { cid }));
      if (matchmaker_add) setTimeout(() => ws.send(JSON.stringify({ matchmaker_matched: { ticket: 't1', match_id: 'm1.node', token: '', users: [] } })), 1500);
      if (match_join) joined++;
    });
  });
  const duel = (op, body) => socket.send(JSON.stringify({ match_data: { match_id: 'm1.node', op_code: String(op), data: Buffer.from(JSON.stringify(body)).toString('base64') } }));
  await context.route(`${base}hub/`, route => route.fulfill({ contentType: 'text/html', body: '<title>hub</title>' }));
  // Test hook only: end a round, and read the save.
  await context.route(/\/src\/main\.ts(\?|$)/, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.__qa = { arriving: () => party.arriving, state: () => state, story: storyProgress, hub: () => hub, moment: accountPromptMoment, nameplate: () => localNameplate, launch: () => launchSelection(selection.getSetup(), false, undefined, true), ko: () => { online.confirmedKo = true; showOnlineResult(); } };\n' });
  });
  // A controller, for `pad` below.
  await context.addInitScript(() => {
    navigator.getGamepads = () => window.__pad === undefined ? [] : [{ id: 'QA pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === window.__pad, touched: false, value: i === window.__pad ? 1 : 0 })) }];
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  const ready = () => page.waitForFunction(() => window.neonRelay && window.__qa && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  /** What the header says of the account. Just after it the page asks the hub about a party, and ignores presses for up to half a second. */
  const label = text => page.waitForFunction(t => document.getElementById('hub-label').textContent.includes(t) && !window.__qa.arriving(), text, { timeout: 30000 });
  const asked = () => page.evaluate(() => { const d = document.getElementById('account-dialog'); return d.open ? d.querySelector('[data-part=copy]').textContent : null; });
  const dialog = open => page.waitForFunction(o => document.getElementById('account-dialog').open === o, open, { timeout: 30000 });
  const focused = part => page.waitForFunction(p => document.activeElement?.dataset?.part === p, part, { timeout: 30000 });
  const focus = () => page.evaluate(() => document.activeElement?.dataset?.part ?? document.activeElement?.id);
  /** How many rows the header takes: a second one costs the fighter select its status line at 1280x720. */
  const rows = () => page.evaluate(() => new Set([...document.querySelectorAll('.top-navigation button')].filter(b => b.offsetWidth).map(b => b.offsetTop)).size);
  /** Leaves by a Sign in button, as the hub sees it. The hub comes back to the bare game page: the rest of the address is the game's to restore. */
  const signIn = async button => {
    await page.click(button);
    await page.waitForURL(/\/hub\/#signin=sproto-fighter&state=/);
    const back = await hub.signIn(page.url());
    await page.goto(`${base}${back}`);
    await ready();
  };

  /** One press of a controller's button: 0 is A, 1 is B. */
  const pad = async button => {
    // Plugged in and at rest first: a button that is down as the controller appears does not count.
    for (const down of [null, button, null]) { await page.evaluate(b => { window.__pad = b; }, down); await page.waitForTimeout(150); }
  };
  const openStory = async button => {
    await page.click(button);
    await page.click('#partner-confirm');
    await page.waitForSelector('.campaign-window', { state: 'visible', timeout: 90000 });
    await page.waitForTimeout(300);
  };

  await page.goto(`${base}?perf=1`);
  await ready(); await label('OFFLINE');
  assert.equal(await rows(), 1, 'one row with Sign in');
  const encounters = await page.evaluate(async () => {
    const { STORY_ENCOUNTERS, STORY_SAVE_KEY } = await import('/src/storyProgress.ts');
    const ids = STORY_ENCOUNTERS.slice(0, 3).map(e => e.id);
    localStorage.setItem(STORY_SAVE_KEY, JSON.stringify({ version: 3, cleared: ids, unlocked: [], godModeUnlocked: false }));
    return ids;
  });
  await page.reload(); await ready(); await label('OFFLINE');
  await page.waitForTimeout(300);
  assert.equal(await asked(), null, 'nobody is asked before a sign-in');

  // Sign in, and the question on the fighter select.
  await signIn('#sign-in');
  assert.equal(new URL(page.url()).search + new URL(page.url()).hash, '?perf=1', 'back at the address the player left');
  await label('SIGNED IN / kenji'); await dialog(true);
  assert.match(await asked(), /^Add progress from this device to kenji\? 3 story wins, \d+ fighters\./);
  assert.equal(await page.isHidden('#sign-in'), true, 'no Sign in once signed in');
  assert.equal(await rows(), 1, 'one row with Items');
  // The button that only closes it has the focus; every arrow moves that one step.
  await focused('later');
  for (const [key, at] of [['ArrowRight', 'yes'], ['ArrowRight', 'no'], ['ArrowLeft', 'yes'], ['ArrowDown', 'no'], ['ArrowDown', 'later'], ['ArrowUp', 'no']]) {
    await page.keyboard.press(key);
    assert.equal(await focus(), at, key);
  }
  // "Ask me later" stores nothing: the next visit asks again.
  assert.equal(await page.textContent('#account-dialog [data-part=later]'), 'Ask me later');
  await page.click('#account-dialog [data-part=later]'); await dialog(false);
  await page.waitForTimeout(300);
  assert.equal(await asked(), null, 'not twice in one visit');
  assert.deepEqual(hub.player().save('sproto-fighter').data?.cleared ?? [], []);
  await page.reload(); await ready(); await dialog(true);
  await page.click('#account-dialog [data-part=yes]'); await dialog(false);
  await page.waitForFunction(() => /Added to your account/.test(document.getElementById('hub-toast').textContent), null, { timeout: 10000 });
  assert.deepEqual(await page.evaluate(() => window.__qa.story.snapshot().cleared), encounters);
  assert.deepEqual(hub.player().save('sproto-fighter').data.cleared, encounters);
  await page.reload(); await ready(); await label('SIGNED IN');
  await page.waitForTimeout(500);
  assert.equal(await asked(), null, 'added once, asked never again');

  // The first half second: it opens unasked, so a press meant for the game must not answer it. Its timer is held here.
  await page.evaluate(async () => {
    const { showAccountPrompt } = await import('/src/hub/accountPrompts.ts'), real = window.setTimeout;
    window.__answers = [];
    window.setTimeout = (run, ms, ...rest) => ms === 500 ? (window.__wake = run, 0) : real(run, ms, ...rest);
    showAccountPrompt(document.getElementById('account-dialog'), { title: 'Progress on this device', copy: 'Add progress?', yes: 'Add it', no: 'Not mine', later: 'Ask me later', accept: () => window.__answers.push('yes'), decline: () => window.__answers.push('no') }, () => window.__answers.push('cancel'));
    window.setTimeout = real;
  });
  for (const name of ['yes', 'no', 'later']) {
    const box = await page.locator(`#account-dialog [data-part=${name}]`).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.notEqual(await asked(), null, `an early click on ${name}`);
  }
  // Two Escapes in a row: the browser closes a dialog on the second one without asking the page.
  for (const key of ['Enter', 'Space', 'ArrowDown', 'Enter', 'Tab', 'Enter', 'Escape', 'Escape']) await page.keyboard.press(key);
  await pad(0); await pad(1);
  assert.notEqual(await asked(), null, 'still open');
  // What is held down since then neither presses the button that gets the focus nor moves on to "Add it".
  for (const key of ['Enter', 'ArrowDown']) await page.keyboard.down(key);
  await page.evaluate(() => { window.__pad = 15; }); await page.waitForTimeout(150);
  await page.evaluate(() => window.__wake()); await focused('later');
  await page.waitForTimeout(700);
  assert.equal(await focus(), 'later', 'a direction held on a controller');
  await page.evaluate(() => { window.__pad = null; });
  await page.keyboard.down('ArrowDown'); await page.keyboard.up('ArrowDown');
  assert.equal(await focus(), 'later', 'a held arrow');
  await page.keyboard.down('Enter'); await page.keyboard.up('Enter');
  assert.notEqual(await asked(), null, 'still open after a held key');
  assert.deepEqual(await page.evaluate(() => window.__answers), []);
  await pad(0); await dialog(false);
  assert.deepEqual(await page.evaluate(() => window.__answers), [], '"Ask me later" answers nothing');

  // The items: put on by mouse, taken off by the keys and by a controller, and drawn at the player's name.
  hub.player().give('hpos_speed_trail'); hub.player().give('fighter_duelist_title');
  await hub.plaza().rpc('loadout.equip', { v: 1, target: 'hub', slot: 'title', itemId: 'fighter_duelist_title', seq: Date.now() });
  await page.reload(); await ready(); await label('SIGNED IN');
  const wears = (item, title) => page.waitForFunction(([item, title]) => { const n = window.__qa.nameplate(); return (n?.item ?? null) === item && (n?.title ?? null) === title; }, [item, title], { timeout: 30000 });
  await wears(null, 'Duelist');
  // The hub does not answer: Try again, which works.
  hub.fail('inventory.get', 'offline', 1);
  await page.click('#items');
  await page.waitForSelector('#items-dialog [data-part=again]', { state: 'visible' });
  assert.match(await page.textContent('#items-dialog [data-part=copy]'), /^The hub did not answer\. This is what it said before\.$/);
  await page.click('#items-dialog [data-part=again]');
  await page.waitForFunction(() => /Looks only/.test(document.querySelector('#items-dialog [data-part=copy]').textContent));
  assert.equal(await page.isVisible('#items-dialog [data-part=again]'), false);
  // The arrows reach every row, also those without a button.
  const stops = new Set();
  for (let i = 0; i < 20; i++) { await page.keyboard.press('ArrowDown'); stops.add(await page.evaluate(() => document.activeElement.dataset.item)); }
  assert.deepEqual((await page.evaluate(() => [...document.querySelectorAll('#items-dialog li')].map(li => li.dataset.item ?? li.querySelector('button').dataset.item))).filter(id => !stops.has(id)), []);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('items-dialog').open);
  await page.click('#items');
  await page.waitForSelector('#items-dialog [data-item=hpos_speed_trail]');
  assert.match(await page.textContent('#items-dialog [data-part=list]'), /Duelist.*Worn/);
  assert.doesNotMatch(await page.textContent('#items-dialog'), /Gavel|Shard/, '18+ things are not named');
  await page.click('#items-dialog [data-item=hpos_speed_trail]');
  await wears('hpos_speed_trail', 'Duelist');
  await page.waitForFunction(() => document.activeElement?.dataset.item === 'hpos_speed_trail' && document.activeElement.textContent === 'Take off');
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await wears(null, 'Duelist');
  await pad(0); await wears('hpos_speed_trail', 'Duelist');
  await pad(1);
  await page.waitForFunction(() => !document.getElementById('items-dialog').open);
  assert.equal(await page.isVisible('#selection-view'), true, 'B closed the items only');
  await page.reload(); await ready(); await wears('hpos_speed_trail', 'Duelist');

  // A story fight begins without the versus card: it must not run behind the items.
  await page.click('#items');
  await page.evaluate(() => window.__qa.launch());
  assert.equal(await page.evaluate(() => document.getElementById('items-dialog').open), false, 'the fight closes the items');
  await page.waitForFunction(() => window.neonRelay.snapshot().frame > 5, null, { timeout: 90000 });
  await page.reload(); await ready(); await wears('hpos_speed_trail', 'Duelist');

  // The hub session ends in a fight: nothing until its result, then once.
  await page.evaluate(() => {
    // Every frame until the fight runs: the fighter select is still open while it loads, and must not be interrupted.
    window.__qa.loading = [];
    const look = () => { if (window.neonRelay.snapshot().frame > 5) return; if (document.getElementById('partner-picker').hidden) window.__qa.loading.push(window.__qa.moment()); requestAnimationFrame(look); };
    document.getElementById('partner-confirm').addEventListener('click', () => setTimeout(look), { once: true });
  });
  await page.click('#start-fight');
  await page.click('#partner-confirm');
  await page.click('.versus-skip', { timeout: 90000 });
  await page.waitForFunction(() => window.neonRelay.snapshot().frame > 5, null, { timeout: 90000 });
  assert.deepEqual([...new Set(await page.evaluate(() => window.__qa.loading))], [null], 'no prompt while a fight loads');
  // What the player wears is on the picture, and nowhere in the fight.
  assert.equal(await page.evaluate(() => /speed_trail|Duelist/.test(JSON.stringify(window.__qa.state()))), false);
  if (process.env.ACCOUNT_SHOT) await page.screenshot({ path: process.env.ACCOUNT_SHOT });
  await hub.enter('sproto-racer');
  // A write finds out that it is over.
  await page.evaluate(() => window.__qa.hub().onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' }));
  await label('SESSION ENDED');
  assert.equal(await asked(), null, 'never during a fight');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('overlay').hidden);
  await page.waitForTimeout(300);
  assert.equal(await asked(), null, 'nor over a pause');
  assert.equal(await page.isVisible('#overlay-sign-in'), true, 'the pause menu offers Sign in');
  await openStory('#overlay-story');
  assert.equal(await asked(), null, 'nor over the story map while the round waits behind it');
  await page.click('#journey-back');
  await page.click('#start');
  await page.evaluate(() => { const s = window.__qa.state(); s.fighters[1].hp = 0; s.winner = 1; });
  await dialog(true);
  assert.match(await asked(), /Your hub session has ended\. Your progress is saved\./);
  assert.equal(await page.evaluate(() => document.getElementById('overlay').hidden), false, 'on the result');
  await page.click('#account-dialog [data-part=no]'); await dialog(false);
  await page.click('#overlay-select');
  await page.waitForTimeout(300);
  assert.equal(await asked(), null, 'said once');
  await signIn('#sign-in');
  await label('SIGNED IN / kenji');

  // Story mode stays in its own dialog between two fights: it is told there.
  await openStory('#story-worlds');
  assert.match(await page.innerText('#journey-copy'), /loads on any device/);
  await hub.plaza().rpc('account.sign_out');
  await page.evaluate(() => window.__qa.hub().onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' }));
  await dialog(true);
  assert.match(await asked(), /Your hub session has ended/);
  assert.match(await page.innerText('#journey-copy'), /Your hub session has ended.*until you sign in/);
  await focused('no');
  await page.keyboard.press('ArrowDown');
  assert.equal(await focus(), 'yes', 'the keys work the dialog on top');
  await page.keyboard.press('Escape'); await dialog(false);
  assert.equal(await page.evaluate(() => document.getElementById('journey-dialog').open), true, 'the map is still there');

  // Loaded again after that, the page has no session to lose: this browser's own progress, and the usual Sign in.
  await page.reload(); await ready(); await label('OFFLINE');
  await page.waitForTimeout(300);
  assert.deepEqual([await asked(), await page.isVisible('#sign-in'), await page.evaluate(() => window.__qa.story.snapshot().owner)], [null, true, 'device']);
  // A page that finds out about a sign-out only as it loads says so.
  await signIn('#sign-in'); await label('SIGNED IN / kenji');
  await hub.plaza().rpc('account.sign_out');
  await page.reload(); await ready(); await label('SESSION ENDED'); await dialog(true);
  assert.match(await asked(), /^You are signed out of the hub\./);
  assert.equal(await page.evaluate(() => window.__qa.story.snapshot().owner), 'device');
  assert.equal(await page.isHidden('#account-dialog [data-part=later]'), true, 'two buttons are enough here');
  await page.click('#account-dialog [data-part=no]'); await dialog(false);

  // The hub still takes saves after this ending, but the last one does not arrive: then nothing is called saved.
  await signIn('#sign-in'); await label('SIGNED IN / kenji');
  await hub.enter('sproto-racer');
  hub.fail('save.get', 'offline', 9);
  await page.evaluate(() => window.__qa.hub().onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' }));
  await dialog(true);
  assert.match(await asked(), /^Your hub session has ended\. Your progress is kept on this device/);
  await page.click('#account-dialog [data-part=no]'); await dialog(false);

  // A guest of the hub makes an account in the same place.
  hub = createMockHub({ player: { name: 'guest-1', guest: true } });
  await page.goto(`${base}${await hub.enter('sproto-fighter')}`); await ready(); await label('HUB GUEST');
  await page.reload(); await ready(); await label('HUB GUEST');
  assert.equal(await page.textContent('#sign-in'), 'Create account');
  assert.equal(await page.isVisible('#sign-in'), true);

  // Online: the search says who can win the title, and a win names it once, from whichever seat.
  const search = async note => {
    await page.selectOption('#mode', 'online');
    await page.click('#start-fight');
    await page.waitForFunction(() => /Finding an opponent/.test(document.getElementById('overlay-title').textContent), null, { timeout: 30000 });
    assert.match(await page.textContent('#overlay-copy'), note);
  };
  const play = async seat => {
    const before = joined;
    for (let i = 0; i < 100 && joined === before; i++) await page.waitForTimeout(100);
    await page.waitForTimeout(200);
    duel(2, { seat, fighters: ['highsproto', 'bront'], stage: 'ranch', names: ['QA', 'Rival'], wager: null });
    await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 0, null, { timeout: 120000 });
  };
  const toast = () => page.evaluate(() => { const t = document.getElementById('hub-toast'); return t.hidden ? null : t.textContent; });
  const outcome = winnerSeat => duel(6, { status: 'settled', winnerSeat, reason: 'forfeit', wager: false });
  await search(/A guest earns no title/);
  const player = async name => {
    hub = createMockHub({ player: { name } });
    await page.goto(`${base}${await hub.enter('sproto-fighter')}`); await page.reload();
    await ready(); await label(`SIGNED IN / ${name}`);
  };
  const named = () => page.waitForFunction(() => /You earned Duelist/.test(document.getElementById('hub-toast').textContent), null, { timeout: 15000 });
  await player('mika');
  await search(/first win over another signed-in player earns the title Duelist/); await play(1);
  const asks = hub.calls('inventory.get').length;
  outcome(0);
  await page.waitForFunction(() => /You lose/.test(document.getElementById('overlay-title').textContent));
  await page.waitForTimeout(2600);
  assert.equal(hub.calls('inventory.get').length, asks, 'a loss asks for nothing');
  await page.click('#overlay-select');
  await search(/Duelist/); await play(1);
  outcome(1); hub.player().give('fighter_duelist_title');
  await page.waitForFunction(() => /You win/.test(document.getElementById('overlay-title').textContent));
  await named();
  await page.click('#overlay-select');
  await page.reload(); await ready(); await label('SIGNED IN / mika');
  await search(/^(?!.*Duelist)/); await play(0);
  outcome(0);
  await page.waitForTimeout(7000);
  assert.doesNotMatch(await toast() ?? '', /Duelist/, 'named once');
  // The verdict never reaches this page: the player leaves first, or the connection is lost. The hub settles it all the same.
  await player('remi'); await search(/Duelist/); await play(0);
  await page.evaluate(() => window.__qa.ko());
  await page.waitForFunction(() => /Waiting for the hub/.test(document.getElementById('overlay-copy').textContent));
  assert.equal(await page.isDisabled('#start'), true, 'no rematch before the verdict: it would leave the match');
  // For half a second after the result has come, nothing is pressed.
  await page.waitForTimeout(650);
  // Main menu asks first: the match is not settled yet.
  page.once('dialog', question => question.accept());
  await page.click('#overlay-select'); hub.player().give('fighter_duelist_title');
  await named();
  await player('sam'); await search(/Duelist/); await play(0);
  rejoin = false; await socket.close();
  await page.waitForFunction(() => !document.getElementById('overlay').hidden, null, { timeout: 15000 });
  hub.player().give('fighter_duelist_title');
  await named();
  // A browser that keeps no sessionStorage: the visit is in the page alone, and the online search finds it there.
  hub = createMockHub({ player: { name: 'nia' } });
  const strict = await context.newPage();
  strict.on('pageerror', e => errors.push(e.message));
  await strict.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Storage is blocked', 'SecurityError'); } }));
  await strict.goto(`${base}${await hub.enter('sproto-fighter')}`);
  await strict.waitForFunction(() => /SIGNED IN . nia/.test(document.getElementById('hub-label').textContent) && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  await strict.selectOption('#mode', 'online');
  await strict.click('#start-fight');
  const searching = await strict.waitForFunction(() => { const title = document.getElementById('overlay-title').textContent; return /Finding an opponent|unavailable/.test(title) && title; }, null, { timeout: 30000 });
  assert.equal(await searching.jsonValue(), 'Finding an opponent…');
  await strict.close();
  assert.deepEqual(errors, []);
  console.log('Hub account: Sign in and back, the import question, the items, the end of a session, the title for an online win, and a visit without storage, in the real page.');
} finally {
  await browser?.close();
  await server.close();
}
process.exit(0);
