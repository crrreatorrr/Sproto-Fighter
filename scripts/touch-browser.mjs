// The game played by finger alone on a phone-sized screen: from the fighter select through a fight, with real
// multi-touch (CDP touch events), every action, the moves that need two inputs together, and clean releases when
// a touch is cancelled, the page loses focus or the phone turns. The replay must still verify: touch only ever
// becomes the action bits a keyboard gives.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { onPad, openPhone } = await import('./lib/touch-phone.mjs');
const phone = await openPhone(chromium);
try {
  const { page, errors, down, move, up, cancel, lift, tap, controls, steps } = phone;
  assert.equal(await page.evaluate(() => document.body.classList.contains('touch-ui')), true, 'a phone starts with touch prompts');
  await page.selectOption('#mode', 'dummy');
  await tap('#start-fight');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
  await tap('#partner-confirm');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 120000 });
  // The versus card can be paused by finger too; nothing but the pause button lies over it.
  const pausable = () => page.waitForFunction(() => { const r = document.querySelector('.tc-pause').getBoundingClientRect(); return r.width >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.tc-pause') && !document.querySelector('.tc-pad').getClientRects().length; }, null, { timeout: 5000 });
  const paused = () => page.waitForFunction(() => !document.getElementById('overlay').hidden, null, { timeout: 5000 });
  await pausable();
  await tap('.tc-pause');
  await paused();
  await tap('#start');
  await tap('.versus-screen:not([hidden]) button');
  await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'fight' && window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 });

  let at = await controls();
  assert.equal(at.visible, true, 'the controls show in the fight');
  const toward = (x, y) => onPad(at, x, y);
  /** Record every action mask and move of the next frames while `act` runs. */
  const watch = async act => {
    const from = await page.evaluate(() => window.__qa.state().frame);
    await page.evaluate(() => { window.__seen = new Set(); clearInterval(window.__watch); window.__watch = setInterval(() => { const f = window.__qa.state().fighters[0]; if (f.move) window.__seen.add(`${f.move.id}${f.move.aim ? ':' + f.move.aim : ''}`); }, 4); });
    await act();
    return page.evaluate(from => { clearInterval(window.__watch); return { masks: window.__qa.frames().slice(from).map(f => f[0]), moves: [...window.__seen], A: window.__qa.A }; }, from);
  };
  const reset = async () => { await steps(75); await page.evaluate(() => { const [a, b] = window.__qa.state().fighters; a.move = null; b.hp = 1000; }); };
  const some = (result, names) => { const bits = names.reduce((mask, name) => mask | result.A[name], 0); return result.masks.some(m => (m & bits) === bits); };

  // Every button on its own.
  for (const action of ['light', 'medium', 'heavy', 'launcher', 'bolt', 'grab', 'special', 'block', 'dash']) {
    const seen = await watch(async () => { await down(2, at[action]); await steps(3); await up(2); await steps(3); });
    assert.ok(some(seen, [action]), `${action} is reachable by touch`);
    assert.equal(seen.masks.at(-1), 0, `${action} is let go`);
  }
  // Every direction, and the pad together with a button.
  for (const [name, x, y, names] of [['left', -1, 0, ['left']], ['right', 1, 0, ['right']], ['up', 0, -1, ['up']], ['down', 0, 1, ['down']], ['up-forward', .72, -.72, ['up', 'right']], ['down-back', -.72, .72, ['down', 'left']]]) {
    const seen = await watch(async () => { await down(1, toward(x, y)); await steps(3); await up(1); await steps(3); });
    assert.ok(some(seen, names), `the pad gives ${name}`);
    assert.equal(seen.masks.at(-1), 0, `${name} is let go`);
  }
  // Nothing above was poked from outside, so the recorded masks must replay to the very same state.
  assert.equal(await page.evaluate(() => window.neonRelay.verifyReplay()), true, 'the touch fight replays exactly');
  for (const [x, y, action, names] of [[0, 1, 'light', ['down', 'light']], [0, 1, 'heavy', ['down', 'heavy']], [.72, -.72, 'medium', ['up', 'right', 'medium']], [0, 1, 'block', ['down', 'block']], [1, 0, 'grab', ['right', 'grab']], [1, 0, 'dash', ['right', 'dash']], [0, -1, 'bolt', ['up', 'bolt']]]) {
    await reset();
    const seen = await watch(async () => { await down(1, toward(x, y)); await down(2, at[action]); await steps(3); await up(2); await up(1); await steps(3); });
    assert.ok(some(seen, names), `${names.join(' + ')} together`);
    assert.equal(seen.masks.at(-1), 0);
  }
  // Three fingers: steer, guard and attack at once; lifting one leaves the others.
  await reset();
  let seen = await watch(async () => {
    await down(1, toward(-1, 0)); await down(2, at.block); await down(3, at.light); await steps(3);
    // Read right after each lift: the same masks also come by while the fingers go down.
    for (const [finger, left] of [[3, ['left', 'block']], [2, ['left']], [1, []]]) {
      await up(finger); await steps(3);
      assert.equal(await page.evaluate(names => window.__qa.frames().at(-1)[0] === names.reduce((mask, name) => mask | window.__qa.A[name], 0), left), true, `lifting finger ${finger} leaves only: ${left.join(' + ') || 'nothing'}`);
    }
  });
  assert.ok(some(seen, ['left', 'block', 'light']), 'three fingers at once');
  assert.equal(seen.masks.at(-1), 0);
  // One thumb sweep: Light, Medium, Finisher.
  await reset();
  seen = await watch(async () => { await down(2, at.light); await steps(4); await move(2, at.medium); await steps(4); await move(2, at.heavy); await steps(4); await up(2); await steps(2); });
  assert.ok(['light', 'medium', 'heavy'].every(a => some(seen, [a])), 'a sweep presses each button in turn');
  // A double-tap on the pad dashes, as a double-tapped key does.
  await reset();
  seen = await watch(async () => { await down(1, toward(1, 0)); await steps(2); await up(1); await steps(2); await down(1, toward(1, 0)); await steps(2); await up(1); await steps(2); });
  assert.ok(some(seen, ['right', 'dash']), 'a double-tap on the pad dashes');
  // The Team Special, once the meter is full.
  await reset();
  await page.evaluate(() => { window.__qa.state().fighters[0].pips = 3; });
  seen = await watch(async () => { await down(2, at.special); await steps(4); await up(2); await steps(4); });
  assert.ok(seen.moves.some(m => m.startsWith('special')), 'the Team Special comes out');
  await steps(240);

  // A cancelled touch, a lost focus and a turned phone all let go.
  await reset();
  await down(1, toward(1, 0)); await down(2, at.block); await steps(3);
  await cancel(); await steps(3);
  assert.equal(await page.evaluate(() => window.__qa.frames().at(-1)[0]), 0, 'a cancelled touch lets go');
  await down(1, toward(1, 0)); await steps(3);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300); await steps(3);
  assert.equal(await page.evaluate(() => window.__qa.frames().at(-1)[0]), 0, 'turning the phone lets go');
  await lift();
  at = await controls();
  for (const [name, c] of Object.entries(at)) if (c?.w) assert.ok(c.x - c.w / 2 >= 0 && c.x + c.w / 2 <= 390 && c.y - c.h / 2 >= 0 && c.y + c.h / 2 <= 844, `${name} is on the upright screen`);
  seen = await watch(async () => { await down(2, at.light); await steps(3); await up(2); await steps(2); });
  assert.ok(some(seen, ['light']), 'the controls work after turning the phone');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  at = await controls();
  await down(1, toward(1, 0)); await steps(3);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForFunction(() => !document.getElementById('overlay').hidden, null, { timeout: 5000 });
  // From the next frame on, which a busy machine may draw later than this line runs.
  await page.waitForFunction(() => document.querySelector('.touch-controls').hidden, null, { timeout: 5000 });
  await lift();
  await tap('#start');
  await steps(4);
  assert.equal(await page.evaluate(() => window.__qa.frames().at(-1)[0]), 0, 'nothing is held after the page lost focus');

  // Pause by finger; a key hides the controls and a touch brings them back.
  await tap('.tc-pause');
  await page.waitForFunction(() => !document.getElementById('overlay').hidden, null, { timeout: 5000 });
  assert.doesNotMatch(await page.innerText('#overlay-moves'), /Shift|\bJ\b/, 'the move list names the touch buttons');
  await tap('#start');
  await steps(3);
  await page.keyboard.press('KeyJ');
  await page.waitForFunction(() => { const el = document.querySelector('.touch-controls'); return el.hidden || getComputedStyle(el).display === 'none'; }, null, { timeout: 5000 });
  await page.touchscreen.tap(422, 200);
  await page.waitForFunction(() => { const el = document.querySelector('.touch-controls'); return !el.hidden && getComputedStyle(el).display !== 'none'; }, null, { timeout: 5000 });

  // Switched off, the controls go but a phone keeps its pause button: nothing else there can stop a practice fight.
  const mode = value => page.evaluate(value => { const select = document.getElementById('touch-mode'); select.value = value; select.dispatchEvent(new Event('change')); }, value);
  await mode('off');
  await pausable();
  await tap('.tc-pause');
  await paused();
  await tap('#start');
  await mode('auto');
  await page.touchscreen.tap(422, 200);
  await page.waitForFunction(() => document.querySelector('.tc-pad').getClientRects().length > 0, null, { timeout: 5000 });
  await steps(3);

  // Two fingers moving apart must not zoom the page, and nothing scrolls it.
  await down(1, { x: 380, y: 200 }); await down(2, { x: 460, y: 200 });
  for (let i = 1; i <= 6; i++) { await move(1, { x: 380 - i * 20, y: 200 }); await move(2, { x: 460 + i * 20, y: 200 }); }
  await up(1); await up(2);
  assert.deepEqual(await page.evaluate(() => [Math.round(visualViewport.scale * 100), scrollX, scrollY]), [100, 0, 0], 'no zoom and no scroll');

  // A tablet held sideways has room for the bar under the picture. A thumb that misses a fight control must not land
  // on a button there: Restart ends the bout at once. Asked of the page itself, all round every control.
  const set = (id, change) => page.evaluate(([id, change]) => { const field = document.getElementById(id); Object.assign(field, change); field.dispatchEvent(new Event('change')); }, [id, change]);
  for (const [width, height] of [[1180, 745], [1024, 600]]) {
    await page.setViewportSize({ width, height });
    for (const size of ['small', 'medium', 'large']) for (const checked of [false, true]) {
      await set('touch-size', { value: size }); await set('touch-mirrored', { checked });
      await page.waitForTimeout(150); await steps(3);
      const near = await page.evaluate(() => {
        const footer = document.querySelector('.arena-footer').getBoundingClientRect(), found = new Set();
        const controls = [...document.querySelectorAll('.tc-pad, .tc-button:not([hidden])')].map(el => [el.dataset.action ?? 'pad', el.getBoundingClientRect()]);
        for (const [name, r] of controls) for (let beyond = 0; beyond <= 40; beyond += 4) for (let turn = 0; turn < 48; turn++) {
          const x = r.x + r.width / 2 + Math.cos(turn * Math.PI / 24) * (r.width / 2 + beyond), y = r.y + r.height / 2 + Math.sin(turn * Math.PI / 24) * (r.height / 2 + beyond);
          const button = document.elementFromPoint(x, y)?.closest('button');
          if (button && !button.closest('.touch-controls')) found.add(`${name} is beside #${button.id}`);
        }
        return { controls: controls.length, footer: footer.height > 20 && footer.top < innerHeight, found: [...found] };
      });
      const label = `${width}x${height} ${size}${checked ? ' mirrored' : ''}`;
      assert.ok(near.controls >= 10 && near.footer, `${label}: the controls and the bar are both on the screen`);
      assert.deepEqual(near.found, [], `${label}: no other button is in a thumb's reach`);
    }
    await set('touch-size', { value: 'medium' }); await set('touch-mirrored', { checked: false }); await steps(3);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tablet-${width}.png` });
    // Both buttons of the bar are in the pause menu; without the touch controls they are back in the bar.
    await tap('.tc-pause');
    await paused();
    for (const id of ['start', 'overlay-restart']) assert.equal(await page.locator(`#${id}`).isVisible(), true, `the pause menu offers #${id}`);
    await tap('#start'); await steps(3);
    await page.keyboard.press('KeyJ'); await steps(3);
    for (const id of ['pause', 'reset']) assert.equal(await page.locator(`#${id}`).isVisible(), true, `#${id} is back for a keyboard`);
    await page.touchscreen.tap(width / 2, 200); await steps(3);
  }

  // Local versus with one controller connected: the card says whose it is, and only a finger on a fight control moves it.
  await page.setViewportSize({ width: 568, height: 320 });
  await page.evaluate(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
    window.__pad = { index: 0, id: 'check', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.__pad], configurable: true });
  });
  await steps(3);
  await tap('.tc-pause');
  await paused();
  await tap('#overlay-select');
  await page.waitForFunction(() => document.getElementById('fight-view').hidden, null, { timeout: 10000 });
  await page.selectOption('#mode', 'versus');
  await tap('#start-fight');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
  await tap('#partner-confirm');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 120000 });
  await page.waitForFunction(() => /^Controller: player 1/.test(document.querySelector('.versus-hint').textContent), null, { timeout: 5000 });
  const line = await page.evaluate(() => { const r = document.querySelector('.versus-hint').getBoundingClientRect(); return { inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, seen: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.className }; });
  assert.deepEqual(line, { inside: true, seen: 'versus-hint' }, 'the line about the controller is readable');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/versus-card.png` });
  await tap('.versus-screen:not([hidden]) button');
  await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'fight' && window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 });
  /** Which of the two fighters is given something while a button of the controller is down. */
  const padPress = async () => {
    const from = await page.evaluate(() => { const button = window.__pad.buttons[5]; button.pressed = true; button.value = 1; return window.__qa.frames().length; });
    await steps(4);
    return page.evaluate(from => { const button = window.__pad.buttons[5]; button.pressed = false; button.value = 0; const masks = window.__qa.frames().slice(from); return [0, 1].map(player => masks.some(frame => frame[player] & ~window.__qa.A.block)); }, from);
  };
  assert.deepEqual(await padPress(), [true, false], 'after nothing but taps on menus the controller is player 1\'s');
  await page.touchscreen.tap(284, 150);
  await page.waitForFunction(() => document.querySelector('.tc-pad').getClientRects().length > 0, null, { timeout: 5000 });
  await steps(3);
  at = await controls();
  await down(1, at.block); await steps(3);
  assert.deepEqual(await padPress(), [false, true], 'with a finger on a fight control it is player 2\'s');
  await page.keyboard.press('KeyL'); await steps(3);
  assert.equal((await controls()).visible, true, 'player 2 hitting one of player 1\'s keys leaves the controls up');
  await up(1); await steps(2);

  assert.deepEqual(errors, []);
  console.log('PASS: the whole fight is playable by finger, and every touch lets go cleanly');
} finally {
  await phone.close();
}
