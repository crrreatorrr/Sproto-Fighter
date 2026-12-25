// Friends and party trips in real pages (src/hub/party.ts): two who came together get into one room and fight, the waiting
// line and Play alone, every way it does not work out, and the card when the party goes on to another game. The hub is the
// SDK's own mock with the stand-in for the duels (scripts/lib/duel-hub-pages.mjs). By touch, keyboard and controller at
// three sizes. PARTY_SHOTS=<folder> keeps the pictures.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { duelHub } = await import('./lib/duel-hub-pages.mjs');
const { look, part, text, seen, says, settle, PAD, steer } = await import('./lib/duel-page-steps.mjs');
const only = process.argv[2];
const SIZES = [[320, 568], [568, 320], [1280, 720]];
const HANDS = [['touch', 320, 568], ['keys', 1280, 720], ['pad', 568, 320]];

const qa = await duelHub(chromium);
const problems = [];
/** Runs in the page: what the card covers that no scrolling brings out from under it, and what is wrong with its own buttons. */
function lookAtCard() {
  const card = document.getElementById('party-card'), found = [];
  if (!card || card.hidden || !card.getClientRects().length) return ['the card is not there'];
  for (const el of card.querySelectorAll('button, p')) {
    const r = el.getBoundingClientRect(), top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) found.push(`${el.id || 'the text'} is off the screen`);
    if (el.tagName === 'BUTTON' && r.height < 43.5) found.push(`${el.id} is ${r.height} px high`);
    if (el.scrollWidth > el.clientWidth + 2) found.push(`${el.id || 'the text'} is cut off`);
    if (!top || !el.contains(top) && !top.contains(el)) found.push(`${el.id || 'the text'} is covered by ${top?.id || top?.className}`);
  }
  // On the story map the way to the next fight stays whole.
  const next = card.dataset.place === 'story' ? document.querySelector('.campaign-rival button') : null;
  if (next?.getClientRects().length) {
    const r = next.getBoundingClientRect();
    for (const y of [r.top + 4, r.bottom - 4]) if (!next.contains(document.elementFromPoint((r.left + r.right) / 2, y))) found.push(`"${next.textContent.trim()}" is not whole`);
  }
  const over = card.getBoundingClientRect(), scope = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.getElementById('app');
  const scrolls = el => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return true; return document.scrollingElement.scrollHeight > innerHeight + 1; };
  for (const el of scope.querySelectorAll('button, select, input')) {
    if (card.contains(el) || !el.getClientRects().length || scrolls(el)) continue;
    const r = el.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    if (x > over.left && x < over.right && y > over.top && y < over.bottom && card.contains(document.elementFromPoint(x, y))) found.push(`the card covers ${el.id || el.textContent.trim().slice(0, 20) || el.className}`);
  }
  return found;
}
async function check(page, screen, { sizes = null, card = false } = {}) {
  const was = page.viewportSize();
  for (const [width, height] of sizes ?? [[was.width, was.height]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    for (const problem of await page.evaluate(card ? lookAtCard : look)) problems.push(`${width}x${height} ${screen}: ${problem}`);
    if (process.env.PARTY_SHOTS) await page.screenshot({ path: `${process.env.PARTY_SHOTS}/${width}x${height}-${screen}.png` });
  }
  await page.setViewportSize(was);
}
const hashOf = page => `#${page.address().split('#')[1] ?? ''}`;
const come = (made, one, options = {}) => { const id = made.page === one ? 'player-1' : 'player-2'; return qa.open(id, { name: id === 'player-1' ? 'Player 1' : 'Player 2', hash: hashOf(one), recruits: ['bront', 'zephyr'], ...options }); };
const closed = page => page.waitForFunction(() => !document.getElementById('friend-dialog').open, null, { timeout: 30000 });
const title = async page => { await closed(page); assert.equal(await page.isVisible('#start-fight'), true, 'the normal title is there'); };
const calls = (made, rpc, user) => made.hub.calls(rpc).filter(call => call.userId === user).map(call => call.body);
const roomOf = () => [...qa.state.hub.matches.values()].at(-1);
/** The seconds of the hub go by without waiting for them. */
const later = seconds => { for (let at = 0; at < seconds * 1000; at += qa.TICK_MS) qa.state.hub.step(); };

/** The hub has said whether this page came with a party. Up to then the page ignores presses, for half a second at most. */
const answered = async (made, page, user) => {
  for (const until = Date.now() + 30000; !calls(made, 'party.arrival', user).length; await page.waitForTimeout(50)) assert.ok(Date.now() < until, 'the page asks the hub about a party');
  // On a slow computer the page has shown its waiting window meanwhile. The browser lets go of the focus in there a moment after it is closed.
  await page.waitForFunction(() => { const dialog = document.getElementById('friend-dialog'); return !window.__arriving() && !dialog?.open && !dialog?.contains(document.activeElement); }, null, { timeout: 30000 });
};
/** From the fighter select, by this button and past the partner. */
const pressPast = async (page, button) => {
  await settle(page);
  await page.evaluate(id => document.getElementById(id).click(), button);
  await page.waitForSelector('#partner-confirm', { state: 'visible' });
  await settle(page);
  await page.evaluate(() => document.getElementById('partner-confirm').click());
};
const skipVersus = async page => {
  await page.waitForSelector('.versus-skip', { state: 'visible', timeout: 90000 });
  await page.evaluate(() => document.querySelector('.versus-skip').click());
};
/** Into a round against the CPU. */
const fight = async page => {
  await pressPast(page, 'start-fight');
  await skipVersus(page);
  await page.waitForFunction(() => window.neonRelay.snapshot().frame > 30, null, { timeout: 120000 });
};

const checks = {
  async 'two pages in one room, a fight, a rematch, and a reload after it'() {
    const made = await qa.trip();
    const ada = await come(made, made.page, { query: '?autoplay' }), bea = await come(made, made.others[0], { query: '?autoplay', width: 390, height: 844, touch: true });
    for (const { page } of [ada, bea]) { await seen(page, part('ready')); await says(page, part('status'), /^Player \d is here\. Press Ready/); }
    assert.equal(qa.state.hub.matches.size, 1);
    assert.equal(await text(ada.page, part('title')), 'Duel with Player 2');
    for (const { page } of [ada, bea]) for (const hidden of ['code', 'copy', 'stay']) assert.equal(await page.isVisible(part(hidden)), false, `no ${hidden}`);
    await says(ada.page, part('time'), /^The room closes in 1:\d\d, unless/);
    assert.deepEqual([await ada.page.isVisible(part('stage')), await bea.page.isVisible(part('stage'))], [true, false], 'the stage is for whoever started the trip');
    await says(bea.page, part('you'), /Player 1 chooses the stage\.$/);
    await check(ada.page, 'room-first', { sizes: SIZES }); await check(bea.page, 'room-second', { sizes: SIZES });
    await settle(ada.page);
    await ada.page.selectOption(part('stage'), 'helipad');
    await ada.page.click(part('change')); await settle(ada.page);
    await ada.page.click('.friend-fighter[data-fighter=bront]');
    await says(ada.page, part('you'), /Fat Head Dave/); await settle(ada.page);
    // A reload before the fight: the same room and the same picks, and no number that would be a guess.
    await ada.page.reload(); await ada.ready();
    await says(ada.page, part('status'), /^Player 2 is here/);
    assert.doesNotMatch(await text(ada.page, part('time')), /\d/);
    assert.equal(await ada.page.inputValue(part('stage')), 'helipad');
    await says(ada.page, part('you'), /Fat Head Dave/);
    assert.equal(qa.state.hub.matches.size, 1);
    await check(ada.page, 'room-reloaded', { sizes: SIZES });
    await settle(ada.page);
    await ada.page.click(part('ready'));
    await says(ada.page, part('status'), /^You are ready/);
    await bea.page.tap(part('ready'));
    for (const { page } of [ada, bea]) { await closed(page); await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 60, null, { timeout: 120000 }); }
    const room = roomOf();
    assert.deepEqual([room.phase, room.hello.get('player-1').stage], ['playing', 'helipad']);
    assert.match(await text(bea.page, '#stage-title'), /helipad/i, 'both fight on the stage of the first seat');
    for (const { page } of [ada, bea]) await page.waitForFunction(() => !document.getElementById('overlay').hidden && /You win|You lose|Double/.test(document.getElementById('overlay-title').textContent) && !/Waiting/.test(document.getElementById('overlay-copy').textContent), null, { timeout: 240000 });
    console.log(`  duel: ${await text(ada.page, '#overlay-title')} / ${await text(bea.page, '#overlay-title')} ${room.outcome.reason}`);
    await settle(ada.page);
    await ada.page.click('#start'); await bea.page.tap('#start');
    for (const { page } of [ada, bea]) await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 0 && window.neonRelay.snapshot().frame < 2000, null, { timeout: 120000 });
    assert.deepEqual(qa.state.hub.tickets.map(ticket => ticket.properties.rematch), Array(2).fill(room.id.split('.')[0].replace(/[^a-zA-Z0-9]/g, '')), 'an ordinary rematch');
    // That trip is over: a reload is the normal title.
    await bea.page.reload(); await bea.ready();
    await bea.page.waitForTimeout(2500);
    await title(bea.page);
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'the waiting line and Play alone'() {
    for (const [by, width, height] of HANDS) {
      const made = await qa.trip({ state: 'wait' });
      const ada = await come(made, made.page, { width, height, touch: by === 'touch', script: by === 'pad' ? PAD : undefined }), { page } = ada, hand = steer(ada, by);
      await says(page, part('status'), /^Waiting for the room of your party…$/);
      await check(page, `waiting-${by}`, { sizes: SIZES });
      await settle(page);
      if (by !== 'touch') { await hand.push('back'); assert.equal(await page.isVisible(part('no')), true, 'one Escape too many does not give the place away'); }
      await hand.press(part('no'), 'down');
      await title(page);
      await page.waitForTimeout(400);
      assert.deepEqual(calls(made, 'party.stay', 'player-1'), [{ travelId: made.travelId }]);
      await page.reload(); await ada.ready(); await page.waitForTimeout(1500);
      await title(page);
      assert.deepEqual(ada.errors, []);
      await ada.close();
    }
  },

  async 'what goes wrong has its words, and leads to the normal title'() {
    for (const [i, [name, prepare, words]] of [
      ['ended', () => qa.trip({ state: 'ended' }), /^The room of your party is closed\.$/],
      ['alone', async () => { const made = await qa.trip(); await made.hub.plaza('player-2').rpc('party.leave'); return made; }, /did not come along, so there is no duel this time\.$/],
      ['old', async () => { const made = await qa.trip(); made.hub.fail('party.arrival', { error: 'version_mismatch' }, 1); return made; }, /^This page is out of date\. Reload it to join your party\.$/],
    ].entries()) {
      const [by, width, height] = HANDS[i], made = await prepare();
      const ada = await come(made, made.page, { width, height, touch: by === 'touch', script: by === 'pad' ? PAD : undefined }), { page } = ada;
      await says(page, part('status'), words);
      await check(page, `over-${name}`, { sizes: SIZES });
      await settle(page);
      await steer(ada, by).press(part('no'), 'down');
      await title(page);
      assert.deepEqual(ada.errors, []);
      await ada.close();
    }
  },

  async 'somebody who never comes'() {
    const made = await qa.trip(), ada = await come(made, made.page), { page } = ada;
    await says(page, part('status'), /^Waiting for Player 2…$/);
    await says(page, part('time'), /^The room closes if Player 2 does not come soon\.$/);
    await check(page, 'room-waiting', { sizes: SIZES });
    later(121);
    await says(page, part('status'), /^Player 2 did not come in time, so the room closed\.$/);
    await check(page, 'over-never', { sizes: SIZES });
    await settle(page);
    await page.click(part('no'));
    await title(page);
    // The title works as ever.
    await fight(page);
    assert.deepEqual(ada.errors, []);
    await ada.close();
  },

  async 'one page is away for a moment while the other one comes'() {
    const made = await qa.trip(), ada = await come(made, made.page), { page } = ada;
    await says(page, part('status'), /^Waiting for Player 2…$/);
    ada.offline = true; await ada.drop();
    await says(page, part('status'), /^The connection was lost\./);
    const bea = await come(made, made.others[0]);
    await says(bea.page, part('status'), /^Player 1 is not in the room now\.|^Waiting for Player 1…$/);
    ada.offline = false;
    // Nobody tells this page when the other one came, so it does not guess how long the room still waits.
    await says(page, part('status'), /^Player 2 is here\. Press Ready/);
    assert.equal(await text(page, part('time')), 'The room closes soon, unless you are both ready before.');
    bea.offline = true; await bea.drop();
    await says(page, part('status'), /^Player 2 is not in the room now\. After a lost connection they come back by themselves\. If they left, leave this room too\.$/);
    await check(page, 'room-away', { sizes: SIZES });
    bea.offline = false;
    await says(page, part('status'), /^Player 2 is here/);
    for (const one of [ada, bea]) { await settle(one.page); await one.page.click(part('ready')); }
    for (const one of [ada, bea]) await closed(one.page);
    assert.deepEqual([...ada.errors, ...bea.errors], []);
    await ada.close(); await bea.close();
  },

  async 'a fight that has begun is not taken away'() {
    for (const [by, width, height] of HANDS) try {
      const made = await qa.trip();
      // The hub is slow, and this player has pressed Fight before it has said anything.
      let answer;
      qa.state.slow = new Promise(done => { answer = done; });
      const ada = await come(made, made.page, { width, height, touch: by === 'touch', script: by === 'pad' ? PAD : undefined }), { page } = ada, hand = steer(ada, by);
      await pressPast(page, 'start-fight');
      answer();
      await skipVersus(page);
      await says(page, part('status'), /^You came here for a duel with Player 2\. Join it now\? What you are doing here ends\. What you have won so far stays\.$/, 60000);
      await check(page, `ask-${by}`, { sizes: SIZES });
      await settle(page);
      if (by === 'pad') {
        await hand.press(part('yes'), 'up', 'down');
        await says(page, part('status'), /^Waiting for Player 2…$/);
      } else {
        await hand.press(part('no'), 'down');
        await closed(page);
        assert.equal(await page.isVisible('#fight-view'), true, 'the fight is still there');
      }
      assert.deepEqual(ada.errors, []);
      await ada.close();
    } catch (error) { problems.push(`${by}: ${error.stack}`); }
  },

  async 'a search that finds somebody is not given up for the party'() {
    const made = await qa.trip();
    let answer;
    // The page's list has no parties in it, and the answer about the trip is slow: the player has begun to search by then.
    qa.state.unlisted = true;
    qa.state.slowCalls = { 'party.arrival': new Promise(done => { answer = done; }) };
    try {
      const search = async page => { await page.selectOption('#mode', 'online-wager'); await settle(page); await page.click('#start-fight'); };
      const ada = await come(made, made.page, { query: '?autoplay' }), { page } = ada, asked = [];
      page.on('dialog', dialog => { asked.push(dialog.message()); void dialog.dismiss(); });
      await search(page);
      await says(page, '#overlay-title', /^Finding an opponent/);
      answer();
      await says(page, part('status'), /^You came here for a duel with Player 2/);
      const cat = await qa.open('player-9', { name: 'Cat', query: '?autoplay' });
      await search(cat.page);
      await closed(page);
      for (const one of [ada, cat]) await one.page.waitForFunction(() => window.neonRelay.snapshot().frame > 60, null, { timeout: 120000 });
      const duel = [...qa.state.hub.matches.values()].find(match => match.present.has('player-9'));
      await page.waitForTimeout(3000);
      assert.deepEqual([duel.phase, duel.present.has('player-1'), await page.evaluate(() => document.getElementById('friend-dialog').open)], ['playing', true, false]);
      assert.deepEqual(asked, []);
      assert.deepEqual([...ada.errors, ...cat.errors], []);
      await ada.close(); await cat.close();
    } finally { answer(); qa.state.unlisted = false; qa.state.slowCalls = {}; }
  },

  async 'Play alone between two tries, and then a fight'() {
    const made = await qa.trip();
    let answer;
    qa.state.slowCalls = { 'party.arrival': new Promise(done => { answer = done; }) };
    try {
      const ada = await come(made, made.page), { page } = ada;
      ada.noSocket = true;
      answer();
      await says(page, part('status'), /^Going into the duel with Player 2/);
      await settle(page);
      // The page tries again two seconds after a refusal. Until then the player has pressed three buttons.
      const { refused } = ada;
      while (ada.refused === refused) await new Promise(done => setTimeout(done, 5));
      const at = Date.now();
      await page.click(part('no'));
      await page.waitForTimeout(510);
      await page.click('#start-fight');
      await page.click('#partner-confirm');
      console.log(`  a fight chosen ${Date.now() - at} ms after a refused try`);
      await skipVersus(page);
      await page.waitForFunction(() => window.neonRelay.snapshot().frame > 200, null, { timeout: 120000 });
      assert.equal(await page.evaluate(() => document.getElementById('friend-dialog').open), false, 'nobody asks again');
      assert.deepEqual(calls(made, 'party.stay', 'player-1'), [{ travelId: made.travelId }]);
      assert.deepEqual(ada.errors, []);
      await ada.close();
    } finally { answer(); qa.state.slowCalls = {}; }
  },

  async 'a player who came alone gets back into a friend’s room after a reload'() {
    const mock = await qa.mockHub(), tab = mock.page('sproto-fighter', { hash: await mock.enter('sproto-fighter') });
    const ada = await qa.open('player-1', { name: 'Player 1', hash: hashOf(tab) }), { page } = ada;
    await page.waitForSelector('#mode option[value=online-friend]', { state: 'attached', timeout: 30000 });
    await page.selectOption('#mode', 'online-friend');
    await settle(page);
    await page.click('#start-fight');
    await settle(page);
    await page.click(part('create'));
    await says(page, part('status'), /^Send this code/);
    const code = await text(page, part('code'));
    let answer;
    try {
      for (const way of ['Play alone', 'the Back of a phone', 'Continue']) {
        qa.state.slowCalls = { 'party.arrival': new Promise(done => { answer = done; }) };
        await page.reload(); await ada.ready();
        await says(page, part('status'), /^Asking the hub how you came here…$/);
        if (way === 'Continue') await says(page, part('status'), /^The hub did not answer\./, 45000);
        await settle(page);
        if (way === 'the Back of a phone') await page.evaluate(() => document.getElementById('friend-dialog').close());
        else await page.click(part('no'));
        await says(page, part('status'), /^Send this code/);
        await page.waitForTimeout(700);
        assert.deepEqual([await text(page, part('code')), await page.isVisible(part('code')), roomOf().present.has('player-1')], [code, true, true], way);
        answer();
        await page.waitForTimeout(700);
        assert.equal(await page.isVisible(part('code')), true, `${way}: a late answer changes nothing`);
      }
      assert.equal(qa.state.hub.matches.size, 1);
      assert.deepEqual(ada.errors, []);
      await ada.close();
    } finally { answer?.(); qa.state.slowCalls = {}; }
  },

  async 'the card when the party goes on'() {
    for (const [by, width, height] of HANDS) for (const place of ['select', 'overlay', 'story']) try {
      const made = await qa.trip({ state: 'solo' });
      // The other one leads the party. This page came with it, played alone, and is still here.
      const ada = await come(made, made.others[0], { width, height, touch: by === 'touch', script: by === 'pad' ? PAD : undefined }), { page } = ada, hand = steer(ada, by);
      await answered(made, page, 'player-2');
      const shown = () => page.evaluate(() => { const card = document.getElementById('party-card'); return !!card && !card.hidden && !!card.getClientRects().length; });
      if (place === 'story') { await pressPast(page, 'story-worlds'); await page.waitForSelector('.campaign-window', { state: 'visible', timeout: 90000 }); await page.waitForTimeout(300); }
      if (place === 'overlay') await fight(page);
      const focus = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName), before = await focus();
      const { party } = await made.hub.plaza('player-1').rpc('party.travel', { game: 'sproto-racer' });
      if (place === 'overlay') {
        await page.waitForTimeout(3500);
        assert.equal(await shown(), false, 'nothing comes over a running fight');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.getElementById('overlay').hidden);
      }
      await seen(page, '#party-card');
      assert.equal(await text(page, '#party-card p'), 'Your party is going to Sproto Racer.');
      if (place !== 'overlay') assert.equal(await focus(), before, 'the focus stays where it was');
      if (by === 'touch') await check(page, `card-${place}`, { sizes: SIZES, card: true });
      await settle(page);
      if (place === 'overlay') {
        // Go: by the game's own way to the hub.
        await hand.press('#party-go', 'up', 'down').catch(error => { if (!/destroyed|navigation/.test(error.message)) throw error; });
        await page.waitForURL(/\/hub\/#from=sproto-fighter$/, { timeout: 30000 });
      } else {
        if (by === 'touch') await page.tap('#party-stay');
        else {
          if (place === 'select') { await hand.go('#party-go', 'up'); await hand.push('right'); }
          // The map keeps the arrows of a keyboard to itself. There Tab leads through the dialog, as ever.
          else if (by === 'keys') for (let i = 0; i < 60 && (await focus()) !== 'party-stay'; i++) await page.keyboard.press('Tab');
          else await hand.go('#party-stay', 'up', 'down');
          assert.equal(await focus(), 'party-stay', `${by} reaches Stay here`);
          await hand.push('yes');
        }
        await page.waitForFunction(() => document.getElementById('party-card').hidden);
        await page.waitForTimeout(300);
        assert.deepEqual(calls(made, 'party.stay', 'player-2').at(-1), { travelId: party.travel.travelId });
      }
      assert.deepEqual(ada.errors, []);
      await ada.close();
    } catch (error) { problems.push(`${by}, ${place}: ${error.stack}`); }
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
