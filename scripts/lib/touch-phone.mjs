// A phone-sized page of the real game with real multi-touch (CDP touch events), for the touch checks.
import { createServer } from 'vite';

/** Start the dev server and open the game as a phone does, or as a computer without a touch screen. `save` runs in the page before the game loads. */
export async function openPhone(chromium, { width = 844, height = 390, save, touch = true } = {}) {
  // Without hot reload: another process saving a source file must not reload the page in the middle of a check.
  const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.QA_PORT) || 0, strictPort: !!process.env.QA_PORT, hmr: false, watch: null }, logLevel: 'error' });
  let browser;
  const close = async () => { await browser?.close(); await server.close(); };
  try {
    await server.listen();
    browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
    const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    if (save) await page.addInitScript(save.run, save.value);
    // Test hook only: fill the meter, move the fighters and read the action bits.
    await page.route(/\/src\/main\.ts(\?|$)/, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()) + '\nwindow.__qa = { state: () => state, A, frames: () => frames, boss: () => storyBoss };\n' });
    });
    const cdp = await context.newCDPSession(page);
    const fingers = new Map();
    const send = (type, points = fingers) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points].map(([id, p]) => ({ id, x: p.x, y: p.y, radiusX: 12, radiusY: 12 })) });
    const phone = {
      page, errors, close,
      down: async (id, p) => { fingers.set(id, p); await send('touchStart'); },
      move: async (id, p) => { fingers.set(id, p); await send('touchMove'); },
      /** Chromium lifts the points an end lists, and all of them when it lists none. */
      up: async id => { const p = fingers.get(id); fingers.delete(id); await send('touchEnd', new Map([[id, p]])); },
      cancel: async () => { fingers.clear(); await send('touchCancel'); },
      /** Every finger off the glass, whatever the page did meanwhile. */
      lift: async () => { fingers.clear(); await send('touchEnd'); },
      tap: async selector => { await page.locator(selector).first().tap(); },
      /** Where each touch control is on the screen now. */
      controls: () => page.evaluate(() => {
        const at = el => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; };
        const root = document.querySelector('.touch-controls');
        return { visible: !!root && !root.hidden && getComputedStyle(root).display !== 'none', pad: at(root.querySelector('.tc-pad')), ...Object.fromEntries([...root.querySelectorAll('.tc-button:not([hidden])')].map(el => [el.dataset.action, at(el)])) };
      }),
      /** Wait until the simulation has run n more frames. */
      steps: n => page.evaluate(n => new Promise(done => { const until = window.__qa.state().frame + n; const look = () => window.__qa.state().frame >= until ? done() : requestAnimationFrame(look); look(); }), n),
    };
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
    await page.waitForFunction(() => window.neonRelay && !document.querySelector('#start-fight').disabled, null, { timeout: 120000 });
    return phone;
  } catch (error) { await close(); throw error; }
}
/** A point on the direction pad, from -1 to 1 each way. */
export const onPad = (at, x, y) => ({ x: at.pad.x + x * at.pad.w * .36, y: at.pad.y + y * at.pad.h * .36 });
