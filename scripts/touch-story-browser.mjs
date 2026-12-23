// Story by finger alone on a phone-sized screen: the opening scene, the campaign map, a story fight, and a boss
// form, whose beam, ball and shield sit on the fight buttons.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { onPad, openPhone } = await import('./lib/touch-phone.mjs');
const phone = await openPhone(chromium);
try {
  const { page, errors, down, up, tap, controls, steps } = phone;
  const story = () => page.evaluate(() => window.neonRelay.storySnapshot());
  /** TOUCH_SHOTS=<folder> keeps a picture of each step. */
  const shot = name => process.env.TOUCH_SHOTS ? page.screenshot({ path: `${process.env.TOUCH_SHOTS}/${name}.png` }) : undefined;
  const shown = selector => page.locator(selector).first().isVisible();
  const fighting = () => page.waitForFunction(() => window.neonRelay.presentationSnapshot().phase === 'fight' && window.neonRelay.snapshot().frame > 0, null, { timeout: 90000 });
  /** Tap through the scenes and previews up to the fight, as a player would. */
  async function toFight() {
    for (const end = Date.now() + 90000; Date.now() < end; await page.waitForTimeout(150)) {
      const now = await story();
      if (now.active && !now.launching) break;
      if (now.launching) continue;
      for (const button of ['#journey-actions button:text-is("Skip cutscene")', '#journey-actions button']) if (await shown(button)) { await tap(button); break; }
    }
    if (await page.waitForFunction(() => !!document.querySelector('.versus-screen:not([hidden])') || window.neonRelay.snapshot().frame > 0, null, { timeout: 60000 }).then(() => shown('.versus-screen:not([hidden]) button'))) await tap('.versus-screen:not([hidden]) button');
  }
  /** Hold a button (and maybe the pad) for a few steps and report the action bits the game recorded. */
  async function press(action, pad) {
    const at = await controls(), from = await page.evaluate(() => window.__qa.frames().length);
    if (pad) await down(1, onPad(at, ...pad));
    if (action) { assert.ok(at[action], `${action} has a button`); await down(2, at[action]); }
    await steps(4);
    if (action) await up(2);
    if (pad) await up(1);
    await steps(4);
    return page.evaluate(from => { const masks = window.__qa.frames().slice(from).map(f => f[0]); return { any: masks.reduce((a, b) => a | b, 0), last: masks.at(-1), A: window.__qa.A }; }, from);
  }

  // A new player: story, partner, the map, the opening scene line by line, then the first fight.
  await tap('#story-worlds');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
  await tap('#partner-confirm');
  await page.waitForFunction(() => document.getElementById('journey-dialog').open, null, { timeout: 60000 });
  await tap('.campaign-rival button:not([disabled])');
  const scene = '#journey-actions button:text-is("Next")';
  await page.locator(scene).waitFor({ timeout: 20000 });
  await page.waitForFunction(() => /\b1 \/ \d/.test(document.querySelector('.story-cutscene').innerText), null, { timeout: 10000 });
  await shot('scene');
  await tap(scene);
  await page.waitForFunction(() => /\b2 \/ \d/.test(document.querySelector('.story-cutscene').innerText), null, { timeout: 10000 });
  await toFight();
  await fighting();
  assert.equal((await controls()).visible, true, 'the controls show in a story fight');
  let seen = await press('light', [1, 0]);
  assert.equal(seen.any & (seen.A.right | seen.A.light), seen.A.right | seen.A.light, 'steer and strike in a story fight');
  assert.equal(seen.last, 0);

  await shot('story-fight');

  // The campaign map: a tap on the whole map zooms in, and a tap near a small number picks that rival.
  const save = await page.evaluate(async () => {
    const { STORY_ENCOUNTERS, STORY_SAVE_KEY } = await import('/src/storyProgress.ts');
    const until = STORY_ENCOUNTERS.findIndex(e => e.opponent === 'nick');
    return [STORY_SAVE_KEY, JSON.stringify({ version: 3, cleared: STORY_ENCOUNTERS.slice(0, until).map(e => e.id), unlocked: ['highsproto', 'bront'], godModeUnlocked: false })];
  });
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), save);
  await page.reload();
  await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
  await tap('#story-worlds');
  await page.waitForFunction(() => !document.getElementById('partner-picker').hidden, null, { timeout: 60000 });
  await tap('#partner-confirm');
  await page.waitForFunction(() => document.getElementById('journey-dialog').open, null, { timeout: 60000 });
  await page.locator('.campaign-window').waitFor({ timeout: 20000 });
  const map = await page.locator('.campaign-window').boundingBox();
  await page.touchscreen.tap(map.x + map.width * .3, map.y + Math.min(map.height, 390 - map.y) * .5);
  await page.waitForFunction(() => !document.querySelector('.campaign').classList.contains('is-overview'), null, { timeout: 5000 });
  await page.waitForTimeout(300);
  await shot('map-zoomed');
  const chosen = () => page.evaluate(() => document.querySelector('.campaign-node[aria-pressed="true"]').textContent);
  const near = await page.evaluate(() => {
    const box = document.querySelector('.campaign-window').getBoundingClientRect();
    const nodes = [...document.querySelectorAll('.campaign-node')].map(el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, half: r.width / 2, name: el.textContent, chosen: el.getAttribute('aria-pressed') === 'true' }; });
    const inside = p => p.x > box.left + 12 && p.x < box.right - 12 && p.y > box.top + 12 && p.y < Math.min(box.bottom, innerHeight) - 24;
    // A spot just outside a number, closer to it than to any other one.
    for (const p of nodes.filter(p => !p.chosen && inside(p))) for (let turn = 0; turn < 8; turn++) {
      const reach = p.half + 4, spot = { x: p.x + Math.cos(turn * Math.PI / 4) * reach, y: p.y + Math.sin(turn * Math.PI / 4) * reach };
      if (inside(spot) && nodes.every(o => o === p || Math.hypot(o.x - spot.x, o.y - spot.y) > Math.max(reach + 3, o.half * 1.5))) return { ...spot, name: p.name };
    }
    return { count: nodes.filter(inside).length, half: nodes[0].half, box: [box.x, box.y, box.width, box.height] };
  });
  assert.ok(near.name, `a rival is in view on the zoomed map: ${JSON.stringify(near)}`);
  await page.touchscreen.tap(near.x, near.y);
  await page.waitForTimeout(200);
  assert.equal(await chosen(), near.name, 'a tap beside a number picks that rival');
  // Back to the one that can be challenged now.
  await tap('.campaign-current');
  await tap('.campaign-rival button:not([disabled])');
  await toFight();

  // Its boss form. The scenes before it have a Skip button; the first life ends the way any fight does.
  const skipScene = async until => { for (const end = Date.now() + 60000; Date.now() < end && !(await until()); await page.waitForTimeout(100)) if (await shown('button:text-matches("^skip", "i")')) await tap('button:text-matches("^skip", "i")').catch(() => {}); };
  await skipScene(() => page.evaluate(() => window.neonRelay.snapshot().frame > 0));
  await fighting();
  await page.evaluate(() => { window.__qa.state().fighters[1].hp = 0; });
  await skipScene(() => page.evaluate(() => !!window.__qa.boss()));
  await steps(5);
  assert.equal((await controls()).visible, true, 'the controls show in a boss form');
  await shot('boss');
  // Boss forms record the boss bits: moving and jumping keep theirs, the weapons have their own.
  const boss = await page.evaluate(async () => { const { bossFightInput } = await import('/src/storyBoss.ts'); const A = window.__qa.A; return { beam: bossFightInput(A.light), ball: bossFightInput(A.medium), shield: bossFightInput(A.heavy), up: A.up }; });
  for (const [action, bit] of [['light', boss.beam], ['medium', boss.ball], ['heavy', boss.shield]]) {
    await page.evaluate(() => { for (const f of window.__qa.state().fighters) f.hp = 1000; });
    seen = await press(action, [1, 0]);
    assert.equal(seen.any & bit, bit, `${action} works in a boss form`);
    assert.ok(seen.any & seen.A.right, 'and the pad still moves');
    assert.equal(seen.last, 0);
  }
  seen = await press(null, [0, -1]);
  assert.ok(seen.any & boss.up, 'the pad jumps in a boss form');
  assert.deepEqual(errors, []);
  console.log('PASS: story, map and a boss form are playable by finger');
} finally {
  await phone.close();
}
