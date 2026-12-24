import { afterEach, describe, expect, it, vi } from 'vitest';
import { HubLink, connectHub } from '../src/hub/link';
import { isFighterAvailable } from '../src/hub/roster';
import { HubDuel, hubDuelSession } from '../src/net/hubDuel';
import { OnlineMatch } from '../src/net/onlineMatch';
import { HubSdkError, SESSION_ENDED_TEXT, beginHubVisit, createHubSdk, type HubSdk, type HubSessionState } from '@metaverse/hub-sdk';
import { createMockHub, type MockHub, type MockPage } from '@metaverse/hub-sdk/mock';

/**
 * Shaped like the vendored SDK (vendor/hub-sdk/src/live.ts): `reportEvent` resolves `{ granted }` or `{}`
 * and nothing else, so the Tickets a boss paid are visible only through `getTicketBalance`.
 * `pays` is what the server credits per boss event; `balanceFails` makes the balance call reject.
 */
function fakeSdk(granted?: string, pays = 0, balanceFails = false): HubSdk & { calls: string[] } {
  const calls: string[] = [];
  let balance = 40;
  return {
    calls,
    redeemTicket: vi.fn(),
    init: vi.fn(),
    reportEvent: vi.fn(async (eventId: string, data: { boss?: string }) => {
      calls.push(data.boss ? `${eventId}:${data.boss}` : eventId);
      if (data.boss) balance += pays;
      return granted && !data.boss ? { granted } : {};
    }),
    submitScore: vi.fn(),
    earnTickets: vi.fn(async (amount: number, reason: string) => { calls.push(`${reason}:${amount}`); return { balance, capped: false }; }),
    exchange: vi.fn(),
    spendTickets: vi.fn(),
    sellItem: vi.fn(),
    getTicketBalance: vi.fn(async () => {
      if (balanceFails) throw new Error('offline');
      return { balance, sessionCapLeft: 200, dailyCapLeft: 1000, serverTime: 0 };
    }),
    exit: vi.fn(),
  } as unknown as HubSdk & { calls: string[] };
}

const win = { winner: 0, mode: 'cpu', storyWorld: 1, stage: 'yacht', fighter: 'rivet' };

describe('HubLink', () => {
  it('reports nothing when standalone', async () => {
    const sdk = fakeSdk('tidebreaker_belt');
    const link = new HubLink(sdk);
    link.attach(null);
    expect(await link.onRoundEnd(win)).toBe(false);
    expect(sdk.calls).toEqual([]);
  });

  it('claims the Belt, adds it to the visit, and never sends the refused fighter_win earn', async () => {
    const sdk = fakeSdk('tidebreaker_belt');
    const link = new HubLink(sdk);
    link.attach({ playerId: 'p', ranked: false, relics: ['cones_tip'], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
    const notes: string[] = [];
    expect(await link.onRoundEnd(win, (t) => notes.push(t))).toBe(true);
    expect(sdk.calls).toEqual(['fighter.story_level_complete']);
    expect(sdk.earnTickets).not.toHaveBeenCalled();
    expect(link.relics).toEqual(['cones_tip', 'tidebreaker_belt']);
    expect(notes).toEqual(['Relic: Tidebreaker Belt']);
  });

  it('keeps a Breakwater Coin from the hub visit so it can unlock Pissing Sproto', async () => {
    const sdk = fakeSdk('tidebreaker_belt');
    const link = new HubLink(sdk);
    link.attach({ playerId: 'p', ranked: false, relics: ['breakwater_coin'], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
    expect(link.relics).toEqual(['breakwater_coin']);
    expect(isFighterAvailable('sproto3152', false, link.relics)).toBe(true);
    expect(await link.onRoundEnd(win)).toBe(true);
    expect(link.relics).toEqual(['breakwater_coin', 'tidebreaker_belt']);
  });

  it('says nothing when the Belt was already owned and no boss was beaten', async () => {
    const sdk = fakeSdk();
    const link = new HubLink(sdk);
    link.attach({ playerId: 'p', ranked: false, relics: ['tidebreaker_belt'], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
    const notes: string[] = [];
    expect(await link.onRoundEnd(win, (t) => notes.push(t))).toBe(false);
    expect(notes).toEqual([]);
  });

  it('reports a story boss and shows the Tickets that reached the balance', async () => {
    const sdk = fakeSdk(undefined, 20);
    const link = new HubLink(sdk);
    link.attach({ playerId: 'p', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
    const notes: string[] = [];
    await link.onRoundEnd({ ...win, storyWorld: null, storyRival: 'vela', chapter: 7, skill: 9 }, (t, sub) => notes.push(`${t} | ${sub}`));
    expect(sdk.calls).toEqual(['fighter.boss_defeated:vela']);
    expect(notes).toEqual(['+20 Tickets | Story boss defeated · Balance 60']);
    expect(link.balance).toBe(60);
  });

  it('is honest when a boss has already paid today', async () => {
    const sdk = fakeSdk(undefined, 0);
    const link = new HubLink(sdk);
    link.attach({ playerId: 'p', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
    const notes: string[] = [];
    await link.onRoundEnd({ ...win, storyWorld: null, storyRival: 'nick' }, (t, sub) => notes.push(`${t} | ${sub}`));
    expect(notes).toEqual(['Boss defeated | No Tickets credited: each boss pays once per day · Balance 40']);
  });

  it('makes no claim about payment when the balance cannot be read', async () => {
    const sdk = fakeSdk(undefined, 20, true);
    const link = new HubLink(sdk);
    link.attach({ playerId: 'p', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
    const notes: string[] = [];
    await link.onRoundEnd({ ...win, storyWorld: null, storyRival: 'vela' }, (t, sub) => notes.push(`${t} | ${sub}`));
    expect(sdk.calls).toEqual(['fighter.boss_defeated:vela']);
    expect(notes).toEqual(['Boss defeated | Reported to the hub']);
  });

  it('sends nothing at all for an ordinary CPU win', async () => {
    const sdk = fakeSdk();
    const link = new HubLink(sdk);
    link.attach({ playerId: 'p', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
    expect(await link.onRoundEnd({ ...win, storyWorld: null })).toBe(false);
    expect(sdk.calls).toEqual([]);
  });

  it('says what a refused or unsent boss report means for the Tickets, not a raw error code', async () => {
    const cases: [unknown, string][] = [
      [new HubSdkError('daily_ticket_cap', 'daily_ticket_cap', undefined, 0), 'Boss defeated | No Tickets credited: today\'s Ticket limit is reached'],
      [new HubSdkError('session_ticket_cap', 'session_ticket_cap', undefined, 0), 'Boss defeated | No Tickets credited: this visit\'s Ticket limit is reached'],
      [new TypeError('Failed to fetch'), 'Boss defeated | Tickets not confirmed yet: the report is kept and sent again when the hub is reachable'],
      // An SDK or a hub that does not say what it did with the report keeps it.
      [new HubSdkError('session_closed', 'session_closed'), 'Boss defeated | No Tickets yet: your hub session has ended. This win is kept and sent when you sign in again'],
      [new HubSdkError('bad_event', 'Event data must be an object'), 'Boss defeated | No Tickets credited: the hub refused the report (bad_event)'],
      // Hub SDK 0.12: a timed-out request has no status, and the outbox keeps it (and a too_soon refusal) queued.
      [new HubSdkError('timeout', 'request timed out', undefined, undefined, undefined, undefined, { timeoutMs: 15000 }), 'Boss defeated | Tickets not confirmed yet: the report is kept and sent again when the hub is reachable'],
      // Hub SDK 0.13: so is a refusal while the hub is in maintenance.
      [new HubSdkError('maintenance', 'maintenance'), 'Boss defeated | Tickets not confirmed yet: the report is kept and sent again when the hub is reachable'],
      [new HubSdkError('too_soon', 'too_soon'), 'Boss defeated | Tickets not confirmed yet: the report is kept and sent again when the hub is reachable'],
    ];
    for (const [error, expected] of cases) {
      const sdk = fakeSdk(undefined, 20);
      (sdk.reportEvent as ReturnType<typeof vi.fn>).mockRejectedValueOnce(error);
      const link = new HubLink(sdk);
      link.attach({ playerId: 'p', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
      const notes: string[] = [];
      await link.onRoundEnd({ ...win, storyWorld: null, storyRival: 'vela' }, (t, sub) => notes.push(`${t} | ${sub}`));
      expect(notes).toEqual([expected]);
    }
  });
});

const GAME = 'sproto-fighter' as const;
/** One page load of the game on the mock hub, in the order src/accountProgress.ts and src/main.ts use. */
async function load(page: MockPage) {
  const start = beginHubVisit(GAME, page.visit);
  return { start, link: await connectHub(createHubSdk(page.env)) };
}
const fromPlaza = async (hub: MockHub, player?: string) => hub.page(GAME, { hash: await hub.enter(GAME, player ? { player } : {}) });

describe('signing in from the game', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it.each([['this host', '', '/hub/'], ['another host', 'https://hub.example.test/hub/', 'https://hub.example.test/hub/']])('goes to the hub’s sign-in, not to the plaza, and Return to hub still goes to the plaza (hub on %s)', (_, address, plaza) => {
    vi.stubEnv('VITE_HUB_URL', address);
    const went: string[] = [], held = new Map<string, string>();
    const storage = { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) };
    const location = { host: 'play.example.test', hostname: 'play.example.test', origin: 'https://play.example.test', pathname: '/sproto-fighter/', search: '?qa=1', hash: '', assign: (url: string) => void went.push(url) };
    vi.stubGlobal('window', { location, history: { replaceState() {}, state: null }, sessionStorage: storage, localStorage: storage });
    vi.stubGlobal('location', location); vi.stubGlobal('document', { pointerLockElement: null, referrer: '' });
    vi.stubGlobal('sessionStorage', storage); vi.stubGlobal('localStorage', storage);
    const link = new HubLink();
    link.signIn();
    expect(went.at(-1)!.replace(/state=[\w-]{43}$/, 'state=…')).toBe(`${plaza}#signin=sproto-fighter&state=…`);
    link.exitHub();
    expect(went.at(-1)).toBe(`${plaza}#from=sproto-fighter`);
    expect(went).toHaveLength(2);
  });

  it('brings the player back signed in, at the address they left', async () => {
    const hub = createMockHub({ player: { name: 'kenji' } });
    const page = hub.page(GAME, { search: '?perf=1', hash: '#x=1' });
    const alone = await load(page);
    expect(alone.start.kind).toBe('none');
    expect([alone.link.connected, alone.link.signedIn, alone.link.account]).toEqual([false, false, null]);
    alone.link.signIn();
    const back = page.reload(await hub.signIn(page.left()!));
    const { start, link } = await load(back);
    expect(start.kind).toBe('signed_in');
    expect([link.connected, link.signedIn, link.account?.name]).toEqual([true, true, 'kenji']);
    expect(back.address()).toBe('/sproto-fighter/?perf=1#x=1');
  });

  it('goes on as before when the player presses Back on the hub', async () => {
    const hub = createMockHub({ player: { name: 'kenji' } });
    const page = hub.page(GAME, { search: '?perf=1' });
    (await load(page)).link.signIn();
    const back = page.reload(await hub.signIn(page.left()!, { cancel: true }));
    const { start, link } = await load(back);
    expect([start.kind, link.connected, link.error]).toEqual(['cancelled', false, null]);
    expect(back.address()).toBe('/sproto-fighter/?perf=1');
  });

  it('counts a guest as linked but not signed in, and an older hub’s visit as signed in', async () => {
    const guest = createMockHub({ player: { name: 'guest-1', guest: true } });
    const { link } = await load(await fromPlaza(guest));
    expect([link.connected, link.signedIn, link.account?.guest]).toEqual([true, false, true]);
    expect(link.signInText).toBe('Create account');
    // Once the session is over there is no guest to make an account of: the way back is to sign in.
    await guest.enter('sproto-racer');
    await link.onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' });
    await vi.waitFor(() => expect(link.endedText).not.toBeNull());
    expect(link.signInText).toBe('Sign in');
    const old = createMockHub({ features: [] });
    const visit = (await load(await fromPlaza(old))).link;
    expect([visit.connected, visit.signedIn, visit.account]).toEqual([true, true, null]);
  });
});

describe('the end of a hub session', () => {
  const endings: [string, (hub: MockHub, sdk: HubSdk) => Promise<unknown>, HubSessionState, 'saved' | 'device'][] = [
    ['expired', async hub => hub.advance(6 * 3_600_000 + 1000), { status: 'ended', reason: 'expired', savesContinue: true }, 'saved'],
    ['superseded', async hub => hub.enter('sproto-racer'), { status: 'ended', reason: 'superseded', savesContinue: true }, 'saved'],
    ['signed_out', async hub => hub.plaza().rpc('account.sign_out'), { status: 'ended', reason: 'signed_out', savesContinue: false }, 'device'],
    // A hub from before 0.17.0 gives no reason.
    ['closed', async (hub, sdk) => { hub.fail('session.event', 'session_closed'); void sdk; }, { status: 'ended', reason: 'closed', savesContinue: true }, 'saved'],
  ];
  it.each(endings)('%s: says so once, keeps the win for the next session, and offers Sign in', async (reason, end, state, kind) => {
    const text = SESSION_ENDED_TEXT[kind];
    const hub = createMockHub(reason === 'closed' ? { features: [] } : {});
    const page = await fromPlaza(hub);
    const { link } = await load(page);
    const seen: (string | null)[] = [];
    link.onSessionEnd(ended => seen.push(ended));
    expect([link.signedIn, link.endedText]).toEqual([true, null]);
    await end(hub, link.sdk);
    const notes: string[] = [];
    await link.onRoundEnd({ ...win, storyWorld: null, storyRival: 'vela' }, (t, sub) => notes.push(`${t} | ${sub}`));
    expect(link.sdk.sessionState!()).toEqual(state);
    expect(notes).toEqual(['Boss defeated | No Tickets yet: your hub session has ended. This win is kept and sent when you sign in again']);
    expect(link.endedText).toBe(text);
    expect(link.savesStopped).toBe(kind === 'device' ? text : null);
    expect(seen).toEqual([text]);
    expect(link.signedIn).toBe(false);
    expect(hub.player().tickets[GAME] ?? 0).toBe(0);

    // The next sign-in sends what waited, once.
    link.signIn();
    const back = page.reload(reason === 'closed' ? await hub.enter(GAME) : await hub.signIn(page.left()!));
    const next = (await load(back)).link;
    expect([next.signedIn, next.endedText]).toEqual([true, null]);
    expect(hub.player().tickets[GAME]).toBe(20);
  });

  it('is known at once on a page that loads after it', async () => {
    const hub = createMockHub();
    const page = await fromPlaza(hub);
    await load(page);
    await hub.enter('sproto-racer');
    const { link } = await load(page.reload());
    expect([link.connected, link.signedIn, link.endedText]).toEqual([true, false, SESSION_ENDED_TEXT.saved]);
    const seen: (string | null)[] = [];
    link.onSessionEnd(ended => seen.push(ended));
    expect(seen, 'a listener added late still hears it').toEqual([SESSION_ENDED_TEXT.saved]);
  });

  it('a page that loads after a sign-out plays on its own, and says so in words of its own', async () => {
    const hub = createMockHub();
    const page = await fromPlaza(hub);
    await load(page);
    await hub.plaza().rpc('account.sign_out');
    const { link } = await load(page.reload());
    expect([link.connected, link.signedIn, link.playerId, link.endedText]).toEqual([false, false, null, SESSION_ENDED_TEXT.loaded]);
  });

  it('leaves the online queue open while the account is still signed in, and closes it after a sign-out', async () => {
    for (const [end, open] of [[(hub: MockHub) => hub.enter('sproto-racer'), true], [(hub: MockHub) => hub.plaza().rpc('account.sign_out'), false]] as const) {
      const hub = createMockHub(), page = await fromPlaza(hub);
      const { link } = await load(page);
      const queue = () => hubDuelSession(page.env.session as unknown as Storage, 'http://127.0.0.1:7350', 'key');
      expect(queue()).not.toBeNull();
      await end(hub);
      await link.onRoundEnd({ ...win, storyWorld: null, storyRival: 'vela' }, () => {});
      expect(link.endedText).not.toBeNull();
      expect(queue() !== null).toBe(open);
    }
  });

  it('searches online with the SDK’s session where the browser keeps no storage', async () => {
    const { link } = await load(await fromPlaza(createMockHub()));
    vi.stubGlobal('window', { get sessionStorage() { throw new Error('blocked'); } });
    const connect = vi.spyOn(HubDuel.prototype, 'connect').mockResolvedValue(), queue = vi.spyOn(HubDuel.prototype, 'queue').mockResolvedValue();
    const search = async (hubToken?: string) => {
      const phases: string[] = [];
      await new OnlineMatch({ noHubText: 'no visit', hubToken, onPhase: (phase, detail) => phases.push(detail ?? phase), onStart() {}, onEvent() {}, onOutcome() {} }).queue({ wager: false, fighter: 'rivet', stage: 'ranch' });
      return phases;
    };
    try {
      expect(link.signedIn).toBe(true);
      expect(await search(link.sdk.getSession!()?.token)).toEqual(['queued']);
      expect(await search()).toEqual(['no visit']);
    } finally { connect.mockRestore(); queue.mockRestore(); vi.unstubAllGlobals(); }
  });

  it('says what a refused report means from what the SDK did with it, not from the code alone', async () => {
    const cases: [HubSdkError, string][] = [
      [new HubSdkError('session_closed', 'over', undefined, undefined, undefined, undefined, { queued: true, waiting: 1 }), 'Boss defeated | No Tickets yet: your hub session has ended. This win is kept and sent when you sign in again'],
      [new HubSdkError('session_closed', 'over', undefined, undefined, undefined, undefined, { queued: false }), 'Boss defeated | No Tickets credited: your hub session has ended'],
    ];
    for (const [error, expected] of cases) {
      const sdk = fakeSdk(undefined, 20);
      (sdk.reportEvent as ReturnType<typeof vi.fn>).mockRejectedValueOnce(error);
      const link = new HubLink(sdk);
      link.attach({ playerId: 'p', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
      const notes: string[] = [];
      await link.onRoundEnd({ ...win, storyWorld: null, storyRival: 'vela' }, (t, sub) => notes.push(`${t} | ${sub}`));
      expect(notes).toEqual([expected]);
    }
  });

  it('the Belt’s report says the same, not a raw error code', async () => {
    const hub = createMockHub();
    const { link } = await load(await fromPlaza(hub));
    await hub.enter('sproto-racer');
    const notes: string[] = [];
    await link.onRoundEnd(win, (t, sub) => notes.push(`${t} | ${sub}`));
    expect(notes).toEqual(['Hub | Your Tidebreaker Belt is saved. Sign in to receive it.']);
  });

  it('the Belt’s report without a network: it is kept, and nobody is told so who has the Belt', async () => {
    const report = async (relics: string[], error: unknown) => {
      const sdk = fakeSdk(), link = new HubLink(sdk), notes: string[] = [];
      (sdk.reportEvent as ReturnType<typeof vi.fn>).mockRejectedValueOnce(error);
      link.attach({ playerId: 'p', ranked: false, relics, effects: {}, ticketsCapLeft: 200, serverTime: 0 });
      expect(await link.onRoundEnd(win, (t, sub) => notes.push(`${t} | ${sub}`))).toBe(false);
      return notes;
    };
    const offline = new TypeError('Failed to fetch');
    expect(await report([], offline)).toEqual(['Hub | The hub did not answer. Your Tidebreaker Belt is saved and will be sent again.']);
    expect(await report(['tidebreaker_belt'], offline)).toEqual([]);
    expect(await report([], new HubSdkError('bad_event', 'Event data must be an object')), 'a refusal is not kept').toEqual(['Hub | Event data must be an object']);
  });
});
