// Every menu on phone-sized screens, both ways up: nothing important off the screen or under something else, targets a
// finger can hit, text that can be read, and dialogs that fill the screen. PHONE_SHOTS=<folder> keeps the pictures.
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('SKIP: playwright not installed.'); process.exit(0); }
const { openPhone } = await import('./lib/touch-phone.mjs');
const problems = [], screens = new Set();
/** Runs in the page. What is wrong with the screen as it stands, for a finger at least `least` pixels tall. */
function look(least) {
  const wide = innerWidth, tall = innerHeight, found = [];
  const box = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width < 1 || r.height < 1 || s.visibility === 'hidden' || +s.opacity === 0 ? null : r; };
  const name = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '')) + ` "${(el.textContent || '').trim().slice(0, 24)}"`;
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1), overlay = document.querySelector('#overlay:not([hidden])'), versus = document.querySelector('.versus-screen:not([hidden]):not(.is-suspended)');
  const scope = dialog ?? overlay ?? versus ?? document.body;
  // Every panel around it that scrolls: a rail of zones lies inside the panel of settings.
  const scrollers = el => { const all = []; for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflow) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) all.push(p.getBoundingClientRect()); return all; };
  if (dialog) {
    const r = dialog.getBoundingClientRect();
    if (r.left > .5 || r.top > .5 || r.right < wide - .5 || r.bottom < tall - .5) found.push(`the dialog leaves an edge free: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (dialog.scrollWidth > dialog.clientWidth + 1) found.push('the dialog scrolls sideways');
  }
  for (const el of scope.querySelectorAll('button, select, input, textarea, a')) {
    const r = box(el);
    // The map's numbers are small on purpose: a tap near one counts (campaignMap.ts).
    if (!r || el.matches('.campaign-node')) continue;
    const target = el.matches('[type=checkbox]') ? (el.closest('label') ?? el).getBoundingClientRect() : r, inside = scrollers(el);
    if (target.height < least - .5) found.push(`${name(el)} is ${Math.round(target.height)}px tall`);
    if (el.matches('button') && el.scrollWidth > el.clientWidth + 2) found.push(`${name(el)} cuts its label off`);
    if (el.matches('select, input, textarea') && parseFloat(getComputedStyle(el).fontSize) < 16) found.push(`${name(el)} would make Safari zoom in`);
    if (!inside.length && (r.left < -1 || r.top < -1 || r.right > wide + 1 || r.bottom > tall + 1)) found.push(`${name(el)} is off the screen: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    if (el.disabled || x < 0 || y < 0 || x > wide || y > tall || inside.some(p => x < p.left || x > p.right || y < p.top || y > p.bottom)) continue;
    const top = document.elementFromPoint(x, y);
    if (top && !el.contains(top) && !top.contains(el) && !el.closest('label')?.contains(top)) found.push(`${name(el)} lies under ${name(top)}`);
  }
  // The menu rows are the narrowest: a label with a line too many runs over the frame of its button.
  for (const el of scope.querySelectorAll('.top-navigation button, .system-menu button')) {
    const r = box(el), label = document.createRange();
    if (!r) continue;
    label.selectNodeContents(el);
    const t = label.getBoundingClientRect(), room = Math.min(t.top - r.top, r.bottom - t.bottom);
    if (room < 4) found.push(`${name(el)} has ${room.toFixed(1)}px between its label and its frame`);
  }
  const words = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT), seen = new Set();
  while (words.nextNode()) {
    const el = words.currentNode.parentElement;
    // The captions on the touch buttons grow and shrink with the buttons (Controller settings > Size).
    if (!words.currentNode.textContent.trim() || seen.has(el) || el.matches('option, script, style, .campaign-node, .tc-label')) continue;
    seen.add(el);
    // Words at 0 are left out on purpose where the control beside them says enough.
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (box(el) && size > 0 && size < 12) found.push(`${name(el)} is ${size}px text`);
  }
  return found;
}
/** The header's buttons that a message covers, the ones too narrow for a finger, and the first choice when the header leaves it no room. */
const header = page => page.evaluate(() => {
  const toast = document.getElementById('hub-toast'), found = [];
  toast.innerHTML = '<b>Progress on this device</b> Added to your account.'; toast.hidden = false;
  const t = toast.getBoundingClientRect();
  for (const button of document.querySelectorAll('.top-navigation button')) {
    const r = button.getBoundingClientRect();
    if (!r.width) continue;
    if (r.width < 43.5) found.push(`#${button.id} is ${Math.round(r.width)}px wide`);
    if (r.left < t.right && r.right > t.left && r.top < t.bottom - 1 && r.bottom - 1 > t.top) found.push(`#${button.id} lies under a message`);
  }
  toast.hidden = true;
  const choice = document.getElementById('mode').getBoundingClientRect(), panel = document.querySelector('.selection-setup').getBoundingClientRect();
  if (choice.top < panel.top || choice.bottom > panel.bottom + .5) found.push(`#mode is cut off by ${Math.round(choice.bottom - panel.bottom)}px`);
  return found;
});
for (const [width, height] of [[844, 390], [568, 320], [390, 844]]) {
  const phone = await openPhone(chromium, { width, height }), { page, tap } = phone, size = `${width}x${height}`;
  try {
    const check = async screen => {
      await page.waitForTimeout(250);
      if (process.env.PHONE_SHOTS) await page.screenshot({ path: `${process.env.PHONE_SHOTS}/${size}-${screen}.png` });
      // The shortest phones may give up a few pixels.
      for (const problem of await page.evaluate(look, height < 330 ? 40 : 44)) problems.push(`${size} ${screen}: ${problem}`);
      screens.add(screen);
    };
    const visible = selector => page.waitForFunction(s => { const el = document.querySelector(s); return !!el && !el.closest('[hidden]') && el.getClientRects().length > 0; }, selector, { timeout: 90000 });
    // The most a menu can hold: a guest of the hub has Items and Create account.
    await page.evaluate(() => { document.getElementById('items').hidden = false; for (const button of document.querySelectorAll('[id$=sign-in]')) { button.hidden = false; button.textContent = 'Create account'; } });
    await check('fighter select');
    problems.push(...(await header(page)).map(problem => `${size} fighter select: ${problem}`));
    // Each phone has its own letters, and some are wider than those of this browser.
    for (const wider of [0, 1]) {
      const cut = await page.evaluate(wider => {
        const names = [...document.querySelectorAll('#selection-view .portrait-choice[data-fighter] .portrait-name')];
        for (const name of names) name.style.letterSpacing = wider ? `${parseFloat(getComputedStyle(name).letterSpacing) + wider}px` : '';
        const cut = names.filter(name => name.scrollHeight > name.clientHeight + 3 || name.getBoundingClientRect().top < name.closest('.portrait-choice').getBoundingClientRect().top).map(name => name.textContent);
        for (const name of names) name.style.letterSpacing = '';
        return cut;
      }, wider);
      if (cut.length) problems.push(`${size} fighter select${wider ? ', wider letters' : ''}: cuts off the names ${cut.join(', ')}`);
    }
    await tap('#settings'); await check('settings'); await tap('#close-settings');
    await tap('#controller-settings'); await check('controller settings');
    assert.equal(await page.evaluate(() => { const r = document.getElementById('touch-mode').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), true, `${size}: Controller settings opens at the touch controls`);
    await tap('#close-settings');
    // The hub's longest question; scripts/account-browser.mjs has the real way to it.
    await page.evaluate(async () => (await import('/src/hub/accountPrompts.ts')).showAccountPrompt(document.getElementById('account-dialog'), { title: 'Progress on this device', copy: 'Add progress from this device to a-name-of-24-letters-long? 248 story wins, 255 fighters. You can do this once for each game. If you choose Not mine, we will not ask again on this device.', yes: 'Add it', no: 'Not mine', later: 'Ask me later', accept() {}, decline() {} }, () => {}));
    await page.waitForFunction(() => document.activeElement?.dataset?.part === 'later');
    await check('account question'); await tap('#account-dialog [data-part=later]');
    // Every row there can be, with the longest words; scripts/account-browser.mjs has the real ones.
    await page.evaluate(async () => {
      const rows = Array.from({ length: 18 }, (_, i) => ({ id: `item-${i}`, name: 'A Name of 24 Letters Long', text: 'Beat the last boss of the Boss Gauntlet. Unlocks Autistophrenic Sprotagonist. One of the four for Error 333.', owned: i < 6, worn: i === 1, wearable: i < 3 }));
      (await import('/src/itemsDialog.ts')).createItemsDialog(document.getElementById('items-dialog'), { rows: () => rows, failed: true, busy: false, load: async () => {}, wear: async () => 'Your hub session has ended. Sign in again to change what you wear.' }, () => {}).open();
    });
    await check('items'); await tap('#items-dialog [data-item="item-0"]'); await check('items, refused');
    await tap('#items-dialog [data-part=close]');
    await tap('#story-worlds'); await visible('#partner-confirm'); await check('partner select');
    await tap('#partner-confirm'); await visible('.campaign-window'); await check('story map');
    // A tap on the whole map zooms in, and the rival's Challenge button stays in reach.
    await tap('.campaign-window');
    assert.equal(await page.evaluate(() => document.querySelector('.campaign').classList.contains('is-overview')), false, `${size}: a tap on the map zooms in`);
    await check('story map, zoomed'); await visible('.campaign-rival button');
    await tap('#journey-actions button:has-text("Continue story")'); await visible('.story-cutscene-line'); await check('scene');
    await tap('#journey-back'); await visible('.campaign-window'); await tap('#journey-actions button:has-text("Back to arena")');
    await tap('#start-fight'); await visible('#partner-confirm'); await tap('#partner-confirm');
    await visible('.versus-skip'); await check('versus card'); await tap('.versus-skip');
    await page.waitForFunction(() => window.neonRelay.snapshot().frame > 0, null, { timeout: 90000 });
    await check('fight');
    // The picture fills the height of a phone on its side, and the width of one held upright.
    const picture = await page.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return [r.width, r.height]; });
    assert.ok(width > height ? picture[1] >= height - 1 : picture[0] >= width - 1, `${size}: the fight picture is ${picture}`);
    await page.keyboard.press('Escape'); await visible('#overlay-select'); await check('pause menu');
    problems.push(...phone.errors.map(error => `${size}: ${error}`));
  } finally { await phone.close(); }
}
// The narrowest phone, held upright: as everybody sees the header who is not signed in, then with all it can hold.
const small = await openPhone(chromium, { width: 320, height: 568 });
try {
  for (const [who, items, text] of [['nobody signed in', false, 'Sign in'], ['a guest', true, 'Create account']]) {
    await small.page.evaluate(([items, text]) => { document.getElementById('items').hidden = !items; const button = document.getElementById('sign-in'); button.hidden = false; button.textContent = text; }, [items, text]);
    await small.page.waitForTimeout(250);
    if (process.env.PHONE_SHOTS) await small.page.screenshot({ path: `${process.env.PHONE_SHOTS}/320x568-${who}.png` });
    problems.push(...(await small.page.evaluate(look, 44)).concat(await header(small.page)).map(problem => `320x568 ${who}: ${problem}`));
  }
} finally { await small.close(); }
assert.deepEqual(problems, []);
console.log(`Phone menus: ${screens.size} screens at three sizes, nothing off the screen, covered, cut off or too small.`);
process.exit(0);
