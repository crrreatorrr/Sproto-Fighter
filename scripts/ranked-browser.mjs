// Ranked duels in real pages of the game, against the stand-in hub: the entry, the dialog with the rating and the list, two
// pages in one duel, and every end without a result, by mouse, touch, keys and controller.
// Usage: node scripts/ranked-browser.mjs [part of a check's name]. QA_PORT sets the port, RANKED_SHOTS=folder keeps pictures.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { duelHub } = await import('./lib/duel-hub-pages.mjs');
const { look, text, seen, says, settle, PAD, steer } = await import('./lib/duel-page-steps.mjs');
const only = process.argv[2];
const SIZES = [[320, 568], [568, 320], [1280, 720]];
const LONG = 'WWWWWWWWWWWWWWWWWWWWWWWW';
const part = name => `#ranked-dialog [data-part=${name}]`;

const qa = await duelHub(chromium, { ranked: true });
const problems = [];
let hub = qa.state.hub;
async function check(page, screen, sizes = null) {
  const now = page.viewportSize();
  for (const [width, height] of sizes ?? [[now.width, now.height]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    for (const problem of await page.evaluate(look)) problems.push(`${width}x${height} ${screen}: ${problem}`);
    if (process.env.RANKED_SHOTS) await page.screenshot({ path: `${process.env.RANKED_SHOTS}/${width}x${height}-${screen}.png` });
  }
  await page.setViewportSize(now);
}
const options = page => page.evaluate(() => [...document.querySelectorAll('#mode option')].map(option => option.value));
const entry = page => page.waitForSelector('#mode option[value=online-ranked]', { state: 'attached', timeout: 30000 });
const overlay = (page, title, timeout) => says(page, '#overlay-title', title, timeout);
/** To the dialog, by the menu's own way. */
async function openRanked({ page }) {
  await entry(page);
  await page.selectOption('#mode', 'online-ranked');
  await page.click('#start-fight');
  await seen(page, part('title'));
  await settle(page);
}
async function search(player) {
  await openRanked(player);
  await player.page.click(part('search'));
  await overlay(player.page, /^Finding a ranked opponent/);
  await settle(player.page);
}
const matchOf = id => [...hub.matches.values()].filter(match => match.players.includes(id)).at(-1);
/** The hub has started the duel of `id`. */
const running = async (id, page) => { for (let i = 0; i < 300 && matchOf(id)?.phase !== 'playing'; i++) await page.waitForTimeout(100); assert.equal(matchOf(id)?.phase, 'playing'); };
const fighting = page => page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 30, null, { timeout: 120000 });
/** Keeps the pictures of a fight from loading, from now on until the answer is called. */
async function holdArt({ context }) {
  let release;
  const free = new Promise(done => { release = done; });
  await context.route(url => /^\/(fighters|stages)\//.test(url.pathname), async route => { await free; await route.continue().catch(() => {}); });
  return release;
}
/** Runs in the page before the game: how long the card before the fight stays. */
const CARD = () => { const wait = window.setTimeout; window.__card = []; window.setTimeout = (run, ms, ...more) => { if (/versus\.skip/.test(String(run))) window.__card.push(ms); return wait(run, ms, ...more); }; };
const manyPlayers = () => { for (let i = 0; i < 60; i++) hub.ranking.rows.set(i === 4 ? LONG : `player${i}`, { rating: 1500 - 10 * i, duels: 30, opponents: 9 }); };

const checks = {
  async 'nothing new without ranked'() {
    const old = ['cpu', 'tutorial', 'dummy', 'guard', 'training', 'versus', 'online', 'online-friend', 'online-wager'];
    for (const [name, prepare] of [['an older hub', () => { hub = qa.state.newHub({ ranked: false }); }], ['switched off', () => { hub = qa.state.newHub(); hub.ranking.on = () => false; }]]) {
      prepare();
      const ada = await qa.open('ada');
      await ada.page.waitForSelector('#mode option[value=online-friend]', { state: 'attached', timeout: 30000 });
      for (let i = 0; i < 100 && !hub.calls.some(call => call.id === 'fighter.ranked_check'); i++) await ada.page.waitForTimeout(100);
      await ada.page.waitForTimeout(500);
      assert.deepEqual(await options(ada.page), old, name);
      assert.deepEqual(ada.errors, []);
      await ada.close();
    }
  },

  async 'a guest is told to make an account'() {
    hub = qa.state.newHub();
    hub.ranking.guests.add('gast');
    const gast = await qa.open('gast'), { page } = gast;
    await openRanked(gast);
    await says(page, part('notice'), /needs a hub account/);
    assert.equal(await text(page, part('sign-in')), 'Create account');
    assert.equal(await page.isVisible(part('search')), false);
    await check(page, 'guest', SIZES);
    // The game's own way out: to the hub's sign-in, and back to this address.
    await page.click(part('sign-in'));
    await page.waitForURL(/#signin=sproto-fighter&/);
    await gast.close();
  },

  async 'the rating and the list'() {
    hub = qa.state.newHub();
    manyPlayers();
    hub.ranking.rows.set('ada', { rating: 1016, duels: 3, opponents: 2 });
    const ada = await qa.open('ada'), { page } = ada;
    await openRanked(ada);
    assert.deepEqual((await options(page)).slice(-4), ['online', 'online-friend', 'online-ranked', 'online-wager']);
    await says(page, part('title'), /^Your rating: 1016$/);
    await says(page, part('duels'), /^3 rated duels so far\.$/);
    await says(page, part('way'), /You have 3 duels against 2 opponents/);
    await check(page, 'home', SIZES);
    await page.click(part('show-list'));
    await page.waitForSelector('.ranked-list li');
    assert.equal(await page.locator('.ranked-list li').count(), 50);
    await check(page, 'list', SIZES);
    // The list does not come: what was there stays, and there is a way to ask again.
    await settle(page);
    await page.click(part('close')); await settle(page);
    hub.silent = true;
    await page.click(part('show-list'));
    await says(page, part('notice'), /did not answer/);
    assert.equal(await page.locator('.ranked-list li').count(), 50);
    await check(page, 'list-failed', SIZES);
    hub.silent = false;
    hub.ranking.rows.set('ada', { rating: 1495, duels: 12, opponents: 6 });
    await settle(page);
    await page.click(part('list-again'));
    await says(page, part('mine'), /^You are number 2 with 1495\.$/);
    assert.equal(await page.locator('.ranked-list li[data-me]').count(), 1);
    // Escape goes back one step at a time.
    await settle(page);
    await page.keyboard.press('Escape');
    await says(page, part('title'), /^Your rating/); await settle(page);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.getElementById('ranked-dialog').open), false);
    assert.deepEqual(ada.errors, []);
    await ada.close();
  },

  async 'the hub cannot take players now'() {
    hub = qa.state.newHub();
    const ada = await qa.open('ada'), { page } = ada;
    await entry(page);
    hub.maintenance = Date.now() + 5 * 60_000;
    await openRanked(ada);
    await says(page, part('notice'), /about to restart.*in about 5 minutes/);
    await says(page, part('title'), /^Your rating: 1000$/);
    await check(page, 'maintenance', SIZES);
    hub.maintenance = null;
    await page.click(part('again'));
    await seen(page, part('search')); await settle(page);
    // Switched off while the menu is open: it says so, and the entry goes away with the dialog.
    hub.ranking.on = () => false;
    await page.click(part('close')); await settle(page);
    await page.click('#start-fight');
    await says(page, part('notice'), /switched off/); await settle(page);
    await page.click(part('close'));
    assert.equal((await options(page)).includes('online-ranked'), false);
    assert.equal(await page.inputValue('#mode'), 'online');
    await ada.close();
  },

  async 'a whole rated duel, and the next opponent'() {
    hub = qa.state.newHub();
    hub.ranking.rows.set('bea', { rating: 1200, duels: 20, opponents: 9 });
    const ada = await qa.open('ada', { query: '?autoplay', width: 1280, height: 720, touch: true }), bea = await qa.open('bea', { query: '?autoplay', width: 320, height: 568, touch: true });
    await search(ada);
    await check(ada.page, 'searching', SIZES);
    await openRanked(bea);
    await bea.page.tap(part('search'));
    // What it is worth stands on the card before the fight, for long enough to read it.
    await says(ada.page, '.versus-screen:not([hidden]) .versus-quote', /^Rated duel\. You have 1000\.\sWin \+24 · Draw \+8 · Loss −8\.$/, 60000);
    await check(ada.page, 'card', [[568, 320], [1280, 720]]);
    await says(bea.page, '.versus-screen:not([hidden]) .versus-quote', /You have 1200\.\sWin \+8 · Draw −8 · Loss −24/, 60000);
    await check(bea.page, 'card');
    for (const { page } of [ada, bea]) await fighting(page);
    assert.match(String(await text(ada.page, '#mode-label')), /RANKED DUEL/);
    // The K.O. is on the screen and the hub has not said its word yet: going on now would give the duel up.
    const duel = matchOf('ada');
    duel.close = () => {};
    for (const { page } of [ada, bea]) {
      await says(page, '#overlay-copy', /^Waiting for the hub/, 240000);
      assert.deepEqual([await text(page, '#start'), await page.isDisabled('#start')], ['Next opponent', true]);
    }
    await check(ada.page, 'no-verdict-yet', SIZES);
    hub.ranking.busy = true;
    delete duel.close;
    for (const { page } of [ada, bea]) {
      await says(page, '#overlay-copy', /follows in a moment/, 240000);
      assert.deepEqual(await page.evaluate(() => [document.getElementById('start').disabled, document.activeElement.id]), [false, 'start']);
    }
    await check(ada.page, 'result-later', SIZES);
    hub.ranking.busy = false;
    for (const id of ['ada', 'bea']) {
      const { page } = id === 'ada' ? ada : bea;
      await says(page, '#overlay-copy', /(Rating [+−]\d+: you have \d+ now|Your rating stays at)/);
      assert.ok(String(await text(page, '#overlay-copy')).includes(String(hub.ranking.row(id).rating)));
      assert.equal(await text(page, '#start'), 'Next opponent');
      assert.equal(await page.isVisible('#overlay-fighter'), false);
    }
    assert.match(String(await text(ada.page, '#overlay-title')), /^(You win\.|You lose\.|Double knockout\.|A draw\.)$/);
    await check(ada.page, 'result', SIZES); await check(bea.page, 'result');
    assert.equal(await ada.page.evaluate(() => /title/i.test(document.querySelector('#toast')?.textContent ?? '')), false, 'ranked gives no title');
    // Next opponent: asked anew, and another ticket without a word about the last match.
    const before = hub.calls.filter(call => call.user === 'ada' && call.id === 'fighter.ranked_check').length;
    await settle(ada.page);
    await ada.page.click('#start');
    await overlay(ada.page, /^Finding a ranked opponent/);
    assert.equal(hub.calls.filter(call => call.user === 'ada' && call.id === 'fighter.ranked_check').length, before + 1);
    assert.equal('rematch' in hub.tickets.at(-1).properties, false);
    // Main menu ends the search.
    await ada.page.click('#overlay-select');
    await seen(ada.page, '#start-fight');
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'a duel that ends while the page still loads'() {
    // Each time another fighter, whose pictures the page does not have yet.
    for (const [mode, fighter, end, title, copy] of [
      ['online-ranked', 'vela', match => match.close(match.seat('ada'), 'forfeit'), /^You win\.$/, /opponent left.*Rating \+16: you have 1016 now/],
      ['online-ranked', 'bront', match => match.cancel('stalled', null), /^No result$/, /stood still/],
      ['online', 'zephyr', match => match.close(match.seat('ada'), 'forfeit'), /^You win\.$/, /forfeited/],
    ]) {
      hub = qa.state.newHub();
      const ada = await qa.open('ada'), bea = await qa.open('bea', { recruits: [fighter] }), { page } = ada;
      await bea.page.click(`.portrait-choice[data-fighter="${fighter}"]`);
      const release = await holdArt(ada);
      for (const player of [ada, bea]) {
        if (mode === 'online-ranked') { await openRanked(player); await player.page.click(part('search')); }
        else { await player.page.selectOption('#mode', mode); await player.page.click('#start-fight'); }
      }
      await running('ada', page);
      await overlay(page, /^Opponent found!$/);
      end(matchOf('ada'));
      await overlay(page, title); await says(page, '#overlay-copy', copy);
      release();
      await page.waitForTimeout(8000);
      assert.equal(await page.isVisible('#overlay'), true, `${mode} ${fighter}: the result stays`);
      assert.match(String(await text(page, '#overlay-title')), title);
      assert.equal(await page.isVisible('.versus-screen'), false);
      assert.equal(await page.isEnabled('#start'), true);
      assert.deepEqual(ada.errors, []);
      await ada.close(); await bea.close();
    }
  },

  async 'a start that never arrives, and a locked fighter'() {
    hub = qa.state.newHub();
    const ada = await qa.open('ada', { touch: true }), { page } = ada;
    let bea = await qa.open('bea');
    const made = hub.ranking.made.bind(hub.ranking);
    // START goes to ada's page on a connection that is already dead.
    hub.ranking.made = (players, id) => {
      made(players, id);
      const match = hub.matches.get(id), send = match.send.bind(match);
      match.send = (op, body, to) => { if (op === qa.OP.START && to?.[0] === match.present.get('ada')) return; send(op, body, to); };
    };
    await search(ada);
    await openRanked(bea); await bea.page.click(part('search'));
    await running('ada', page);
    await ada.drop();
    await overlay(page, /^Opponent found!$/);
    await says(page, '#overlay-copy', /began while your connection was broken.*Stay here/);
    await check(page, 'start-lost', SIZES);
    // Leaving asks first, as in every duel that runs.
    const asked = [];
    page.once('dialog', dialog => { asked.push(dialog.message()); void dialog.dismiss(); });
    await page.click('#overlay-select');
    assert.deepEqual(asked, ['Leave this online match? Leaving forfeits it.']);
    await bea.close();
    await overlay(page, /^The duel is over\.$/);
    await says(page, '#overlay-copy', /Rating \+16: you have 1016 now\.$/);
    await check(page, 'start-lost-result', SIZES);
    // The opponent's fighter is locked on their account.
    hub.ranking.made = made;
    hub.setup.locked = user => user === 'bea';
    bea = await qa.open('bea');
    await settle(page); await page.click('#start'); await overlay(page, /^Finding/);
    await openRanked(bea); await bea.page.click(part('search'));
    await overlay(page, /^Your opponent’s fighter is locked$/);
    assert.equal(await text(page, '#overlay-kicker'), 'RANKED DUEL');
    assert.doesNotMatch(String(await text(page, '#overlay-copy')), /room/);
    await check(page, 'fighter-locked', SIZES);
    hub.setup.locked = undefined;
    assert.deepEqual(ada.errors, []);
    await ada.close(); await bea.close();
  },

  async 'the same network, and every end without a result'() {
    hub = qa.state.newHub();
    hub.ranking.network = () => 'home';
    const ada = await qa.open('ada', { width: 1280, height: 720, touch: true, script: CARD }), { page } = ada;
    let bea = await qa.open('bea');
    await search(ada);
    await openRanked(bea); await bea.page.click(part('search')); // the pair is found at once
    await says(page, '.versus-screen:not([hidden]) .versus-quote', /not rated.*same network/, 60000);
    await check(page, 'card-same-network', SIZES);
    await fighting(page);
    // The hub gives a page less time to load here than in a rated duel, so the card is as short as in a quick one.
    const [card] = await page.evaluate(() => window.__card);
    assert.ok(card <= 2500, `the card stays ${card} ms`);
    matchOf('ada').close(0, 'forfeit');
    await overlay(page, /^You win\.$/);
    await says(page, '#overlay-copy', /opponent left.*same network.*stays the same/);
    await check(page, 'result-same-network', SIZES);
    hub.ranking.network = user => user;
    const again = async () => { await settle(page); await page.click('#start'); await overlay(page, /^Finding/); await settle(bea.page); await bea.page.click('#start'); await fighting(page); };
    await again();
    matchOf('ada').cancel('stalled', null);
    await overlay(page, /^No result$/);
    await says(page, '#overlay-copy', /stood still.*Nobody loses.*Your rating has not changed\.$/);
    assert.equal(await text(page, '#start'), 'Next opponent');
    await check(page, 'stalled', SIZES);
    await overlay(bea.page, /^No result$/);
    // The hub cannot save the points.
    await again();
    hub.ranking.busy = true;
    matchOf('ada').close(1, 'forfeit');
    await overlay(page, /^You lose\.$/);
    for (const player of [ada, bea]) await says(player.page, '#overlay-copy', /follows in a moment/);
    matchOf('ada').ranked.owed.last = 0;
    await says(page, '#overlay-copy', /could not save the points/);
    await check(page, 'not-saved', SIZES);
    // The connection breaks while the points are on their way.
    await again();
    matchOf('ada').close(null, 'time_up');
    await overlay(page, /^A draw\.$/);
    await says(page, '#overlay-copy', /follows in a moment/);
    await ada.drop();
    await says(page, '#overlay-copy', /connection was lost before your new rating came/);
    assert.doesNotMatch(String(await text(page, '#overlay-copy')), /refund/i);
    hub.ranking.busy = false;
    // The other player has a newer duel by the time this one is ready to begin.
    await settle(page); await page.click('#start'); await overlay(page, /^Finding/);
    const made = hub.ranking.made.bind(hub.ranking);
    hub.ranking.made = (players, id) => { made(players, id); made(['bea'], 'a newer one'); };
    await settle(bea.page); await bea.page.click('#start');
    await says(page, '#overlay-copy', /newer ranked duel.*look for the next opponent.*Your rating has not changed\.$/);
    assert.equal(await text(page, '#start'), 'Next opponent');
    await check(page, 'other-duel', SIZES);
    hub.ranking.made = made;
    // The search stops with the connection, and goes on with one press.
    await settle(page); await page.click('#start'); await overlay(page, /^Finding/);
    await ada.drop();
    await overlay(page, /^No ranked duel$/);
    await says(page, '#overlay-copy', /search has stopped/);
    assert.equal(await text(page, '#start'), 'Search again');
    await check(page, 'search-lost', SIZES);
    // The session ends in between: the way on is the sign-in.
    hub.ranking.guests.add('ada');
    await settle(page); await page.click('#start');
    await says(page, '#overlay-copy', /needs a hub account/);
    assert.match(String(await text(page, '#start')), /^(Sign in|Create account)$/);
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'the whole way by touch, keys and a controller'() {
    for (const [by, width, height, touch] of [['touch', 320, 568, true], ['touch', 568, 320, true], ['keys', 1280, 720], ['pad', 1280, 720], ['pad', 568, 320, true], ['pad', 320, 568, true]]) {
      hub = qa.state.newHub();
      manyPlayers();
      const ada = await qa.open('ada', { width, height, touch, script: by === 'pad' ? PAD : undefined }), { page } = ada;
      const { go, push, press } = steer(ada, by), focus = () => page.evaluate(() => document.activeElement?.dataset.part ?? document.activeElement?.id ?? '');
      await entry(page);
      if (by === 'touch') await page.selectOption('#mode', 'online-ranked');
      else {
        await page.focus('#mode');
        for (let i = 0; i < 20 && (await page.inputValue('#mode')) !== 'online-ranked'; i++) await push('right');
        assert.equal(await page.inputValue('#mode'), 'online-ranked');
      }
      assert.equal(await text(page, '#start-fight'), 'PLAY RANKED');
      await check(page, `select-${by}`);
      await press('#start-fight', 'down');
      await seen(page, part('search')); await settle(page);
      await check(page, `home-${by}`);
      await press(part('show-list'), 'down');
      await page.waitForSelector('.ranked-list li'); await settle(page);
      if (by !== 'touch') {
        // Every line can be reached, to the end and back.
        await go('.ranked-list li:last-child', 'down');
        await go(part('close'), 'up');
      }
      await press(part('close'), 'up');
      await says(page, part('title'), /^Your rating/); await settle(page);
      if (by !== 'touch') {
        assert.equal(await focus(), 'show-list', 'back to where the list was opened');
        await push('back'); await page.waitForFunction(() => !document.getElementById('ranked-dialog').open);
        await settle(page);
        await press('#start-fight', 'down'); await seen(page, part('search')); await settle(page);
      }
      await press(part('search'), 'up', 'down');
      await overlay(page, /^Finding a ranked opponent/);
      await check(page, `searching-${by}`);
      await settle(page);
      await press('#overlay-select', 'down');
      await seen(page, '#start-fight');
      assert.deepEqual(ada.errors, []);
      await ada.close();
    }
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
