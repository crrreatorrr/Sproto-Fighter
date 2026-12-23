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
  // Only their pause button stays: a phone has no other.
  await page.keyboard.press('KeyJ');
  await pausable();
  await page.touchscreen.tap(422, 200);
  await page.waitForFunction(() => document.querySelector('.tc-pad').getClientRects().length > 0, null, { timeout: 5000 });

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
    // Both buttons of the bar are in the pause menu, and they stay out of the bar when something else than a finger is used.
    await tap('.tc-pause');
    await paused();
    for (const id of ['start', 'overlay-restart']) assert.equal(await page.locator(`#${id}`).isVisible(), true, `the pause menu offers #${id}`);
    await tap('#start'); await steps(3);
    await page.keyboard.press('KeyJ'); await steps(3);
    for (const id of ['pause', 'reset']) assert.equal(await page.locator(`#${id}`).isVisible(), false, `#${id} stays away on a tablet`);
    await pausable();
    await page.touchscreen.tap(width / 2, 200); await steps(3);
  }

  // Local versus with one controller connected. It is player 2's here, says so, and one button changes that.
  await page.setViewportSize({ width: 568, height: 320 });
  await page.evaluate(() => {
    window.__pad = { index: 0, id: 'check', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.__pad, window.__pad2 ?? null], configurable: true });
  });
  const frames = n => page.evaluate(n => new Promise(done => { const next = () => n-- > 0 ? requestAnimationFrame(next) : done(); next(); }), n);
  const hold = (index, on) => page.evaluate(([index, on]) => Object.assign(window.__pad.buttons[index], { pressed: on, value: +on }), [index, on]);
  const press = async index => { await hold(index, true); await frames(3); await hold(index, false); await frames(3); };
  const stick = x => page.evaluate(x => { window.__pad.axes[0] = x; }, x);
  const reads = (selector, label) => page.waitForFunction(([selector, label]) => { const el = document.querySelector(selector); return el.getClientRects().length > 0 && el.textContent === label; }, [selector, label], { timeout: 5000 });
  /** Whether a finger can hit all of this element where it is drawn. */
  const reachable = selector => page.evaluate(selector => { const el = document.querySelector(selector), r = el.getBoundingClientRect(); return r.height >= 40 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && [[.05, .5], [.5, .1], [.5, .9], [.95, .5]].every(([x, y]) => el.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y))); }, selector);
  /** Whether its words stay clear of the gems at both ends of its frame. */
  const framed = selector => page.evaluate(selector => { const el = document.querySelector(selector), r = el.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(el); const words = range.getBoundingClientRect(); return words.left >= r.left + r.width * .14 && words.right <= r.right - r.width * .14 && words.height <= r.height * .75; }, selector);
  const P1 = 'Controller: player 1. Change', P2 = 'Controller: player 2. Change', card = '.versus-screen:not([hidden])';
  /** The bits both fighters are given during the next steps, and whether the fight controls stayed on the screen. */
  const during = async (n, act = async () => undefined) => {
    const from = await page.evaluate(() => { window.__gone = 0; clearInterval(window.__look); window.__look = setInterval(() => { if (!document.querySelector('.tc-pad').getClientRects().length) window.__gone++; }, 8); return window.__qa.frames().length; });
    await act(); await steps(n);
    return page.evaluate(from => { clearInterval(window.__look); const { left, light } = window.__qa.A, masks = window.__qa.frames().slice(from), any = (player, bit) => masks.some(frame => frame[player] & bit); return { p1: [any(0, left) && 'walks', any(0, light) && 'attacks'].filter(Boolean), p2: [any(1, left) && 'walks', any(1, light) && 'attacks'].filter(Boolean), controlsGone: window.__gone }; }, from);
  };
  const fighting = async () => { await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'fight' && window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 }); await steps(2); };

  await steps(3);
  await tap('.tc-pause');
  await paused();
  assert.equal(await page.locator('#overlay-pads').isVisible(), false, 'a fight against the dummy says nothing about controllers');
  await tap('#overlay-select');
  await page.waitForFunction(() => document.getElementById('fight-view').hidden, null, { timeout: 10000 });
  await page.selectOption('#mode', 'versus');
  await tap('#start-fight');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
  await frames(5);
  // Player 2's controller starts the match; that must not make it player 1's.
  await press(0);
  if (await page.evaluate(() => !document.getElementById('partner-picker').hidden)) await tap('#partner-confirm');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 120000 });
  await reads('.versus-swap', P2);
  for (const [width, height] of [[568, 320], [844, 390], [390, 844], [1024, 768]]) {
    await page.setViewportSize({ width, height }); await frames(4);
    for (const selector of ['.versus-swap', '.versus-skip', '.tc-pause']) assert.equal(await reachable(selector), true, `${width}x${height}: ${selector} on the versus card can be tapped`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/card-${width}x${height}.png` });
  }
  await page.setViewportSize({ width: 568, height: 320 }); await frames(4);
  await tap('.versus-swap'); await reads('.versus-swap', P1);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await reads('.versus-swap', P2);
  await press(13); await press(0); await reads('.versus-swap', P1);
  await tap('.versus-swap'); await reads('.versus-swap', P2);
  await tap(`${card} .versus-skip`);
  await fighting();

  // Player 2 moves first and keeps the stick pushed; then player 1 lays a finger down. At the start, and after a Restart.
  const player2First = async when => {
    assert.deepEqual(await during(30, () => stick(-1)), { p1: [], p2: ['walks'], controlsGone: 0 }, `${when}: player 2 moves player 2, and the controls stay`);
    at = await controls();
    assert.deepEqual(await during(10, () => down(1, at.light)), { p1: ['attacks'], p2: ['walks'], controlsGone: 0 }, `${when}: player 1's finger works`);
    await up(1); await stick(0); await steps(3);
  };
  await player2First('first match');
  // One of player 1's keys hides the controls when no finger is down. One tap undoes it, though the key stays down.
  await page.keyboard.down('KeyL');
  await pausable();
  await page.touchscreen.tap(284, 150);
  await page.waitForFunction(() => document.querySelector('.tc-pad').getClientRects().length > 0, null, { timeout: 5000 });
  assert.equal((await during(30, async () => { for (let i = 0; i < 20; i++) await page.keyboard.down('KeyL'); })).controlsGone, 0, 'a repeating key does not hide them again');
  await page.keyboard.up('KeyL');

  // Player 2 pauses with Start. The pause menu has the same button, by touch, keyboard and controller.
  await press(9);
  await paused();
  await reads('#overlay-pads', P2);
  for (const [width, height] of [[568, 320], [390, 844], [1024, 768]]) {
    await page.setViewportSize({ width, height }); await frames(4);
    assert.deepEqual([await reachable('#overlay-pads'), await framed('#overlay-pads')], [true, true], `${width}x${height}: the button in the pause menu can be tapped and read`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pause-${width}x${height}.png` });
  }
  await page.setViewportSize({ width: 568, height: 320 }); await frames(4);
  await tap('#overlay-pads'); await reads('#overlay-pads', P1);
  await page.locator('#start').focus();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await reads('#overlay-pads', P2);
  await page.locator('#start').focus();
  await press(13); await press(0); await reads('#overlay-pads', P1);
  await tap('#start'); await steps(5);
  assert.deepEqual(await during(10, () => stick(-1)).then(({ p1, p2 }) => ({ p1, p2 })), { p1: ['walks'], p2: [] }, 'changed, the controller is player 1\'s');
  await stick(0); await pausable();
  await tap('.tc-pause'); await paused();
  await tap('#overlay-pads'); await reads('#overlay-pads', P2);
  await tap('#overlay-restart');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 10000 });
  await reads('.versus-swap', P2);
  await tap(`${card} .versus-skip`);
  await fighting();
  await player2First('after a Restart');

  // A second controller joins: it is player 1's, and the longer label still fits in both places.
  const BOTH = 'Controllers: first player 2, second player 1. Change';
  await page.evaluate(() => { window.__pad2 = { ...window.__pad, index: 1, axes: [0, 0, 0, 0], buttons: window.__pad.buttons.map(() => ({ pressed: false, value: 0 })) }; });
  await steps(3);
  assert.deepEqual(await during(10, () => page.evaluate(() => { window.__pad2.axes[0] = -1; })).then(({ p1, p2 }) => ({ p1, p2 })), { p1: ['walks'], p2: [] }, 'the second controller is player 1\'s');
  await page.evaluate(() => { window.__pad2.axes[0] = 0; });
  await tap('.tc-pause'); await paused(); await reads('#overlay-pads', BOTH);
  for (const [width, height] of [[568, 320], [390, 844], [1024, 768]]) {
    await page.setViewportSize({ width, height }); await frames(4);
    assert.deepEqual([await reachable('#overlay-pads'), await framed('#overlay-pads')], [true, true], `${width}x${height}: the button for two controllers can be tapped and read`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pause2-${width}x${height}.png` });
  }
  await tap('#overlay-restart');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 10000 });
  await reads('.versus-swap', BOTH);
  for (const [width, height] of [[1024, 768], [390, 844], [568, 320]]) {
    await page.setViewportSize({ width, height }); await frames(4);
    for (const selector of ['.versus-swap', '.versus-skip', '.tc-pause']) assert.equal(await reachable(selector), true, `${width}x${height}: ${selector} on the card for two controllers can be tapped`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/card2-${width}x${height}.png` });
  }

  assert.deepEqual(errors, []);
} finally {
  await phone.close();
}

// A computer without a touch screen, the touch controls always on and one controller: a mouse click on a control is
// player 1's, and does not give player 1's controller away (nothing on this screen could say so or change it back).
const computer = await openPhone(chromium, { width: 1280, height: 800, touch: false, save: { run: value => {
  localStorage.setItem('sproto-arena-touch', value);
  window.__pad = { index: 0, id: 'check', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [window.__pad], configurable: true });
}, value: JSON.stringify({ mode: 'on' }) } });
try {
  const { page, errors, controls, steps } = computer;
  assert.equal(await page.evaluate(() => navigator.maxTouchPoints), 0, 'this page has no touch screen');
  await page.selectOption('#mode', 'versus');
  await page.click('#start-fight');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
  await page.click('#partner-confirm');
  await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])'), null, { timeout: 120000 });
  await page.click('.versus-screen:not([hidden]) .versus-skip');
  await page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'fight' && window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 });
  const { light } = await controls(), masks = async (from, act) => { await act(); await steps(6); return page.evaluate(from => window.__qa.frames().slice(from), from); };
  const length = () => page.evaluate(() => window.__qa.frames().length), A = await page.evaluate(() => window.__qa.A);
  const clicked = await masks(await length(), async () => { await page.mouse.move(light.x, light.y); await page.mouse.down(); await steps(3); await page.mouse.up(); });
  assert.ok(clicked.some(([p1]) => p1 & A.light), 'the mouse presses the control');
  const walked = await masks(await length(), () => page.evaluate(() => { window.__pad.axes[0] = -1; }));
  assert.deepEqual([walked.some(([p1]) => p1 & A.left), walked.some(([, p2]) => p2 & A.left)], [true, false], 'the controller is still player 1\'s after the click');
  assert.deepEqual(errors, []);
  console.log('PASS: the whole fight is playable by finger, and every touch lets go cleanly');
} finally {
  await computer.close();
}
