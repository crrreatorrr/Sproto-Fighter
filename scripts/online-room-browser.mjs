// The player's online record and Play a friend, in real pages against a stand-in hub (scripts/lib/duel-hub-pages.mjs):
// one whole room duel with two pages, the ways a room goes wrong, mouse, touch, keyboard and controller, and every new
// screen at five sizes. ROOM_SHOTS=<folder> keeps the pictures.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { duelHub } = await import('./lib/duel-hub-pages.mjs');
const only = process.argv[2];
const PHONES = [[320, 568], [568, 320], [667, 375], [390, 844]];
const LONG = 'WWWWWWWWWWWWWWWWWWWWWWWW';

/** Runs in the page: what is wrong with the screen as it stands, for a finger or a mouse. */
function look() {
  const found = [], wide = innerWidth, tall = innerHeight;
  const scope = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#overlay:not([hidden])') ?? document.getElementById('app');
  const name = el => `${el.id || el.dataset.part || el.className || el.tagName} "${(el.textContent || '').trim().slice(0, 24)}"`;
  const outer = scope.getBoundingClientRect(), before = scope.scrollTop;
  if (scope.matches('dialog') && (outer.left < -.5 || outer.top < -.5 || outer.right > wide + .5 || outer.bottom > tall + .5)) found.push(`the dialog leaves the screen: ${[outer.left, outer.top, outer.right, outer.bottom].map(Math.round)}`);
  if (scope.matches('dialog') && scope.scrollWidth > scope.clientWidth + 1) found.push('the dialog scrolls sideways');
  const scrolls = el => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return true; return false; };
  // The fighter select and the result screen have checks of their own: here only what this feature adds to them.
  const mine = scope.matches('dialog') ? 'button, input' : '#duel-record, #mode, #start-fight, #overlay-fighter, #start, #overlay-select';
  for (const el of scope.querySelectorAll(mine)) {
    if (!el.getClientRects().length || el.closest('[hidden]')) continue;
    if (scrolls(el)) el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    if (r.height < 43.5 && (matchMedia('(pointer: coarse)').matches || !['mode', 'overlay-select'].includes(el.id))) found.push(`${name(el)} is ${Math.round(r.height)}px tall`);
    if (el.matches('button') && el.scrollWidth > el.clientWidth + 2) found.push(`${name(el)} cuts its label off`);
    if (r.left < -1 || r.top < -1 || r.right > wide + 1 || r.bottom > tall + 1) found.push(`${name(el)} is off the screen: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    const top = document.elementFromPoint(x, y);
    if (!el.disabled && top && !el.contains(top) && !top.contains(el)) found.push(`${name(el)} lies under ${name(top)}`);
  }
  if (scope.matches('dialog')) for (const el of scope.querySelectorAll('p, h2, span, strong, em, label')) {
    if (!el.textContent.trim() || !el.getClientRects().length) continue;
    const r = el.getBoundingClientRect();
    if (r.left < outer.left - 1 || r.right > outer.right + 1 || el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline') found.push(`${name(el)} runs out of the dialog`);
    if (parseFloat(getComputedStyle(el).fontSize) < 12) found.push(`${name(el)} is too small to read`);
  }
  // As the player had it: what has the focus is in sight again.
  scope.scrollTop = before;
  return found;
}

const qa = await duelHub(chromium);
const problems = [];
let hub = qa.state.hub;
const part = name => `#friend-dialog [data-part=${name}]`;
const text = (page, selector) => page.evaluate(s => document.querySelector(s)?.textContent ?? null, selector);
const seen = (page, selector) => page.waitForFunction(s => { const el = document.querySelector(s); return !!el && !el.closest('[hidden]') && el.getClientRects().length > 0; }, selector, { timeout: 30000 });
const says = (page, selector, pattern, timeout = 30000) => page.waitForFunction(([s, source]) => new RegExp(source).test(document.querySelector(s)?.textContent ?? ''), [selector, pattern.source], { timeout })
  .catch(async () => assert.match(String(await text(page, selector)), pattern));
/** Longer than the half second in which a new screen ignores presses. */
const settle = page => page.waitForTimeout(650);
const warns = page => page.evaluate(() => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; });
async function check(page, screen, sizes = null) {
  for (const [width, height] of sizes ?? [null].map(() => { const { width, height } = page.viewportSize(); return [width, height]; })) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    for (const problem of await page.evaluate(look)) problems.push(`${width}x${height} ${screen}: ${problem}`);
    if (process.env.ROOM_SHOTS) await page.screenshot({ path: `${process.env.ROOM_SHOTS}/${width}x${height}-${screen}.png` });
  }
}
/** One after the other: the pages of a check share one host. */
let last = Promise.resolve();
const turn = run => (last = last.catch(() => {}).then(run));
/** To the dialog, by the menu's own way. */
async function friends(player, press = 'click') {
  const { page } = player;
  await page.waitForSelector('#mode option[value=online-friend]', { state: 'attached', timeout: 30000 });
  await page.selectOption('#mode', 'online-friend');
  await page[press]('#start-fight');
  await seen(page, part('create'));
  await settle(page);
}
async function create(player, press = 'click') {
  await player.page[press](part('create'));
  await seen(player.page, part('code'));
  await says(player.page, part('status'), /Send this code/);
  await settle(player.page);
  return text(player.page, part('code'));
}
async function join(player, code, press = 'click') {
  await player.page.fill('#friend-code', code);
  await player.page[press](part('join'));
  await seen(player.page, part('ready'));
  await says(player.page, part('status'), /is here/);
  await settle(player.page);
}
const sentBy = (id, op) => hub.sent.filter(message => message.user === id && message.op === op).map(message => message.body);
const joinCalls = id => hub.calls.filter(call => call.user === id && call.id === 'fighter.room_join' && call.body.code).length;
const roomOf = id => [...hub.matches.values()].filter(match => match.room && match.players[0] === id).at(-1);

/** Ten duels and more of `one`, with the longest name an account can have, and one whose account is gone. */
const manyDuels = one => { const reasons = ['verified', 'forfeit', 'time_up', 'draw']; return Array.from({ length: 21 }, (_, i) => ({ players: [one, 'bea'], names: [one, i === 1 ? '' : i % 3 ? 'bea' : LONG], fighters: ['rivet', 'vaudream'], winner: reasons[i % 4] === 'draw' ? null : i % 2, reason: reasons[i % 4], mode: ['quick', 'room', 'wager'][i % 3], seconds: 20 + i * 13, at: Date.now() - i * 7e6 })); };
/** Runs in the page before the game: a controller whose pressed button is `window.__pad`. */
const PAD = () => { navigator.getGamepads = () => [{ id: 'QA pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === window.__pad, touched: false, value: i === window.__pad ? 1 : 0 })) }]; };
const BUTTON = { yes: 0, back: 1, start: 9, up: 12, down: 13, left: 14, right: 15 };
const KEY = { yes: 'Enter', back: 'Escape', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
/** A player who uses only `by`: touch, keys or pad. The last two go from control to control, and the one they press must be in sight. */
function steer({ page }, by) {
  const push = async (...names) => { for (const name of names) if (by === 'keys') await page.keyboard.press(KEY[name]); else for (const down of [BUTTON[name], null]) await page.evaluate(b => new Promise(done => { window.__pad = b; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 20))); }), down); };
  const at = selector => page.evaluate(s => !!document.activeElement?.matches(s), selector);
  const go = async (selector, ...ways) => {
    for (const way of ways) for (let i = 0; i < 60 && !(await at(selector)); i++) await push(way);
    const seen = await page.evaluate(() => { const el = document.activeElement, r = el.getBoundingClientRect(), top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return [el.id || el.dataset.part || el.className || el.tagName, r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1 && !!top && el.contains(top)]; });
    assert.ok(await at(selector), `${by} reaches ${selector}, not ${seen[0]}`);
    assert.ok(seen[1], `${by}: ${selector} is in sight`);
  };
  /** The letters of the code by rows and columns, for a player without a keyboard. */
  const spell = async code => {
    for (const [i, letter] of [...code].entries()) {
      const where = () => page.evaluate(letter => { const keys = [...document.querySelectorAll('.friend-keys button')], top = keys[0].getBoundingClientRect().top; return [keys.indexOf(document.activeElement), keys.findIndex(key => key.textContent === letter), keys.filter(key => Math.abs(key.getBoundingClientRect().top - top) < 5).length]; }, letter);
      let steps = 0;
      for (let [from, to, columns] = await where(); from !== to; [from, to, columns] = await where()) {
        assert.ok(from >= 0 && steps++ < 40, `${by} reaches ${letter}`);
        await push(from - to >= columns ? 'up' : to - from >= columns ? 'down' : from > to ? 'left' : 'right');
      }
      await push('yes');
      assert.equal(await page.inputValue('#friend-code'), code.slice(0, i + 1));
    }
  };
  return { push, go, spell, press: async (selector, ...ways) => { if (by === 'touch') { await page.tap(selector); return; } await go(selector, ...ways); await push('yes'); } };
}

const checks = {
  async 'an older hub keeps the old menu'() {
    hub = qa.state.newHub({ rooms: false, records: false });
    const ada = await qa.open('ada'), { page } = ada;
    // The page has asked for both, and been told that there is no such call.
    for (let i = 0; i < 100 && hub.calls.length < 3; i++) await page.waitForTimeout(100);
    assert.deepEqual(hub.calls.map(call => call.id).sort(), ['fighter.record', 'fighter.room_create', 'fighter.room_join']);
    await page.waitForTimeout(500);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#mode option')].map(option => option.value)), ['cpu', 'tutorial', 'dummy', 'guard', 'training', 'versus', 'online', 'online-wager']);
    await page.selectOption('#mode', 'online');
    assert.equal(await page.isVisible('#duel-record'), false);
    assert.equal(await text(page, '#start-fight'), 'START FIGHT');
    assert.deepEqual(ada.errors, []);
    await ada.close();
    // A hub with the record and without rooms offers only what it has.
    hub = qa.state.newHub({ rooms: false });
    const bea = await qa.open('bea');
    await bea.page.selectOption('#mode', 'online');
    await says(bea.page, '#duel-record', /No online duels yet/);
    await bea.page.waitForTimeout(500);
    assert.equal(await bea.page.locator('#mode option[value=online-friend]').count(), 0);
    await bea.close();
  },

  async 'a hub that answers late is asked again'() {
    hub = qa.state.newHub();
    hub.silent = true;
    const ada = await qa.open('ada'), { page } = ada;
    await page.waitForTimeout(1500);
    await page.selectOption('#mode', 'online');
    assert.equal(await page.isVisible('#duel-record'), false, 'not shown on a guess');
    assert.equal(await page.locator('#mode option[value=online-friend]').count(), 0);
    hub.silent = false;
    await seen(page, '#duel-record');
    await page.waitForSelector('#mode option[value=online-friend]', { state: 'attached', timeout: 30000 });
    assert.equal(hub.matches.size, 0, 'asking makes no room');
    await ada.close();
  },

  async 'the record'() {
    hub = qa.state.newHub();
    const touch = await qa.open('ada', { width: 390, height: 844, touch: true }), desk = await qa.open('ada');
    for (const { page } of [touch, desk]) {
      await page.waitForTimeout(500);
      assert.equal(await page.isVisible('#duel-record'), false, 'only the online choices show it');
      await page.selectOption('#mode', 'online');
      await says(page, '#duel-record', /^Your record: No online duels yet$/);
    }
    await check(touch.page, 'select-no-record', PHONES);
    await desk.page.click('#duel-record');
    await seen(desk.page, '#record-dialog');
    await check(desk.page, 'record-empty');
    await settle(desk.page);
    await desk.page.keyboard.press('Escape');
    hub.records = manyDuels('ada');
    for (const { page } of [touch, desk]) {
      await page.reload(); await page.waitForFunction(() => window.neonRelay);
      await page.selectOption('#mode', 'online');
      await says(page, '#duel-record', /^Your record: 5 wins, 11 losses, 5 draws$|^Your record: \d+ wins, \d+ losses, 5 draws$/);
      await settle(page);
    }
    await touch.page.tap('#duel-record'); await desk.page.click('#duel-record');
    for (const { page } of [touch, desk]) { await seen(page, '.record-list li'); assert.equal(await page.locator('.record-list li').count(), 10); }
    const lines = await desk.page.locator('.record-list li').allInnerTexts();
    assert.match(lines[1], /a deleted account/);
    assert.ok(lines.every(line => !/undefined|_|NaN/.test(line)), lines.join('\n'));
    await check(touch.page, 'record', PHONES); await check(desk.page, 'record');
    // Every line can be reached with the arrows.
    await settle(desk.page);
    for (let i = 0; i < 3; i++) await desk.page.keyboard.press('ArrowDown');
    assert.equal(await desk.page.evaluate(() => document.activeElement.parentElement.className), 'record-list');
    // The hub is gone: the numbers stay, and say so. A page that never had them says that, and not zero.
    hub.silent = true;
    await desk.page.reload(); await desk.page.waitForFunction(() => window.neonRelay);
    hub.silent = false;
    await desk.page.selectOption('#mode', 'online');
    await says(desk.page, '#duel-record', /wins/, 40000);
    hub.silent = true;
    await desk.page.waitForTimeout(15500);
    await desk.page.selectOption('#mode', 'cpu'); await desk.page.selectOption('#mode', 'online');
    await says(desk.page, '#duel-record', /wins.*\(not up to date\)/);
    await desk.page.click('#duel-record');
    await seen(desk.page, '#record-dialog [data-part=again]');
    assert.match(await text(desk.page, '#record-dialog [data-part=copy]'), /did not answer/);
    await check(desk.page, 'record-old');
    hub.silent = false;
    await settle(desk.page);
    await desk.page.click('#record-dialog [data-part=again]');
    await says(desk.page, '#record-dialog [data-part=copy]', /newest first/);
    assert.deepEqual([...touch.errors, ...desk.errors], []);
    await touch.close(); await desk.close();
  },

  async 'a failed first read never looks like zero wins'() {
    hub = qa.state.newHub();
    const real = hub.rpc.bind(hub);
    hub.rpc = (user, id, payload) => (id === 'fighter.record' ? { status: 200, body: { payload: JSON.stringify({ error: 'rate_limited' }) } } : real(user, id, payload));
    const ada = await qa.open('ada', { width: 390, height: 844, touch: true }), { page } = ada;
    await page.waitForTimeout(500);
    await page.selectOption('#mode', 'online');
    await says(page, '#duel-record', /^Your record could not be loaded\. Try again$/);
    await check(page, 'select-record-failed', PHONES);
    await page.tap('#duel-record');
    await seen(page, '#record-dialog');
    await says(page, '#record-dialog h2', /^Record not loaded$/);
    assert.doesNotMatch(await text(page, '#record-dialog'), /0 wins|No online duels/);
    await check(page, 'record-failed', PHONES);
    await ada.close();
  },

  async 'every room screen at every size'() {
    hub = qa.state.newHub();
    // A phone's keyboard, which lies over the page: `__seen` is the part of the screen that is left.
    const script = () => { const view = new EventTarget(); Object.defineProperties(view, { height: { get: () => window.__seen?.height ?? innerHeight }, offsetTop: { get: () => window.__seen?.top ?? 0 }, width: { get: () => innerWidth } }); Object.defineProperty(window, 'visualViewport', { value: view }); };
    const ada = await qa.open('ada', { width: 390, height: 844, touch: true, script, recruits: qa.fighters }), bea = await qa.open('bea', { name: LONG });
    const { page } = ada;
    await page.waitForSelector('#mode option[value=online-friend]', { state: 'attached' });
    await page.selectOption('#mode', 'online-friend');
    await says(page, '#start-fight', /^PLAY A FRIEND$/);
    await check(page, 'select-friend', PHONES);
    await friends(ada, 'tap');
    await check(page, 'home', PHONES);
    // The field stays in sight with the keyboard open, and so does the word on a wrong code.
    for (const [width, height, height2, top] of [[320, 568, 300, 0], [568, 320, 118, 40], [568, 320, 96, 0], [667, 375, 110, 0], [390, 844, 480, 0]]) {
      await page.setViewportSize({ width, height });
      await page.tap('#friend-code');
      await page.evaluate(([height, top]) => { window.__seen = { height, top }; visualViewport.dispatchEvent(new Event('resize')); }, [height2, top]);
      await page.waitForTimeout(150);
      assert.ok(await page.evaluate(() => { const [field, join] = ['#friend-code', '[data-part=join]'].map(s => { const r = document.querySelector(`#friend-dialog ${s}`).getBoundingClientRect(); return (r.top + r.bottom) / 2; }); return Math.abs(field - join) < 1; }), `${width}x${height}: Join stands level with the field`);
      const covered = () => page.evaluate(() => ['#friend-code', '[data-part=join]'].map(s => document.querySelector(`#friend-dialog ${s}`).getBoundingClientRect()).filter(r => r.top < visualViewport.offsetTop - .5 || r.bottom > visualViewport.offsetTop + visualViewport.height + .5 || r.right > innerWidth).length);
      assert.equal(await covered(), 0, `${width}x${height}: the field and Join with the keyboard open`);
      if (process.env.ROOM_SHOTS) await page.screenshot({ path: `${process.env.ROOM_SHOTS}/${width}x${height}-typing.png` });
      await page.keyboard.type('ab');
      await page.keyboard.press('Enter');
      await says(page, part('status'), /This one has 2/);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'friend-code');
      assert.equal(await covered(), 0, `${width}x${height}: the same with a notice`);
      const notice = await page.evaluate(() => { const r = document.querySelector('#friend-status').getBoundingClientRect(); return r.height > 0 && r.top >= visualViewport.offsetTop && r.bottom <= visualViewport.offsetTop + visualViewport.height; });
      assert.ok(notice, `${width}x${height}: the notice can be read above the keyboard`);
      if (process.env.ROOM_SHOTS) await page.screenshot({ path: `${process.env.ROOM_SHOTS}/${width}x${height}-typing-notice.png` });
      await page.fill('#friend-code', '');
      await page.evaluate(() => { window.__seen = undefined; document.activeElement.blur(); visualViewport.dispatchEvent(new Event('resize')); });
    }
    await page.fill('#friend-code', 'ZZZZZZ'); await page.tap(part('join'));
    await says(page, part('status'), /No room has this code/);
    await check(page, 'home-notice', PHONES);
    await settle(page);
    const code = await create(ada, 'tap');
    assert.match(code, /^[2-9A-HJ-NP-Z]{6}$/);
    await check(page, 'room-waiting', PHONES);
    for (const [width, height] of PHONES) { await page.setViewportSize({ width, height }); await page.waitForTimeout(150); assert.equal(await page.evaluate(() => { const d = document.getElementById('friend-dialog'); return d.scrollHeight - d.clientHeight; }), 0, `${width}x${height}: the room with its code fits without scrolling`); }
    await friends(bea);
    await join(bea, code);
    await says(page, part('status'), /^W+ is here\. Press Ready/);
    await check(page, 'room-friend', PHONES); await check(bea.page, 'room-friend');
    await settle(page);
    await page.tap(part('change'));
    await seen(page, '.friend-fighter');
    await check(page, 'room-fighters', PHONES);
    await settle(page);
    await page.locator('.friend-fighter[data-fighter=bront]').tap();
    await seen(page, part('ready')); await settle(page);
    await page.tap(part('ready'));
    await says(page, part('status'), /^You are ready/);
    await check(page, 'room-ready', PHONES);
    bea.offline = true; await bea.drop();
    await says(page, part('status'), /^You are ready\. W+ is not in the room now/);
    await check(page, 'room-ready-alone', PHONES);
    await says(bea.page, part('status'), /connection was lost/);
    await check(bea.page, 'room-lost');
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
    const desk = await qa.open('cyd', { recruits: qa.fighters });
    await desk.page.waitForSelector('#mode option[value=online-friend]', { state: 'attached' });
    await desk.page.selectOption('#mode', 'online-friend');
    await check(desk.page, 'select-friend');
    await friends(desk); await check(desk.page, 'home');
    await create(desk); await check(desk.page, 'room-waiting');
    await desk.page.click(part('change')); await seen(desk.page, '.friend-fighter'); await check(desk.page, 'room-fighters');
    await desk.close();
  },

  async 'a whole duel with two pages'() {
    hub = qa.state.newHub();
    // Long waits are kept, so that the check can end one without waiting for it.
    const script = () => { const real = window.setTimeout; window.__waits = []; window.setTimeout = (run, ms, ...rest) => { if (ms >= 25000) window.__waits.push({ ms, run }); return real(run, ms, ...rest); }; };
    const ada = await qa.open('ada', { query: '?autoplay', script, recruits: ['bront', 'zephyr'] }), bea = await qa.open('bea', { query: '?autoplay', width: 390, height: 844, touch: true, script });
    await friends(ada);
    const code = await create(ada);
    // Copy.
    await ada.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: qa.base.slice(0, -1) });
    await ada.page.click(part('copy'));
    await says(ada.page, part('copy'), /^Copied$/);
    assert.equal(await ada.page.evaluate(() => navigator.clipboard.readText()), code);
    // The creator reloads: the same room with the same code.
    await ada.page.reload(); await ada.page.waitForFunction(() => window.neonRelay);
    await says(ada.page, part('status'), /Send this code/);
    assert.equal(await text(ada.page, part('code')), code);
    assert.equal(hub.matches.size, 1);
    await settle(ada.page);
    await friends(bea, 'tap');
    await join(bea, ` ${code.slice(0, 3).toLowerCase()} - ${code.slice(3).toLowerCase()}`, 'tap');
    await says(ada.page, part('status'), /^bea is here/);
    assert.equal(sentBy('ada', qa.OP.HELLO).length + sentBy('bea', qa.OP.HELLO).length, 0, 'nobody is ready before Ready');
    const room = roomOf('ada');

    // The host changes the fighter and is ready. A lost connection comes back, and stays ready without a press.
    await ada.page.click(part('change')); await settle(ada.page);
    await ada.page.click('.friend-fighter[data-fighter=bront]');
    await says(ada.page, part('you'), /^You fight as/); await settle(ada.page);
    assert.equal(await warns(ada.page), false, 'no browser question in a room');
    await ada.page.click(part('ready'));
    await says(ada.page, part('status'), /^You are ready/);
    assert.equal(await ada.page.isVisible(part('change')), false, 'the fight can start with this fighter now');
    await ada.drop();
    await says(bea.page, part('status'), /ada is not in the room/);
    await says(ada.page, part('status'), /^You are ready\. The fight starts/);
    assert.equal(sentBy('ada', qa.OP.HELLO).length, 2, 'ready is said again after the lost connection');
    assert.equal(room.phase, 'joining');

    // The friend was ready and reloads: back in the same room, and asked for Ready again.
    ada.offline = true; await ada.drop();
    await says(bea.page, part('status'), /not in the room now/);
    await settle(bea.page);
    await bea.page.tap(part('ready'));
    await says(bea.page, part('status'), /^You are ready\. ada is not in the room now/);
    await bea.page.reload(); await bea.page.waitForFunction(() => window.neonRelay);
    await seen(bea.page, part('ready'));
    ada.offline = false;
    await says(bea.page, part('status'), /^ada is here\. Press Ready/);
    await says(ada.page, part('status'), /^You are ready\. The fight starts/);
    assert.equal(joinCalls('bea'), 1, 'the way back is the match id: the code has ended');
    assert.equal(room.hello.has('bea'), false);
    await settle(bea.page);

    // A double tap on Ready starts the fight and presses nothing after it.
    const box = await bea.page.locator(part('ready')).boundingBox();
    for (let i = 0; i < 2; i++) { await bea.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await bea.page.waitForTimeout(90); }
    for (const { page } of [ada, bea]) {
      await page.waitForFunction(() => !document.getElementById('friend-dialog').open && !document.getElementById('fight-view').hidden, null, { timeout: 30000 });
      assert.equal(await page.evaluate(() => sessionStorage.getItem('hub:sproto-fighter:room')), null, 'the note has done its work');
    }
    assert.equal(room.phase, 'playing');
    for (const { page } of [ada, bea]) await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 60, null, { timeout: 120000 });
    assert.deepEqual([await warns(ada.page), await warns(bea.page)], [true, true], 'the browser asks before a live fight is closed');
    if (process.env.ROOM_SHOTS) for (const [name, { page }] of Object.entries({ ada, bea })) await page.screenshot({ path: `${process.env.ROOM_SHOTS}/fight-${name}.png` });
    for (const { page } of [ada, bea]) await page.waitForFunction(() => !document.getElementById('overlay').hidden && /You win|You lose|Double/.test(document.getElementById('overlay-title').textContent) && !/Waiting/.test(document.getElementById('overlay-copy').textContent), null, { timeout: 240000 });
    const titles = [await text(ada.page, '#overlay-title'), await text(bea.page, '#overlay-title')];
    assert.ok(titles.join() === 'Double knockout.,Double knockout.' || titles.filter(title => title === 'You win.').length === 1 && titles.filter(title => title === 'You lose.').length === 1, titles.join(' | '));
    assert.deepEqual([await warns(ada.page), await warns(bea.page)], [false, false], 'and not after it');
    assert.equal(room.outcome.reason === 'verified' || room.outcome.reason === 'draw', true, JSON.stringify(room.outcome));
    assert.deepEqual(hub.records.map(row => [row.mode, row.players, row.fighters[0]]), [['room', ['ada', 'bea'], 'bront']]);
    console.log(`  room duel: ${titles.join(' / ')} ${room.outcome.reason}, ${hub.records[0].seconds} s, link ${sentBy('ada', qa.OP.RELAY).length ? 'relay' : 'direct'}`);

    // Another fighter, then Rematch, which waits two minutes for the friend.
    await check(bea.page, 'result', PHONES); await check(ada.page, 'result');
    await bea.page.setViewportSize({ width: 390, height: 844 });
    await settle(ada.page);
    await ada.page.click('#overlay-fighter'); await settle(ada.page);
    await ada.page.click('.friend-fighter[data-fighter=zephyr]');
    await ada.page.waitForFunction(() => !document.getElementById('friend-dialog').open);
    assert.equal(await ada.page.evaluate(() => document.activeElement.id), 'overlay-fighter');
    await settle(ada.page);
    await ada.page.click('#start');
    await says(ada.page, '#overlay-title', /^Rematch requested$/);
    assert.deepEqual(await ada.page.evaluate(() => window.__waits.map(wait => wait.ms).filter(ms => ms === 30000 && false || ms === 120000)), [120000]);
    await settle(bea.page);
    await bea.page.tap('#start');
    for (const { page } of [ada, bea]) await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 0 && window.neonRelay.snapshot().frame < 2000, null, { timeout: 120000 });
    const tag = room.id.split('.')[0];
    assert.deepEqual(hub.tickets.map(ticket => [ticket.user, ticket.properties.rematch, ticket.properties.wager]), [['ada', tag, '0'], ['bea', tag, '0']]);
    assert.equal(sentBy('ada', qa.OP.HELLO).at(-1).fighter, 'zephyr');
    // Leave it: the game asks, and the browser does not ask once more.
    const asked = [];
    ada.page.on('dialog', dialog => { asked.push([dialog.type(), dialog.message()]); void dialog.accept(); });
    await ada.page.click('#back-select');
    await seen(ada.page, '#selection-view');
    assert.deepEqual(asked, [['confirm', 'Leave this online match? Leaving forfeits it.']]);
    assert.equal(await warns(ada.page), false);
    await says(bea.page, '#overlay-copy', /forfeited/, 60000);
    // Nobody answers the next one: after the two minutes the way leads to a new room.
    await settle(bea.page);
    await bea.page.tap('#start');
    await says(bea.page, '#overlay-title', /^Rematch requested$/);
    await bea.page.evaluate(() => window.__waits.filter(wait => wait.ms === 120000).at(-1).run());
    await says(bea.page, '#overlay-title', /^No rematch$/);
    await settle(bea.page);
    await bea.page.tap('#start');
    await seen(bea.page, part('create'));
    // The menu that was left open shows the fight that was left as well, once the hub has decided it.
    await says(ada.page, '#duel-record', { 'You win.': /^Your record: 1 win, 1 loss$/, 'You lose.': /^Your record: 0 wins, 2 losses$/ }[titles[0]] ?? /^Your record: 0 wins, 1 loss, 1 draw$/, 40000);
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'a room that ends says why'() {
    hub = qa.state.newHub();
    const ada = await qa.open('ada'), bea = await qa.open('bea');
    await friends(ada); await friends(bea);
    // Nobody comes for ten minutes.
    await create(ada);
    hub.run(601);
    await says(ada.page, part('status'), /Nobody used the code within 10 minutes/);
    await seen(ada.page, part('create'));
    // The page is away for more than two minutes: the room is closed when it comes back.
    await settle(ada.page);
    const code = await create(ada);
    ada.offline = true; await ada.drop();
    await says(ada.page, part('status'), /connection was lost/);
    hub.run(125);
    ada.offline = false;
    await says(ada.page, part('status'), /This room is over/);
    await bea.page.fill('#friend-code', code); await bea.page.click(part('join'));
    await says(bea.page, part('status'), /No room has this code/);
    // Shorter than that, the room and its code live on.
    await settle(ada.page);
    const again = await create(ada);
    ada.offline = true; await ada.drop();
    hub.run(60);
    ada.offline = false;
    await says(ada.page, part('status'), /Send this code/);
    // Both there, not ready in two minutes.
    await settle(bea.page);
    await join(bea, again);
    hub.run(121);
    for (const { page } of [ada, bea]) await says(page, part('status'), /not both ready within 2 minutes/);
    // A restart of the hub.
    await settle(ada.page);
    await create(ada);
    hub.maintenance = Date.now() + 170000;
    await says(ada.page, part('status'), /about to restart/);
    await settle(ada.page);
    await ada.page.click(part('create'));
    await says(ada.page, part('status'), /about to restart.*in about 3 minutes/);
    hub.maintenance = null;
    // A fighter the hub does not accept from this account.
    await settle(ada.page);
    const locked = await create(ada);
    await join(bea, locked);
    hub.setup.locked = user => user === 'bea';
    await ada.page.click(part('ready')); await bea.page.click(part('ready'));
    await says(ada.page, part('status'), /^Your friend’s fighter is not unlocked/);
    await says(bea.page, part('status'), /^Your fighter is not unlocked/);
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'what happened while a page was away'() {
    hub = qa.state.newHub();
    const ada = await qa.open('ada', { width: 390, height: 844, touch: true }), bea = await qa.open('bea');
    const shown = (page, name) => page.evaluate(s => !document.querySelector(s).closest('[hidden]'), part(name));
    const away = async (player, gone) => { player.offline = gone; if (gone) { await player.drop(); await says(player.page, part('status'), /connection was lost/); } };
    /** Joins with nobody else in the room. */
    const alone = async (page, code) => { await page.fill('#friend-code', code); await page.click(part('join')); await seen(page, part('ready')); await says(page, part('status'), /^Your friend is not in the room now\. After a lost connection they come back by themselves\. If they left/); await settle(page); };
    await friends(ada, 'tap'); await friends(bea);

    // The host looks for the friend's chat in another app. Nobody came: the code still stands, and goes on doing so.
    const code = await create(ada, 'tap');
    await away(ada, true); await away(ada, false);
    await says(ada.page, part('status'), /^Send this code/);
    for (let i = 0; i < 60 && !joinCalls('ada'); i++) await ada.page.waitForTimeout(100);
    assert.equal(joinCalls('ada') > 0, true, 'the host asks what became of the code');
    await ada.page.waitForTimeout(300);
    assert.equal(await text(ada.page, part('code')), code);
    assert.match(await text(ada.page, part('time')), /^The code works for \d+:\d\d more/);

    // The friend comes in and goes again meanwhile. The host is not left with a code that has ended.
    await away(ada, true);
    await alone(bea.page, code);
    await bea.page.click(part('leave')); await seen(bea.page, part('create')); await settle(bea.page);
    await away(ada, false);
    await says(ada.page, part('status'), /^Your friend came in while you were away, and has used up the code\. They are not in the room now\. .*make a new one\.$/);
    assert.equal(await shown(ada.page, 'share'), false, 'a code that has ended is not offered');
    assert.match(await text(ada.page, part('time')), /^The room closes in \d:\d\d or sooner/);
    await settle(ada.page);
    await check(ada.page, 'room-missed', PHONES);
    hub.run(121);
    await says(ada.page, part('status'), /not both ready within 2 minutes/);

    // The friend waits in the room when the host comes back, and has done so for a while.
    await settle(ada.page);
    const second = await create(ada, 'tap');
    await away(ada, true);
    await alone(bea.page, second);
    assert.match(await text(bea.page, part('time')), /^The room closes in \d:\d\d, unless/, 'the friend knows when they came');
    hub.run(80);
    await away(ada, false);
    await says(ada.page, part('status'), /^bea is here/);
    assert.match(await text(ada.page, part('time')), /^The room closes in \d:\d\d or sooner, unless/);
    // The host's page is loaded anew, and the note keeps that. Then the host leaves, and the friend is not told to wait for nothing.
    await ada.page.reload(); await ada.page.waitForFunction(() => window.neonRelay);
    await says(ada.page, part('status'), /^bea is here/);
    assert.match(await text(ada.page, part('time')), /or sooner/);
    await settle(ada.page);
    await ada.page.tap(part('leave')); await seen(ada.page, part('create'));
    await says(bea.page, part('status'), /^ada is not in the room now\. After a lost connection they come back by themselves\. If they left, leave this room and make a new one\.$/);
    await check(bea.page, 'room-left');
    // The host makes a new room: the friend in the old one hears whose doing that was.
    await settle(ada.page);
    const third = await create(ada, 'tap');
    await says(bea.page, part('status'), /^Your friend closed this room by making a new one\. Ask them for the new code\.$/);

    // The friend's connection breaks between the join and its answer: the code has ended by then, the place has not.
    await settle(bea.page);
    bea.loseJoin = true;
    await join(bea, third);
    assert.equal(bea.loseJoin, false, 'the case this is about');
    assert.match(await text(bea.page, part('time')), /or sooner/);
    assert.match(await text(ada.page, part('time')), /^The room closes in \d:\d\d, unless/, 'the host saw the friend come');
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'the own code on a second device'() {
    hub = qa.state.newHub();
    const phone = await qa.open('ada', { width: 390, height: 844, touch: true }), desk = await qa.open('ada'), bea = await qa.open('bea');
    await friends(phone, 'tap'); await friends(desk); await friends(bea);
    const code = await create(phone, 'tap');
    hub.run(300);
    await desk.page.fill('#friend-code', code.toLowerCase()); await desk.page.click(part('join'));
    // The same room with its code, and no clock that promises more than this page knows.
    await says(desk.page, part('title'), /^Your room$/);
    await says(desk.page, part('status'), /^Send this code/);
    assert.equal(await text(desk.page, part('code')), code);
    assert.match(await text(desk.page, part('time')), /^The code works for \d+:\d\d or less, for one friend\.$/);
    await settle(desk.page);
    await check(desk.page, 'room-second-device');
    // The first page has not heard of it. Leaving there takes nothing from the second one.
    await phone.page.tap(part('leave')); await seen(phone.page, part('create'));
    await join(bea, code);
    await says(desk.page, part('status'), /^bea is here/);
    assert.match(await text(desk.page, part('time')), /^The room closes in \d:\d\d, unless/);
    await settle(desk.page);
    await desk.page.click(part('ready')); await bea.page.click(part('ready'));
    for (const { page } of [desk, bea]) await page.waitForFunction(() => !document.getElementById('friend-dialog').open && !document.getElementById('fight-view').hidden, null, { timeout: 30000 });
    assert.equal(roomOf('ada').phase, 'playing');
    assert.deepEqual([...phone.errors, ...desk.errors, ...bea.errors], []);
    await phone.close(); await desk.close(); await bea.close();
    // A hub that tells the first page: it lets go, and says where the room is.
    hub = qa.state.newHub({ tellsReplaced: true });
    const one = await qa.open('cyd'), two = await qa.open('cyd');
    await friends(one); await friends(two);
    const same = await create(one);
    await two.page.fill('#friend-code', same); await two.page.click(part('join'));
    await says(one.page, part('status'), /open in another tab or window/);
    await says(two.page, part('title'), /^Your room$/);
    await one.close(); await two.close();
  },

  async 'buttons that move are not pressed by mistake'() {
    hub = qa.state.newHub();
    // On its side a phone has Leave where Ready was, and Ready where Cancel was.
    const ada = await qa.open('ada', { width: 568, height: 320, touch: true }), bea = await qa.open('bea');
    await friends(ada, 'tap'); await friends(bea);
    const code = await create(ada, 'tap');
    // The friend arrives in the moment in which the creator presses.
    const pressed = ada.page.evaluate(selector => new Promise(done => { const wait = () => { const ready = document.querySelector(selector); if (ready.offsetParent === null) { requestAnimationFrame(wait); return; } ready.click(); done(true); }; wait(); }), part('ready'));
    await join(bea, code);
    await pressed;
    assert.match(await text(ada.page, part('status')), /Press Ready to fight/, 'a press in the moment of the change does not say Ready');
    // The friend is away for a moment, and the words about that take more lines. When they are back, the buttons move up under the finger.
    await ada.page.setViewportSize({ width: 320, height: 568 });
    bea.offline = true; await bea.drop();
    await says(ada.page, part('status'), /^bea is not in the room now/);
    await settle(ada.page);
    const under = ada.page.evaluate(selector => new Promise(done => {
      const r = document.querySelector(selector).getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2, status = document.getElementById('friend-status');
      const wait = () => { if (!/is here/.test(status.textContent)) { requestAnimationFrame(wait); return; } const found = document.elementFromPoint(x, y).closest('button'); found?.click(); done(found?.dataset.part); };
      wait();
    }), part('ready'));
    bea.offline = false;
    assert.equal(await under, 'leave', 'the case this is about');
    await settle(ada.page);
    assert.match(await text(ada.page, part('status')), /^bea is here/, 'a press in the moment of the move does not leave the room');
    await ada.page.setViewportSize({ width: 568, height: 320 });
    await settle(ada.page);
    // Two presses on one place: the first one is Ready, the second one finds Leave there.
    const twice = await ada.page.evaluate(selector => {
      const r = document.querySelector(selector).getBoundingClientRect(), x = (r.left + r.right) / 2, y = r.top + 8, under = [];
      for (let i = 0; i < 2; i++) { const found = document.elementFromPoint(x, y).closest('button'); under.push(found?.dataset.part); found?.click(); }
      return under;
    }, part('ready'));
    assert.deepEqual(twice, ['ready', 'leave'], 'the case this is about');
    await settle(ada.page);
    assert.match(await text(ada.page, part('status')), /^You are ready/);
    assert.equal(roomOf('ada').present.has('ada'), true);
    await ada.page.tap(part('leave'));
    await seen(ada.page, part('create'));
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'keyboard, double presses and Escape'() {
    hub = qa.state.newHub();
    const ada = await qa.open('ada', { recruits: qa.fighters }), { page } = ada, focus = () => page.evaluate(() => document.activeElement.dataset.part ?? document.activeElement.id);
    await page.waitForSelector('#mode option[value=online-friend]', { state: 'attached' });
    await page.selectOption('#mode', 'online-friend');
    // The record stands between the mode and the fight button for the arrows.
    await page.focus('#mode'); await page.keyboard.press('ArrowDown');
    assert.equal(await focus(), 'duel-record');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focus(), 'start-fight');
    // Twice on the fight button opens the dialog and presses nothing in it.
    await page.dblclick('#start-fight');
    await seen(page, part('create'));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    assert.equal(hub.matches.size, 0);
    await settle(page);
    // The letters that are the page's own arrows can be typed, and the arrows leave the field.
    await page.focus('#friend-code');
    await page.keyboard.type('wasd2n');
    assert.equal(await page.inputValue('#friend-code'), 'wasd2n');
    await page.keyboard.press('Enter');
    await says(page, part('status'), /No room has this code/);
    assert.deepEqual(hub.calls.filter(call => call.body.code).map(call => call.body.code), ['WASD2N']);
    await settle(page);
    await page.focus('#friend-code'); await page.keyboard.press('ArrowDown');
    assert.equal(await focus(), 'join');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focus(), 'create');
    // Two clicks make one room.
    await page.dblclick(part('create'));
    await says(page, part('status'), /Send this code/);
    assert.equal(hub.matches.size, 1);
    assert.equal(await focus(), 'copy');
    // Escape does not throw the room away: it goes to the button that does.
    await settle(page);
    await page.keyboard.press('Escape'); assert.equal(await focus(), 'leave');
    assert.equal(roomOf('ada').present.has('ada'), true);
    // On the page of fighters it is one step back, and the arrows go by rows.
    await page.click(part('change')); await seen(page, '.friend-fighter'); await settle(page);
    const at = () => page.evaluate(() => { const all = [...document.querySelectorAll('.friend-fighter')], top = all[0].getBoundingClientRect().top; return [all.indexOf(document.activeElement), all.filter(el => Math.abs(el.getBoundingClientRect().top - top) < 5).length]; });
    await page.locator('.friend-fighter').first().focus();
    const [, columns] = await at();
    await page.keyboard.press('ArrowDown'); assert.equal((await at())[0], columns);
    await page.keyboard.press('ArrowRight'); assert.equal((await at())[0], columns + 1);
    await page.keyboard.press('ArrowUp'); assert.equal((await at())[0], 1);
    await page.keyboard.press('Escape'); assert.equal(await focus(), 'change');
    await settle(page);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await seen(page, part('create'));
    for (let i = 0; i < 40 && roomOf('ada').present.size; i++) await page.waitForTimeout(50);
    assert.equal(roomOf('ada').present.size, 0, 'the page has left');
    await settle(page);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('friend-dialog').open);
    assert.equal(await page.isVisible('#selection-view'), true);
    assert.deepEqual(ada.errors, []);
    await ada.close();
  },

  async 'the whole way by touch, keys and a controller'() {
    for (const by of ['touch', 'keys', 'pad']) {
      // A hub of its own each time: one account makes five rooms a minute at most.
      hub = qa.state.newHub();
      const host = await qa.open('bea');
      await Promise.all([[568, 320], [320, 568], [1280, 720]].map(async ([width, height]) => {
        const id = `${by}${width}`;
        hub.records.push(...manyDuels(id));
        const one = await qa.open(id, { width, height, touch: by === 'touch' || width < 1000 && by === 'pad', recruits: qa.fighters, script: by === 'pad' ? PAD : undefined }), { page } = one, hand = steer(one, by), look = name => check(page, `${by}-${name}`);
        await page.waitForSelector('#mode option[value=online-friend]', { state: 'attached' });
        if (by === 'touch') await page.selectOption('#mode', 'online-friend');
        else { await hand.go('#mode', 'down'); for (let i = 0; i < 12 && await page.inputValue('#mode') !== 'online-friend'; i++) await hand.push('right'); }
        await says(page, '#duel-record', /wins/);
        await look('select');
        // The record: every line of it, and back.
        await hand.press('#duel-record', 'down');
        await seen(page, '.record-list li'); await settle(page);
        await look('record');
        if (by === 'touch') await page.tap('#record-dialog [data-part=close]'); else { await hand.go('.record-list li:last-child', 'down'); await hand.push('back'); }
        await page.waitForFunction(() => !document.getElementById('record-dialog').open);
        await settle(page);
        // A room of one's own, and out of it.
        await hand.press('#start-fight', 'down');
        await seen(page, part('create')); await settle(page);
        await look('home');
        await hand.press(part('create'), 'down', 'up');
        await says(page, part('status'), /Send this code/); await settle(page);
        await look('waiting');
        await hand.press(part('leave'), 'down');
        await seen(page, part('create')); await settle(page);
        // The friend's room, with another fighter, up to Ready.
        await turn(async () => {
          await friends(host);
          const code = await create(host);
          if (by === 'pad') { await hand.go('.friend-keys button', 'up'); await hand.spell(code); await settle(page); await hand.press(part('join'), 'down'); }
          else { if (by === 'touch') await page.tap('#friend-code'); else await hand.go('#friend-code', 'up'); await page.keyboard.type(code.toLowerCase()); if (by === 'touch') await page.tap(part('join')); else await hand.push('yes'); }
          await seen(page, part('ready')); await settle(page);
          await look('friend');
          await hand.press(part('change'), 'down');
          await seen(page, '.friend-fighter'); await settle(page);
          await look('fighters');
          const chosen = await text(page, '.friend-fighter[data-fighter=zephyr]');
          // The chosen one has the focus, and this one stands a few places before it.
          await hand.press('.friend-fighter[data-fighter=zephyr]', 'left');
          await says(page, part('you'), new RegExp(`^You fight as ${chosen}\\.`)); await settle(page);
          await hand.press(part('ready'), 'down', 'up');
          await says(page, part('status'), /^You are ready/); await settle(page);
          await look('ready');
          await hand.press(part('leave'), 'down');
          await seen(page, part('create')); await settle(page);
          await host.page.keyboard.press('Escape'); await host.page.keyboard.press('Enter');
          await seen(host.page, part('create')); await settle(host.page);
          await host.page.keyboard.press('Escape'); await settle(host.page);
        });
        await hand.press('#friend-dialog [data-part=close]', 'up', 'down');
        await page.waitForFunction(() => !document.getElementById('friend-dialog').open);
        assert.equal(await page.isVisible('#selection-view'), true);
        assert.deepEqual(one.errors, []);
        await one.close();
      }));
      assert.deepEqual(host.errors, []);
      await host.close();
    }
  },

  async 'a controller types the code'() {
    hub = qa.state.newHub();
    const ada = await qa.open('ada'), bea = await qa.open('bea', { script: PAD }), { page } = bea, { push: pad, spell } = steer(bea, 'pad');
    const focus = () => page.evaluate(() => document.activeElement.dataset.part ?? (document.activeElement.id || document.activeElement.textContent));
    await friends(ada);
    const code = await create(ada);
    await page.waitForSelector('#mode option[value=online-friend]', { state: 'attached' });
    await pad('back');
    await page.focus('#mode');
    for (let i = 0; i < 12 && await page.inputValue('#mode') !== 'online-friend'; i++) await pad('right');
    await pad('start', 'yes');
    await seen(page, part('create'));
    assert.equal(await focus(), 'create');
    await seen(page, '.friend-keys button');
    await check(page, 'home-controller');
    await settle(page);
    await pad('up');
    assert.equal(await focus(), 'Delete', 'up from Create is the end of the letters');
    await spell(code);
    assert.equal(await page.inputValue('#friend-code'), code);
    assert.equal(await focus(), 'join');
    await settle(page);
    await pad('yes');
    await seen(page, part('ready')); await settle(page);
    // B keeps the room and goes to the button that leaves it.
    await pad('back'); assert.equal(await focus(), 'leave');
    assert.equal(roomOf('ada').present.has('bea'), true);
    await pad('up'); assert.equal(await focus(), 'ready');
    await pad('yes');
    await says(page, part('status'), /^You are ready/);
    await ada.page.click(part('ready'));
    await page.waitForFunction(() => !document.getElementById('friend-dialog').open, null, { timeout: 30000 });
    assert.equal(roomOf('ada').phase, 'playing');
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },
};

let failed = 0;
try {
  for (const [name, run] of Object.entries(checks)) {
    if (only && !name.includes(only)) continue;
    const before = problems.length;
    let fault = null;
    try { await run(); } catch (error) { fault = error.stack; }
    const found = [...problems.slice(before), ...(fault ? [fault] : [])];
    if (found.length) { failed++; console.error(`FAIL: ${name}\n${found.join('\n')}`); } else console.log(`PASS: ${name}`);
  }
} finally { await qa.close(); }
process.exit(failed ? 1 : 0);
