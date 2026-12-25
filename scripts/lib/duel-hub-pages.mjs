// Real pages of the game against the stand-in hub (tests/fake-duel-hub.ts): its HTTP calls and its realtime socket are
// answered here, in this process, at the pace of the real one. Nothing leaves the computer.
import { createServer } from 'vite';

/** The dev server, the stand-in hub and a browser. */
export async function duelHub(chromium, setup = {}) {
  const server = await createServer({ server: { host: '127.0.0.1', port: Number(process.env.QA_PORT) || 0, strictPort: !!process.env.QA_PORT, hmr: false, watch: null }, logLevel: 'error' });
  let browser, clock;
  const close = async () => { clearInterval(clock); await browser?.close(); await server.close(); };
  try {
    await server.listen();
    const [{ FakeDuelHub, TICK_MS, OP }, game, { SIM_VERSION }] = await Promise.all(['/tests/fake-duel-hub.ts', '/src/net/serverEntry.ts', '/src/net/simVersion.ts'].map(file => server.ssrLoadModule(file)));
    browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
    const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
    const state = { hub: null, newHub: options => { state.hub = new FakeDuelHub({ sim: SIM_VERSION, fighters: game.PLAYABLE_FIGHTERS, game, ...setup, ...options }); return state.hub; } };
    state.newHub();
    let due = Date.now();
    clock = setInterval(() => { for (; due <= Date.now(); due += TICK_MS) state.hub.step(); }, TICK_MS / 2);

    /** One player's page, with these `recruits` of the story to choose from. `drop()` cuts its connection, `offline` keeps new ones from opening, `loseJoin` breaks it once between a join and its answer. */
    async function open(id, { name = id, width = 1280, height = 720, touch = false, query = '', script, recruits = [] } = {}) {
      const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      const errors = [], sockets = new Set();
      const token = `e30.${Buffer.from(JSON.stringify({ uid: id, usn: name, exp: 4102444800 })).toString('base64url')}.sig`;
      const session = { game: 'sproto-fighter', playerId: id, ranked: false, sid: id, token, effects: {}, relics: [], ticketsCapLeft: 0 };
      const player = {
        id, context, errors, offline: false, loseJoin: false,
        drop: async () => { for (const socket of [...sockets]) { sockets.delete(socket); socket.gone(); await socket.ws.close().catch(() => {}); } },
        page: null,
        /** Another page of the same player, or the same tab loaded anew (`page.reload()` keeps the tab's own storage). */
        tab: async () => {
          const page = await context.newPage();
          page.on('pageerror', error => errors.push(error.message));
          await page.goto(base + query);
          await player.ready(page);
          return page;
        },
        ready: (page = player.page) => page.waitForFunction(() => window.neonRelay && !/LOADING/.test(document.querySelector('#start-fight').textContent), null, { timeout: 120000 }),
        close: () => context.close(),
      };
      await context.route(url => !/^(127\.0\.0\.1|localhost)$/.test(url.hostname), route => route.abort());
      await context.addInitScript(value => { if (!sessionStorage.getItem('hub:sproto-fighter:session')) sessionStorage.setItem('hub:sproto-fighter:session', value); }, JSON.stringify(session));
      if (recruits.length) await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [`sproto-arena-story-v3@${id}`, JSON.stringify({ version: 3, cleared: [], unlocked: recruits, godModeUnlocked: false })]);
      if (script) await context.addInitScript(script);
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      await context.route(/:7350\/v2\//, async route => {
        const request = route.request();
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (player.offline || state.hub.silent) return route.abort().catch(() => {});
        const call = decodeURIComponent(new URL(request.url()).pathname.split('/').pop());
        // The rest of the hub, which this check does not need, answers nothing in particular.
        const { status, body } = call.startsWith('fighter.') || (call === 'leaderboard.top' && state.hub.setup.ranked) ? state.hub.rpc(id, call, JSON.parse(request.postData() || '"{}"'))
          // Only whether the player is a guest there (tests/fake-ranking.ts).
          : { status: 200, body: call === 'profile.get' && state.hub.ranking.guests.has(id) ? { features: ['identity.v1'], account: { name, guest: true } } : { payload: '{}' } };
        return route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
      });
      await context.routeWebSocket(/:7350\//, ws => {
        if (player.offline) { void ws.close(); return; }
        const wire = state.hub.connect(id, name, text => { if (sockets.has(socket)) ws.send(text); }, () => void ws.close());
        const socket = { ws, gone: () => wire.closed() };
        sockets.add(socket);
        ws.onMessage(raw => {
          if (!sockets.has(socket)) return;
          const lost = player.loseJoin && String(raw).includes('"match_join"');
          if (lost) { player.loseJoin = false; sockets.delete(socket); }
          wire.receive(String(raw));
          if (lost) { wire.closed(); void ws.close(); }
        });
        ws.onClose(() => { sockets.delete(socket); wire.closed(); });
      });
      player.page = await player.tab();
      return player;
    }
    return { base, state, OP, fighters: [...game.PLAYABLE_FIGHTERS], open, close };
  } catch (error) { await close(); throw error; }
}
