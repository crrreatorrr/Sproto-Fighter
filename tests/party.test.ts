// Two friends of a party on their way into one duel (src/hub/party.ts): the real SDK on the hub that comes with it, the
// room on the stand-in of the duels, and of the page only what the module asks for. The pages themselves are looked at in
// scripts/party-browser.mjs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHubSdk } from '@metaverse/hub-sdk';
import { createMockHub, mockArrival, type MockHub, type MockPage } from '@metaverse/hub-sdk/mock';
import type { PartyRoom } from '../src/friendDialog';
import { connectHub } from '../src/hub/link';
import { createParty, type Doing } from '../src/hub/party';
import type { CardPlace } from '../src/hub/partyCard';
import { RoomDuel, type RoomView } from '../src/net/duelRoom';
import { pageHub } from '../src/net/hubCalls';
import { hubDuelSession, type DuelStart } from '../src/net/hubDuel';
import { PartyEntry } from '../src/net/partyEntry';
import { partyText } from '../src/net/partyTexts';
import { SIM_VERSION } from '../src/net/simVersion';
import { FakeDuelHub, OP, TICK_MS } from './fake-duel-hub';
import { pass as passDuels, socketsOf, wire, WireSocket } from './hub-page';
import { joinHubs } from './party-hub';

const GAME = 'sproto-fighter' as const;
let duels: FakeDuelHub, mock: MockHub | null;

/** As much of a browser's document as the card and the SDK need. */
class Box {
  id = ''; hidden = false; textContent = ''; className = ''; type = ''; dataset: Record<string, string> = {};
  parent: Box | null = null; focused = 0; onclick: (() => void) | null = null;
  setAttribute() {} append() {} focus() { this.focused++; }
  before(child: Box) { child.parent = this; } after(child: Box) { child.parent = this; }
}
let boxes: Box[];

beforeEach(() => {
  vi.useFakeTimers();
  duels = new FakeDuelHub({ sim: SIM_VERSION, fighters: ['rivet', 'vela'] });
  mock = null;
  wire(duels);
  boxes = [];
  const make = () => { const made = new Box(); boxes.push(made); return made; };
  const places = Object.fromEntries(['selection-view', 'start'].map(id => { const made = make(); made.id = id; return [id, made]; }));
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener() {}, removeEventListener() {}, createElement: make, getElementById: (id: string) => places[id] ?? null, querySelector: () => make() });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

async function pass(ms: number) {
  for (let at = 0; at < ms; at += TICK_MS) { mock?.realtime.tick(); await passDuels(duels, TICK_MS); }
}
async function trip(state?: 'ready' | 'wait' | 'solo' | 'ended') {
  const made = await mockArrival({ game: GAME, size: 2, state });
  mock = made.hub;
  joinHubs(mock, duels);
  return made;
}

/** One page of the game: what it would show, line by line, and the room it is in. */
async function open(tab: MockPage) {
  const link = await connectHub(createHubSdk(tab.env));
  const seen = { lines: [] as string[], views: [] as RoomView[], starts: [] as DuelStart[], over: [] as string[], cleared: 0, paused: 0, held: 0, freed: 0, went: 0, noTrip: 0, picks: [] as unknown[], again: [] as boolean[] };
  const page = {
    link, seen, doing: 'title' as Doing, place: 'select' as CardPlace | null, room: null as RoomDuel | null,
    screen: '' as '' | 'wait' | 'ask' | 'over' | 'room', alone: () => {}, answer: (_go: boolean | null) => {}, read: () => {}, leave: () => {},
    /** The player is asked by the browser whether to leave, and stays. */
    stays: false,
  };
  let entry: PartyEntry | null = null, at: PartyRoom | null = null;
  const show = (screen: typeof page.screen, text: string) => { page.screen = screen; if (text && seen.lines.at(-1) !== text) seen.lines.push(text); };
  const drop = () => { void page.room?.leave(); page.room = at = null; if (page.screen === 'room') page.screen = 'wait'; };
  /** What friendDialog.ts does when a room is over before its fight. */
  function ended(reason: string) {
    const last = at;
    if (!last) return;
    drop();
    if (entry?.over(reason)) return;
    last.over();
    seen.over.push(reason);
    show('over', partyText(reason, last.friend));
  }
  const party = createParty({
    dialog: {
      get isOpen() { return ['wait', 'ask', 'over'].includes(page.screen); },
      get asking() { return page.screen === 'ask'; },
      wait: (_title, text, alone) => { page.alone = alone; show('wait', text); },
      // As the real one: the question stays on the screen until something takes its place.
      ask: (_title, text) => new Promise(done => { show('ask', text); page.answer = done; }),
      enter(to) {
        const mine = entry = new PartyEntry(), { client, session } = hubDuelSession(null, 'http://127.0.0.1:7350', 'defaultkey', link.sdk.getSession!()!.token)!;
        at = to;
        seen.again.push(to.again);
        page.leave = () => { to.left(); entry?.refuse('match_ended'); drop(); };
        page.room = new RoomDuel(client, session, {
          onStart: start => { seen.starts.push(start); mine.arrive(); to.started(); }, onSignal() {}, onRelay() {},
          onOutcome: outcome => { if (seen.starts.length) party.fightOver(); else ended(outcome.reason); }, onError: error => ended((error as Error).message),
        }, { matchId: to.matchId, party: true, onRoom: view => { seen.views.push(view); if (view.inside && page.screen !== 'room') { show('room', ''); to.inside(); to.keep({ fighter: 'rivet', stage: 'dojo' }); mine.inside(); } } });
        void page.room.enter(false);
        return mine.done;
      },
      drop() { if (!entry?.open) return; entry.refuse('match_ended'); drop(); },
      over: (text, then) => { page.answer(null); page.read = () => { page.screen = ''; then?.(); }; show('over', text); },
      close: () => { page.answer(null); if (page.screen !== 'room') page.screen = ''; },
    },
    doing: () => page.doing, pause: () => { seen.paused++; }, clear: () => { if (page.stays) return false; seen.cleared++; page.doing = 'title'; return true; }, cardPlace: () => page.place,
    goToHub: () => { seen.went++; }, visitId: () => pageHub(() => link.sdk.getSession!()?.token).visitId(), pick: () => ({ fighter: 'rivet', stage: 'dojo' }), choose: pick => { seen.picks.push({ fighter: pick.fighter, stage: pick.stage }); },
    hold: () => { seen.held++; return () => { seen.freed++; }; }, noTrip: () => { seen.noTrip++; }, store: tab.env.session as Storage,
  });
  const arrived = party.arrive(link);
  return { page, seen, link, party, arrived, view: () => seen.views.at(-1) };
}
const bodies = (rpc: string, user?: string) => mock!.calls(rpc).filter(call => !user || call.userId === user).map(call => call.body);
const hellos = () => duels.sent.filter(message => message.op === OP.HELLO).map(message => message.body as { sim: string });

describe('two who came together', () => {
  it('the page knows its visit by the hub’s own number, which a reload keeps and another visit does not have', async () => {
    const { page, others } = await trip();
    const visit = async (tab: MockPage) => { const { sdk } = await connectHub(createHubSdk(tab.env)); return pageHub(() => sdk.getSession!()?.token).visitId(); };
    const first = await visit(page);
    expect(first).toMatch(/./);
    expect(await visit(page.reload())).toBe(first);
    expect(await visit(others[0])).not.toBe(first);
  });

  it('sends the simulation version, the same as in HELLO, and nothing else', async () => {
    const { page, others } = await trip();
    const ada = await open(page), bea = await open(others[0]);
    await pass(1500);
    expect(bodies('party.arrival')).toEqual([{ versions: { sim: SIM_VERSION } }, { versions: { sim: SIM_VERSION } }]);
    ada.page.room!.ready({ fighter: 'rivet', stage: 'dojo' });
    bea.page.room!.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(300);
    expect(hellos().map(hello => hello.sim)).toEqual([SIM_VERSION, SIM_VERSION]);
  });

  it('meet in one room without a code, and whoever started the trip has the first seat and the stage', async () => {
    const { page, others, travelId } = await trip();
    // The other one is there first.
    const bea = await open(others[0]);
    await pass(1500);
    expect(bea.view()).toEqual({ inside: true, other: null });
    const ada = await open(page);
    await pass(1500);
    expect(duels.matches.size).toBe(1);
    expect(ada.view()!.inside && ada.view()!.other).toBeTruthy();
    expect(bea.view()!.inside && bea.view()!.other).toBeTruthy();
    expect(bodies('party.arrived')).toEqual([{ travelId, ok: true }, { travelId, ok: true }]);
    ada.page.room!.ready({ fighter: 'rivet', stage: 'dojo' });
    bea.page.room!.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(300);
    expect(ada.seen.starts[0]).toMatchObject({ seat: 0, stage: 'dojo', fighters: ['rivet', 'vela'], wager: null });
    expect(bea.seen.starts[0]).toMatchObject({ seat: 1, stage: 'dojo' });
    expect(duels.calls.filter(call => call.id.includes('room'))).toEqual([]);
    expect(ada.seen.lines).toEqual(['Going into the duel with Player 2…']);
    expect(ada.seen.noTrip + bea.seen.noTrip + ada.seen.freed + bea.seen.freed).toBe(0);
  });

  it('wait for a room that is being made, and say so', async () => {
    const { page } = await trip('wait');
    const ada = await open(page);
    await pass(1000);
    expect(ada.seen.lines).toEqual(['Waiting for the room of your party…']);
    expect(ada.page.room).toBe(null);
    await pass(12_000);
    expect(ada.seen.lines).toEqual(['Waiting for the room of your party…', 'Going into the duel with Player 2…']);
    expect(ada.view()).toEqual({ inside: true, other: null });
  });

  it('show friends that the player is here, as long as the hub session lasts', async () => {
    const { page } = await trip();
    await open(page);
    await pass(1000);
    const first = bodies('social.beat').length;
    expect(first).toBeGreaterThan(0);
    await pass(50_000);
    expect(bodies('social.beat').length).toBeGreaterThan(first);
    mock!.fail('social.beat', 'session_closed', 9);
    await pass(60_000);
    const last = bodies('social.beat').length;
    await pass(100_000);
    expect(bodies('social.beat').length).toBe(last);
  });
});

describe('a player who has no duel to go to', () => {
  it('hears nothing about a party with a trip that everyone plays alone', async () => {
    const { page } = await trip('solo');
    const ada = await open(page);
    await pass(3000);
    expect(ada.seen).toMatchObject({ lines: [], noTrip: 1, views: [] });
    expect(ada.party.arriving).toBe(false);
  });

  it('hears nothing about a party after coming alone', async () => {
    mock = createMockHub();
    const ada = await open(mock.page(GAME, { hash: await mock.enter(GAME) }));
    await pass(3000);
    expect(bodies('party.arrival')).toHaveLength(1);
    // The title waited for the answer, and not a moment longer.
    expect(ada.seen).toMatchObject({ lines: [], noTrip: 1, views: [], cleared: 0, held: 1, freed: 1 });
  });

  it('without a hub nothing is asked, held or waited for: the game goes on in the same moment', async () => {
    mock = createMockHub();
    const alone = await open(mock.page(GAME));
    expect(alone.link.connected).toBe(false);
    expect(alone.seen).toMatchObject({ lines: [], noTrip: 1, held: 0 });
    await pass(60_000);
    expect(mock.calls()).toEqual([]);
    expect(alone.seen).toMatchObject({ lines: [], noTrip: 1, held: 0 });
  });

  it('a guest shows no sign of life and is asked nothing', async () => {
    mock = createMockHub({ player: { guest: true } });
    const guest = await open(mock.page(GAME, { hash: await mock.enter(GAME) }));
    expect(guest.link.connected).toBe(true);
    expect(guest.seen).toMatchObject({ noTrip: 1, held: 0 });
    await pass(60_000);
    expect([...bodies('party.arrival'), ...bodies('social.beat')]).toEqual([]);
  });

  it.each([['from before friends', []], ['with friends and without parties', ['friends.v1']]] as const)('a hub %s holds nothing up', async (_name, features) => {
    mock = createMockHub({ features: [...features] });
    const ada = await open(mock.page(GAME, { hash: await mock.enter(GAME) }));
    expect(ada.link.connected).toBe(true);
    expect(ada.seen).toMatchObject({ noTrip: 1, held: 0 });
    await pass(8000);
    expect(ada.seen).toMatchObject({ lines: [], noTrip: 1, held: 0 });
    expect(ada.party.arriving).toBe(false);
  });

  it('with a slow hub reads a line without a word about a party, and gets the menu with Play alone', async () => {
    mock = createMockHub();
    const tab = mock.page(GAME, { hash: await mock.enter(GAME) });
    // Every answer about the trip is lost on the way.
    mock.fail('party.arrival', 'offline', 99);
    const ada = await open(tab);
    expect(ada.seen.held).toBe(1);
    await pass(400);
    expect(ada.seen.lines).toEqual([]);
    await pass(200);
    expect(ada.seen.lines).toHaveLength(1);
    expect(ada.seen.lines[0]).not.toMatch(/party|friend/i);
    ada.page.alone();
    expect(ada.page.screen).toBe('');
    await pass(40_000);
    expect(ada.seen.lines).toHaveLength(1);
    expect(ada.page.screen).toBe('');
  });
});

describe('a hub that never answers', () => {
  async function silent() {
    mock = createMockHub();
    const tab = mock.page(GAME, { hash: await mock.enter(GAME) });
    mock.fail('party.arrival', 'offline', 99);
    const ada = await open(tab);
    await pass(35_000);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toMatch(/^The hub did not answer\./);
    expect(ada.seen.noTrip).toBe(0);
    return ada;
  }
  it('the game goes on as after coming alone, once the player has read that', async () => {
    const ada = await silent();
    ada.page.read();
    expect(ada.seen.noTrip).toBe(1);
  });
  it('but not over something that the player has begun', async () => {
    const ada = await silent();
    ada.page.doing = 'menu';
    ada.page.read();
    expect(ada.seen.noTrip).toBe(0);
  });
});

describe('a trip that does not lead into a duel', () => {
  it('is told once in this game’s own words, and not again after a reload', async () => {
    const { page } = await trip('ended');
    const ada = await open(page);
    await pass(500);
    expect(ada.seen.lines).toEqual(['The room of your party is closed.']);
    expect(ada.page.screen).toBe('over');
    ada.page.read();
    expect(ada.seen.noTrip).toBe(0);
    const again = await open(page.reload());
    await pass(500);
    expect(again.seen).toMatchObject({ lines: [], noTrip: 1 });
  });

  it('because the other one stayed: too few came', async () => {
    const { page } = await trip();
    await mock!.plaza('player-2').rpc('party.leave');
    const ada = await open(page);
    await pass(500);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toMatch(/did not come along/);
  });

  it('because the page is out of date: a reload tries again', async () => {
    const { page } = await trip();
    mock!.fail('party.arrival', { error: 'version_mismatch' }, 1);
    const ada = await open(page);
    await pass(500);
    expect(ada.seen.lines.at(-1)).toBe('This page is out of date. Reload it to join your party.');
    const again = await open(page.reload());
    await pass(1500);
    expect(again.view()?.inside).toBe(true);
  });

  it('because no room could be made: a reload tries again, also after some waiting', async () => {
    const { page } = await trip('wait');
    const ada = await open(page);
    await pass(1000);
    expect(ada.seen.lines).toEqual(['Waiting for the room of your party…']);
    mock!.fail('party.arrival', { error: 'room_failed' }, 20);
    await pass(40_000);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toBe('The hub could not make a room for your party.');
    mock!.fail('party.arrival', { error: 'room_failed' }, 0);
    const again = await open(page.reload());
    await pass(3000);
    expect(again.view()?.inside).toBe(true);
  });

  it('because the other one never came: clear words, and the menu', async () => {
    const { page } = await trip();
    const ada = await open(page);
    await pass(119_000);
    expect(ada.page.screen).toBe('room');
    await pass(3000);
    expect(ada.seen.over).toEqual(['join_timeout']);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toBe('Player 2 did not come in time, so the room closed.');
  });
});

describe('on the way into the room', () => {
  it('a lost connection is tried again with a new one, and the place is not given back', async () => {
    const { page, travelId } = await trip();
    WireSocket.cut.add('player-1');
    const ada = await open(page);
    await pass(5000);
    expect(ada.view()?.inside).toBe(false);
    expect(bodies('party.arrived')).toEqual([]);
    expect(ada.page.screen).toBe('wait');
    WireSocket.cut.clear();
    await pass(3500);
    expect(ada.view()?.inside).toBe(true);
    expect(bodies('party.arrived')).toEqual([{ travelId, ok: true }]);
    expect(ada.seen.again.every(again => !again)).toBe(true);
  });

  it('and after a minute the place goes back, with words about the connection', async () => {
    const { page, travelId } = await trip();
    WireSocket.cut.add('player-1');
    const ada = await open(page);
    await pass(64_000);
    expect(bodies('party.arrived')).toEqual([{ travelId, ok: false, code: 'rt_connect_failed' }]);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toMatch(/Check your connection/);
  });

  it('after a minute without any network a reload tries again: the hub has not heard that the place is free', async () => {
    const { page, travelId } = await trip();
    WireSocket.cut.add('player-1');
    mock!.fail('party.arrived', 'offline', 99);
    const ada = await open(page);
    await pass(66_000);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toMatch(/Check your connection/);
    WireSocket.cut.clear();
    mock!.fail('party.arrived', 'offline', 0);
    const again = await open(page.reload());
    await pass(3000);
    expect(again.view()?.inside).toBe(true);
    expect(bodies('party.arrived').at(-1)).toEqual({ travelId, ok: true });
  });

  it('and once the hub has heard it, a reload does not say the same again', async () => {
    const { page } = await trip();
    WireSocket.cut.add('player-1');
    await open(page);
    await pass(64_000);
    WireSocket.cut.clear();
    const again = await open(page.reload());
    await pass(3000);
    expect(again.seen).toMatchObject({ lines: [], views: [], noTrip: 1 });
  });

  it('a room that closed while this page was away: no word about a fight, which nobody began', async () => {
    const { page, others } = await trip();
    const ada = await open(page);
    await open(others[0]);
    await pass(1500);
    WireSocket.cut.add('player-1');
    socketsOf('player-1').forEach(socket => socket.drop());
    await pass(500);
    [...duels.matches.values()][0].cancel('join_timeout');
    await pass(1000);
    WireSocket.cut.clear();
    await pass(4000);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toBe('The room of your party is closed.');
  });

  it('a room that is over before the page is in it is asked for anew, and the place is not given back', async () => {
    const { page, others, travelId } = await trip();
    // The other one has asked for the room, and cannot get into it.
    WireSocket.cut.add('player-2');
    await open(others[0]);
    await pass(200);
    const [first] = duels.matches.values();
    first.cancel('server_error');
    const ada = await open(page);
    await pass(300);
    expect(ada.view()?.inside).toBe(false);
    expect(ada.page.screen).toBe('wait');
    await pass(8000);
    expect(bodies('party.arrived', 'player-1')).toEqual([{ travelId, ok: true }]);
    expect(duels.matches.size).toBe(2);
    expect([...duels.matches.values()][1].present.has('player-1')).toBe(true);
  });

  it('and when the other one had been in it, the trip is over', async () => {
    const { page, others } = await trip();
    await open(others[0]);
    await pass(1500);
    [...duels.matches.values()][0].cancel('server_error');
    const ada = await open(page);
    await pass(8000);
    expect(bodies('party.arrived', 'player-1')).toEqual([]);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toBe('The room of your party is closed.');
  });

  it('a fight that runs already is left, and reported as match_over', async () => {
    const { page, others, travelId } = await trip();
    const ada = await open(page), bea = await open(others[0]);
    await pass(1500);
    ada.page.room!.ready({ fighter: 'rivet', stage: 'dojo' });
    bea.page.room!.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(300);
    expect(ada.seen.starts).toHaveLength(1);
    socketsOf('player-1').forEach(socket => socket.drop());
    void ada.page.room!.leave();
    const again = await open(page.reload());
    await pass(3000);
    expect(bodies('party.arrived', 'player-1').at(-1)).toEqual({ travelId, ok: false, code: 'match_over' });
    expect(again.page.room).toBe(null);
    expect(again.seen.starts).toEqual([]);
    expect(socketsOf('player-1')).toEqual([]);
    expect(again.seen.lines.at(-1)).toBe('The duel of your party has already begun, and this page cannot join it any more.');
  });

  it('a reload before the fight leads back into the room, with the same picks, and the page knows that it was there', async () => {
    const { page, others } = await trip();
    const ada = await open(page);
    await open(others[0]);
    await pass(1500);
    expect(ada.seen.again).toEqual([false]);
    socketsOf('player-1').forEach(socket => socket.drop());
    const again = await open(page.reload());
    await pass(1500);
    expect(duels.matches.size).toBe(1);
    expect(again.view()?.inside && again.view()?.other).toBeTruthy();
    expect(again.seen.again).toEqual([true]);
    expect(again.seen.picks).toEqual([{ fighter: 'rivet', stage: 'dojo' }]);
  });

  it('after its fight a reload does not lead back', async () => {
    const { page, others } = await trip();
    const ada = await open(page), bea = await open(others[0]);
    await pass(1500);
    ada.page.room!.ready({ fighter: 'rivet', stage: 'dojo' });
    bea.page.room!.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(300);
    [...duels.matches.values()][0].close(0, 'verified');
    await pass(300);
    const again = await open(page.reload());
    await pass(5000);
    expect(again.seen).toMatchObject({ lines: [], views: [], noTrip: 1 });
  });
});

describe('Play alone', () => {
  it('ends the waiting at once, gives the place back, and a later answer counts no more', async () => {
    const { page, travelId } = await trip('wait');
    const ada = await open(page);
    await pass(1000);
    ada.page.alone();
    expect(ada.page.screen).toBe('');
    await pass(20_000);
    expect(bodies('party.stay')).toEqual([{ travelId }]);
    expect(bodies('party.arrived')).toEqual([]);
    expect(ada.seen.views).toEqual([]);
    expect(ada.seen.lines).toHaveLength(1);
    expect(ada.party.arriving).toBe(false);
  });

  it('just as the room answers: it is left again', async () => {
    const { page, travelId } = await trip();
    const ada = await open(page);
    // The page has asked to come in, and the answer is on its way.
    for (let i = 0; i < 400 && !duels.matches.size; i++) await Promise.resolve();
    while (!WireSocket.all.length) await vi.advanceTimersByTimeAsync(1);
    ada.page.alone();
    await pass(4000);
    expect(ada.page.room).toBe(null);
    expect([...duels.matches.values()][0].present.has('player-1')).toBe(false);
    expect(socketsOf('player-1')).toEqual([]);
    expect(bodies('party.stay')).toEqual([{ travelId }]);
    expect(bodies('party.arrived')).toEqual([]);
    expect(ada.page.screen).toBe('');
  });

  it('before the hub has answered at all: the place is given back once it does', async () => {
    const { page, travelId } = await trip();
    mock!.fail('party.arrival', 'offline', 2);
    const ada = await open(page);
    await pass(700);
    expect(ada.seen.lines).toHaveLength(1);
    ada.page.alone();
    await pass(8000);
    expect(bodies('party.stay')).toEqual([{ travelId }]);
    expect(ada.seen.views).toEqual([]);
    expect(ada.page.screen).toBe('');
  });

  it('between two tries: a fight that is begun then goes on, and nobody is asked about the duel again', async () => {
    const { page, travelId } = await trip();
    WireSocket.cut.add('player-1');
    const ada = await open(page);
    while (ada.page.room || !ada.seen.views.length) await pass(TICK_MS);
    ada.page.alone();
    ada.page.doing = 'loading';
    await pass(3000);
    ada.page.doing = 'fight';
    ada.party.frame();
    await pass(10_000);
    expect(ada.seen).toMatchObject({ lines: ['Going into the duel with Player 2…'], paused: 0 });
    expect(ada.page.screen).toBe('');
    expect(ada.party.arriving).toBe(false);
    expect(bodies('party.stay')).toEqual([{ travelId }]);
    expect(bodies('party.arrived')).toEqual([]);
  });

  it('when no trip is known the game goes on as after coming alone, once', async () => {
    mock = createMockHub();
    const tab = mock.page(GAME, { hash: await mock.enter(GAME) });
    mock.fail('party.arrival', 'offline', 1);
    const ada = await open(tab);
    await pass(700);
    expect(ada.seen).toMatchObject({ lines: ['Asking the hub how you came here…'], noTrip: 0 });
    ada.page.alone();
    expect(ada.seen.noTrip).toBe(1);
    await pass(8000);
    expect(ada.seen.noTrip).toBe(1);
  });

  it('and with a trip it does not: the player came for something else', async () => {
    const { page } = await trip('wait');
    const ada = await open(page);
    await pass(1000);
    ada.page.alone();
    await pass(8000);
    expect(ada.seen.noTrip).toBe(0);
  });

  it('leaving the room by its own button is the same, and a reload does not lead back', async () => {
    const { page, others } = await trip();
    const bea = await open(others[0]), ada = await open(page);
    await pass(1500);
    ada.page.leave();
    await pass(3000);
    expect(ada.page.room).toBe(null);
    expect(bea.view()).toEqual({ inside: true, other: null });
    const again = await open(page.reload());
    await pass(3000);
    expect(again.seen).toMatchObject({ lines: [], views: [], noTrip: 1 });
  });
});

describe('a player who has begun something already', () => {
  it('is asked first. No keeps it, and gives the place back', async () => {
    const { page, travelId } = await trip('wait');
    const ada = await open(page);
    ada.page.doing = 'fight';
    await pass(1000);
    // The waiting line does not come over a fight.
    expect(ada.seen.cleared).toBe(0);
    await pass(12_000);
    expect(ada.page.screen).toBe('ask');
    expect(ada.seen.paused).toBe(1);
    ada.page.answer(false);
    await pass(5000);
    expect(ada.seen).toMatchObject({ cleared: 0, views: [] });
    expect(bodies('party.stay')).toEqual([{ travelId }]);
    expect(ada.page.doing).toBe('fight');
  });

  it('and yes leads into the room', async () => {
    const { page } = await trip('wait');
    const ada = await open(page);
    ada.page.doing = 'fight';
    await pass(13_000);
    ada.page.answer(true);
    await pass(1500);
    expect(ada.seen.cleared).toBeGreaterThan(0);
    expect(ada.view()?.inside).toBe(true);
  });

  it('a search that finds somebody takes the question away, and that fight is not given up', async () => {
    const { page, travelId } = await trip('wait');
    const ada = await open(page);
    ada.page.doing = 'fight';
    await pass(13_000);
    expect(ada.page.screen).toBe('ask');
    ada.party.frame();
    expect(ada.page.screen).toBe('ask');
    ada.page.doing = 'online';
    ada.party.frame();
    expect(ada.page.screen).toBe('');
    await pass(25_000);
    expect(ada.seen).toMatchObject({ cleared: 0, views: [], paused: 1 });
    expect(bodies('party.arrived')).toEqual([{ travelId, ok: false, code: 'already_in_match' }]);
    expect(ada.page.screen).toBe('');
  });

  it('a question that was taken away is not a yes', async () => {
    const { page } = await trip('wait');
    const ada = await open(page);
    ada.page.doing = 'fight';
    await pass(13_000);
    ada.page.doing = 'online';
    ada.party.frame();
    // That fight is over at once, and the player has begun another one.
    ada.page.doing = 'fight';
    await pass(1000);
    expect(ada.seen).toMatchObject({ cleared: 0, views: [], paused: 1 });
    await pass(2000);
    expect(ada.page.screen).toBe('ask');
    expect(ada.seen.paused).toBe(2);
  });

  it.each([['somebody is found in the same moment', { doing: 'online' }], ['the player does not want to leave after all', { stays: true }]] as const)('yes does not lead away when %s', async (_name, then) => {
    const { page } = await trip('wait');
    const ada = await open(page);
    ada.page.doing = 'fight';
    await pass(13_000);
    Object.assign(ada.page, then);
    ada.page.answer(true);
    await pass(1500);
    expect(ada.seen).toMatchObject({ cleared: 0, views: [] });
    expect(ada.page.screen).toBe('');
  });

  it('who does not answer for a minute stays where they are', async () => {
    const { page } = await trip('wait');
    const ada = await open(page);
    ada.page.doing = 'fight';
    await pass(75_000);
    expect(ada.page.screen).toBe('over');
    expect(ada.seen.lines.at(-1)).toBe('You came too late for this trip with your party.');
    expect(ada.seen).toMatchObject({ cleared: 0, views: [] });
  });

  it('a fight that is just loading, or one against somebody else, is not disturbed', async () => {
    const { page, travelId } = await trip();
    mock!.fail('party.arrival', 'offline', 1);
    const ada = await open(page);
    ada.page.doing = 'online';
    await pass(5000);
    expect(ada.seen).toMatchObject({ lines: [], cleared: 0, paused: 0, views: [] });
    await pass(25_000);
    expect(bodies('party.arrived')).toEqual([{ travelId, ok: false, code: 'already_in_match' }]);
    ada.party.frame();
    expect(ada.seen.lines).toEqual([]);
    ada.page.doing = 'menu';
    ada.party.frame();
    expect(ada.seen.lines).toEqual(['You were still in another fight, so there was no way into the room of your party.']);
  });

  it('comes in as soon as that fight is over', async () => {
    const { page } = await trip();
    mock!.fail('party.arrival', 'offline', 1);
    const ada = await open(page);
    ada.page.doing = 'online';
    await pass(8000);
    ada.page.doing = 'title';
    await pass(4000);
    expect(ada.view()?.inside).toBe(true);
  });
});

describe('the card when the party goes on', () => {
  /** Two in this game after their duel, and the one who leads takes the party to another game. */
  async function onward(game: 'sproto-racer' | 'sproto-fighter' | 'sproto-coop-battle' = 'sproto-racer', members?: string[]) {
    const { page, others } = await trip('solo');
    await open(page);
    const bea = await open(others[0]);
    await pass(500);
    const { party } = await mock!.plaza('player-1').rpc<{ party: { travel: { travelId: string } } }>('party.travel', { game, ...(members ? { members } : {}) });
    bea.page.place = null;
    await pass(50_000);
    bea.party.frame();
    return { bea, travelId: party.travel.travelId };
  }
  // Every page makes a card of its own: the last one is Bea's.
  const mine = (id: string) => boxes.filter(one => one.id === id).at(-1)!;

  it('waits for a menu, never takes the focus, and Go leaves by the game’s own way', async () => {
    const { bea } = await onward();
    expect(mine('party-card').hidden).toBe(true);
    const { held } = bea.seen;
    bea.page.place = 'overlay';
    bea.party.frame();
    expect(mine('party-card').hidden).toBe(false);
    expect(boxes.some(one => one.textContent === 'Your party is going to Sproto Racer.')).toBe(true);
    expect(boxes.every(one => one.focused === 0)).toBe(true);
    // What stood there has moved: a press that was meant for it does not press the card.
    expect(bea.seen.held).toBe(held + 1);
    bea.party.frame();
    expect(bea.seen.held).toBe(held + 1);
    bea.page.place = null;
    bea.party.frame();
    expect(mine('party-card').hidden).toBe(true);
    bea.page.place = 'select';
    bea.party.frame();
    mine('party-go').onclick!();
    expect(bea.seen.went).toBe(1);
    expect(bodies('party.stay')).toEqual([]);
  });

  it('Stay here takes it away at once and tells the party', async () => {
    const { bea, travelId } = await onward();
    bea.page.place = 'select';
    bea.party.frame();
    mine('party-stay').onclick!();
    expect(mine('party-card').hidden).toBe(true);
    await pass(500);
    expect(bodies('party.stay')).toEqual([{ travelId }]);
    bea.party.frame();
    expect(mine('party-card').hidden).toBe(true);
    expect(bea.seen.went).toBe(0);
  });

  it('is not for somebody who is not taken along', async () => {
    const { bea } = await onward('sproto-coop-battle', ['player-1']);
    bea.page.place = 'select';
    bea.party.frame();
    expect(mine('party-card').hidden).toBe(true);
  });

  it('goes away with the hub session', async () => {
    const { bea } = await onward();
    bea.page.place = 'select';
    bea.party.frame();
    expect(mine('party-card').hidden).toBe(false);
    // The same player opens another game.
    await mock!.enter('sproto-arcade', { player: 'player-2', confirm: true });
    await bea.link.sdk.reportEvent('story_boss', { boss: 'vela' }, 'a-win').catch(() => undefined);
    await pass(200);
    expect(bea.link.endedText).not.toBe(null);
    bea.party.frame();
    expect(mine('party-card').hidden).toBe(true);
  });

  it('goes away when the trip is called off, and names a new duel in this game', async () => {
    const { bea } = await onward('sproto-fighter');
    bea.page.place = 'select';
    bea.party.frame();
    expect(boxes.some(one => one.textContent === 'Your party is starting a new duel here.')).toBe(true);
    await mock!.plaza('player-1').rpc('party.travel', { cancel: true });
    await pass(50_000);
    bea.party.frame();
    expect(mine('party-card').hidden).toBe(true);
  });
});
