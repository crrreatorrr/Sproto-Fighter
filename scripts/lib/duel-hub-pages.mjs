// Real pages of the game against the stand-in hub (tests/fake-duel-hub.ts): its HTTP calls and its realtime socket are
// answered here, in this process, at the pace of the real one. Nothing leaves the computer. For a trip with the party the
// SDK's own mock is the rest of the hub (tests/party-hub.ts).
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
    // `slow`: a promise that every answer of the mock waits for. `slowCalls`: the same for single calls, by their name.
    // `unlisted`: the hub's list of what it can do has no parties in it, as in a moment in which it cannot read a switch.
    const state = { hub: null, mock: null, slow: null, slowCalls: {}, unlisted: false, newHub: options => { state.hub = new FakeDuelHub({ sim: SIM_VERSION, fighters: game.PLAYABLE_FIGHTERS, game, ...setup, ...options }); return state.hub; } };
    state.newHub();
    /** Two friends whose party has just gone to this game: `{ page, others, travelId, hub }`, as in the SDK's mock. */
    const trip = async options => {
      const [{ mockArrival }, { joinHubs }] = await Promise.all(['@metaverse/hub-sdk/mock', '/tests/party-hub.ts'].map(file => server.ssrLoadModule(file)));
      const made = await mockArrival({ game: 'sproto-fighter', size: 2, ...options });
      state.mock = made.hub;
      joinHubs(made.hub, state.newHub());
      return made;
    };
    const mockHub = async options => { state.mock = (await server.ssrLoadModule('@metaverse/hub-sdk/mock')).createMockHub(options); state.newHub(); return state.mock; };
    /** Nakama's HTTP API over the mock's client. A refusal is a 200 with `error`, or the HTTP status it names. */
    async function fromMock(path, token, body) {
      const { client } = state.mock;
      try {
        if (path.endsWith('/authenticate/custom')) return { status: 200, body: await client.authenticateCustom(body.id, false, body.vars) };
        if (path.endsWith('/session/refresh')) return { status: 200, body: await client.sessionRefresh(body.token) };
        const call = decodeURIComponent(path.split('/').pop()), answer = await client.rpc(call, body, { token });
        if (state.unlisted && Array.isArray(answer?.features)) answer.features = answer.features.filter(feature => feature !== 'party.v1');
        // The hub may name another pause between two signs of life: a check need not wait 45 s for the next one.
        return { status: 200, body: call === 'social.beat' ? { ...answer, nextMs: 1500 } : answer };
      } catch (error) {
        if (!error.code) return null;
        return error.code === 'rpc_failed' ? { status: error.status ?? 500, body: { message: error.message } } : { status: 200, body: { ...error.details, error: error.code, message: error.message } };
      }
    }
    let due = Date.now();
    clock = setInterval(() => { for (; due <= Date.now(); due += TICK_MS) { state.hub.step(); state.mock?.realtime.tick(); } }, TICK_MS / 2);

    /**
     * One player's page, opened with the hub's `hash` when the mock is the hub, and with these `recruits` of the story to
     * choose from. `drop()` cuts its connection, `offline` keeps new ones from opening, `noSocket`
     * only its realtime ones (`refused` counts them), `loseJoin` breaks it once between
     * a join and its answer.
     */
    async function open(id, { name = id, width = 1280, height = 720, touch = false, query = '', script, recruits = [], hash = null } = {}) {
      const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
      const errors = [], sockets = new Set();
      const token = `e30.${Buffer.from(JSON.stringify({ uid: id, usn: name, exp: 4102444800 })).toString('base64url')}.sig`;
      const session = { game: 'sproto-fighter', playerId: id, ranked: false, sid: id, token, effects: {}, relics: [], ticketsCapLeft: 0 };
      const player = {
        id, context, errors, offline: false, noSocket: false, refused: 0, loseJoin: false,
        drop: async () => { for (const socket of [...sockets]) { sockets.delete(socket); socket.gone(); await socket.ws.close().catch(() => {}); } },
        page: null,
        /** Another page of the same player, or the same tab loaded anew (`page.reload()` keeps the tab's own storage). */
        tab: async () => {
          const page = await context.newPage();
          page.on('pageerror', error => errors.push(error.message));
          await page.goto(base + query + (hash ?? ''));
          await player.ready(page);
          return page;
        },
        ready: (page = player.page) => page.waitForFunction(() => window.neonRelay && !/LOADING/.test(document.querySelector('#start-fight').textContent), null, { timeout: 120000 }),
        close: () => context.close(),
      };
      await context.route(url => !/^(127\.0\.0\.1|localhost)$/.test(url.hostname), route => route.abort());
      if (hash === null) await context.addInitScript(value => { if (!sessionStorage.getItem('hub:sproto-fighter:session')) sessionStorage.setItem('hub:sproto-fighter:session', value); }, JSON.stringify(session));
      if (recruits.length) await context.addInitScript(([key, save]) => localStorage.setItem(key, save), [`sproto-arena-story-v3@${id}`, JSON.stringify({ version: 3, cleared: [], unlocked: recruits, godModeUnlocked: false })]);
      if (script) await context.addInitScript(script);
      // Test hook only: whether the page still asks the hub about a party.
      await context.route(/\/src\/main\.ts(\?|$)/, async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()) + '\nwindow.__arriving = () => party.arriving;\n' });
      });
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      await context.route(/:7350\/v2\//, async route => {
        const request = route.request();
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (player.offline || state.hub.silent) return route.abort().catch(() => {});
        const call = decodeURIComponent(new URL(request.url()).pathname.split('/').pop());
        if (hash !== null && !call.startsWith('fighter.')) {
          await state.slow;
          await state.slowCalls[call];
          const answer = await fromMock(new URL(request.url()).pathname, (request.headers().authorization ?? '').replace(/^Bearer /, ''), JSON.parse(request.postData() || '{}'));
          return answer ? route.fulfill({ status: answer.status, headers, contentType: 'application/json', body: JSON.stringify(answer.body) }).catch(() => {}) : route.abort().catch(() => {});
        }
        // The rest of the hub, which this check does not need, answers nothing in particular.
        const { status, body } = call.startsWith('fighter.') || (call === 'leaderboard.top' && state.hub.setup.ranked) ? state.hub.rpc(id, call, JSON.parse(request.postData() || '"{}"'))
          // Only whether the player is a guest there (tests/fake-ranking.ts).
          : { status: 200, body: call === 'profile.get' && state.hub.ranking.guests.has(id) ? { features: ['identity.v1'], account: { name, guest: true } } : { payload: '{}' } };
        return route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) }).catch(() => {});
      });
      await context.route(`${base}hub/`, route => route.fulfill({ contentType: 'text/html', body: '<title>hub</title>' }));
      await context.routeWebSocket(/:7350\//, ws => {
        if (player.offline || player.noSocket) { player.refused++; void ws.close(); return; }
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
    return { base, state, OP, TICK_MS, fighters: [...game.PLAYABLE_FIGHTERS], open, trip, mockHub, close };
  } catch (error) { await close(); throw error; }
}
