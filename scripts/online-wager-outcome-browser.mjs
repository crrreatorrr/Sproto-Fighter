// Online wager outcomes the hub decides without a KO, against a fake hub realtime socket.
//  1. Leaving while the match is loading (after the hub's START, so both stakes are already
//     held) forfeits the stake: Main menu has to ask first, as it does mid-fight.
//  2. A refund the hub sends mid-fight ("timeout" after 15 minutes, "both_left") has to end the
//     round with the refund on screen, instead of freezing the fight with no message.
//  3. Losing the hub connection mid-fight rejoins the match (the fight goes on); if the hub refuses
//     the rejoin, the screen says what happens to the stake.
// The hub's HTTP API never answers; only the realtime socket is faked. No hub or network.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { createServer } = await import('vite');
const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.QA_PORT) || 0, strictPort: !!process.env.QA_PORT }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const OP = { START: 2, OUTCOME: 6 };
let browser;

/** A page with a hub session whose realtime socket matches it at once and lets the test send match data. */
async function hubPage({ rejoin = 'accept' } = {}) {
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  await page.route(url => !/^(http|ws)s?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url.href), route => route.abort());
  const payload = Buffer.from(JSON.stringify({ uid: 'qa-player', usn: 'qa', exp: 4102444800 })).toString('base64url');
  await page.addInitScript(token => sessionStorage.setItem('hub:sproto-fighter:session', JSON.stringify({ token })), `e30.${payload}.sig`);
  await page.route(/:7350\//, () => { /* the hub's HTTP API never answers */ });
  let socket = null, joined = false;
  page.sockets = 0; page.rejoins = 0;
  await page.routeWebSocket(/:7350\//, ws => {
    socket = ws;
    const nth = ++page.sockets;
    ws.onMessage(raw => {
      const message = JSON.parse(String(raw));
      if (!message.cid) return;
      if (message.matchmaker_add) {
        ws.send(JSON.stringify({ cid: message.cid, matchmaker_ticket: { ticket: 't1' } }));
        setTimeout(() => ws.send(JSON.stringify({ matchmaker_matched: { ticket: 't1', match_id: 'm1.node', token: '', users: [] } })), 50);
      } else if (message.match_join && nth > 1) {
        page.rejoins++;
        if (rejoin === 'refuse') ws.send(JSON.stringify({ cid: message.cid, error: { code: 3, message: 'match_over' } }));
        else ws.send(JSON.stringify({ cid: message.cid, match: { match_id: 'm1.node', authoritative: true, presences: [] } }));
      } else if (message.match_join) {
        ws.send(JSON.stringify({ cid: message.cid, match: { match_id: 'm1.node', authoritative: true, presences: [] } }));
        joined = true;
      } else ws.send(JSON.stringify({ cid: message.cid }));
    });
  });
  page.dropSocket = () => socket.close();
  page.matchData = (op, body) => socket.send(JSON.stringify({ match_data: { match_id: 'm1.node', op_code: String(op), data: Buffer.from(JSON.stringify(body)).toString('base64') } }));
  await page.goto(base);
  await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  await page.evaluate(() => { const sel = document.getElementById('mode'); sel.value = 'online-wager'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('#start-fight');
  await page.waitForFunction(() => /Finding an opponent/.test(document.getElementById('overlay-title').textContent), null, { timeout: 30000 });
  for (let i = 0; i < 100 && !joined; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(200);
  page.matchData(OP.START, { seat: 0, fighters: ['highsproto', 'bront'], stage: 'ranch', names: ['QA', 'Rival'], wager: { stake: 10, pot: 20 } });
  return page;
}

try {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

  // 1. Main menu while the wagered match is loading asks before forfeiting the stake.
  {
    const page = await hubPage();
    await page.waitForFunction(() => /ONLINE \/ 10-TICKET WAGER/.test(document.getElementById('mode-label').textContent), null, { timeout: 120000 });
    const dialogs = [];
    page.on('dialog', dialog => { dialogs.push(dialog.message()); void dialog.dismiss(); });
    await page.click('#back-select');
    await page.waitForTimeout(500);
    assert.equal(dialogs.length, 1, 'leaving a loading wagered match asks first');
    assert.match(dialogs[0], /forfeit/i);
    assert.equal(await page.evaluate(() => document.getElementById('fight-view').hidden), false, 'dismissing the question stays in the match');
    assert.deepEqual(page.errors, []);
    await page.context().close();
    console.log('PASS: leaving a loading wagered match asks before forfeiting');
  }

  // 2. A refund the hub sends mid-fight ends the round and says so.
  {
    const page = await hubPage();
    await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 0, null, { timeout: 120000 });
    page.matchData(OP.OUTCOME, { status: 'refunded', winnerSeat: null, reason: 'timeout', wager: true, stake: 10, deltas: { 'qa-player': 0 } });
    await page.waitForFunction(() => !document.getElementById('overlay').hidden, null, { timeout: 10000 }).catch(() => undefined);
    const shown = await page.evaluate(() => ({ hidden: document.getElementById('overlay').hidden, title: document.getElementById('overlay-title').textContent, copy: document.getElementById('overlay-copy').textContent }));
    assert.equal(shown.hidden, false, 'the refund ends the round instead of freezing it: ' + JSON.stringify(shown));
    assert.match(shown.copy, /refunded/i, 'the refund is on screen: ' + JSON.stringify(shown));
    assert.deepEqual(page.errors, []);
    await page.context().close();
    console.log('PASS: a mid-fight wager refund ends the round and shows the refund');
  }
  // 3a. A dropped hub connection mid-fight reconnects and rejoins the match: the fight goes on.
  {
    const page = await hubPage();
    await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 0, null, { timeout: 120000 });
    await page.dropSocket();
    for (let i = 0; i < 50 && page.rejoins === 0; i++) await page.waitForTimeout(100);
    assert.equal(page.rejoins, 1, 'the client rejoins the same match on a new socket');
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => document.getElementById('overlay').hidden), true, 'the fight goes on after the rejoin');
    assert.doesNotMatch(await page.locator('#device').textContent(), /RECONNECTING/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
    console.log('PASS: a dropped connection mid-fight rejoins the match');
  }
  // 3b. If the hub refuses the rejoin (the match is over), the screen says the hub still settles the stake.
  {
    const page = await hubPage({ rejoin: 'refuse' });
    await page.waitForFunction(() => document.getElementById('overlay').hidden && window.neonRelay.snapshot().frame > 0, null, { timeout: 120000 });
    await page.dropSocket();
    await page.waitForFunction(() => !document.getElementById('overlay').hidden, null, { timeout: 10000 });
    assert.equal(page.rejoins, 1);
    assert.match(await page.locator('#overlay-copy').textContent(), /forfeit/i);
    assert.deepEqual(page.errors, []);
    await page.context().close();
    console.log('PASS: a dropped connection the hub cannot resume explains the forfeit');
  }
} finally {
  await browser?.close();
  await server.close();
}
