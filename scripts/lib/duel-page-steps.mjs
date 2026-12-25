// What the browser checks of the online pages do and look at: a screen's faults, and a player with a finger, keys or a
// controller.
import assert from 'node:assert/strict';

/** Runs in the page: what is wrong with the screen as it stands, for a finger or a mouse. */
export function look() {
  const found = [], wide = innerWidth, tall = innerHeight;
  const scope = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#overlay:not([hidden])') ?? document.getElementById('app');
  const name = el => `${el.id || el.dataset.part || el.className || el.tagName} "${(el.textContent || '').trim().slice(0, 24)}"`;
  const outer = scope.getBoundingClientRect(), before = scope.scrollTop;
  if (scope.matches('dialog') && (outer.left < -.5 || outer.top < -.5 || outer.right > wide + .5 || outer.bottom > tall + .5)) found.push(`the dialog leaves the screen: ${[outer.left, outer.top, outer.right, outer.bottom].map(Math.round)}`);
  if (scope.matches('dialog') && scope.scrollWidth > scope.clientWidth + 1) found.push('the dialog scrolls sideways');
  const scrolls = el => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return true; return false; };
  // The fighter select and the result screen have checks of their own: here only what this feature adds to them.
  const mine = scope.matches('dialog') ? 'button, input' : '#duel-record, #mode, #start-fight, #overlay-fighter, #start, #overlay-select, #party-go, #party-stay';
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

export const part = name => `#friend-dialog [data-part=${name}]`;
export const text = (page, selector) => page.evaluate(s => document.querySelector(s)?.textContent ?? null, selector);
export const seen = (page, selector) => page.waitForFunction(s => { const el = document.querySelector(s); return !!el && !el.closest('[hidden]') && el.getClientRects().length > 0; }, selector, { timeout: 30000 });
export const says = (page, selector, pattern, timeout = 30000) => page.waitForFunction(([s, source]) => new RegExp(source).test(document.querySelector(s)?.textContent ?? ''), [selector, pattern.source], { timeout })
  .catch(async () => assert.match(String(await text(page, selector)), pattern));
/** Longer than the half second in which a new screen ignores presses. */
export const settle = page => page.waitForTimeout(650);

/**
 * Runs in the page before the game: a controller whose pressed button is `window.__pad`. With `window.__tap` the button
 * is down for one frame of the game, however long that frame takes: a menu repeats a direction that is held for 350 ms,
 * so on a slow computer a press of two frames would count twice.
 */
export const PAD = () => {
  let frame = null;
  navigator.getGamepads = () => {
    const now = document.timeline.currentTime;
    if (window.__tap && frame === null) frame = now;
    else if (window.__tap && now !== frame) { window.__pad = null; window.__tap = false; frame = null; }
    return [{ id: 'QA pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === window.__pad, touched: false, value: i === window.__pad ? 1 : 0 })) }];
  };
};
const BUTTON = { yes: 0, back: 1, start: 9, up: 12, down: 13, left: 14, right: 15 };
const KEY = { yes: 'Enter', back: 'Escape', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
/** A player who uses only `by`: touch, keys or pad. The last two go from control to control, and the one they press must be in sight. */
export function steer({ page }, by) {
  const tap = async button => { await page.evaluate(b => { window.__pad = b; window.__tap = true; }, button); await page.waitForFunction(() => !window.__tap, null, { timeout: 30000 }); };
  const push = async (...names) => { for (const name of names) if (by === 'keys') await page.keyboard.press(KEY[name]); else await tap(BUTTON[name]); };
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
