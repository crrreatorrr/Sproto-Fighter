// A friend's room, from the code to the start of its fight, against the stand-in hub (tests/fake-duel-hub.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callHub, hubHasRooms, type CallHub } from '../src/net/hubCalls';
import { RoomDuel, type RoomView } from '../src/net/duelRoom';
import type { DuelOutcome, DuelStart } from '../src/net/hubDuel';
import { SIM_VERSION } from '../src/net/simVersion';
import { FakeDuelHub, OP } from './fake-duel-hub';
import { pass, player, socketsOf, wire, WireSocket } from './hub-page';

let hub: FakeDuelHub;
beforeEach(() => { vi.useFakeTimers(); hub = new FakeDuelHub({ sim: SIM_VERSION, fighters: ['rivet', 'vela'] }); wire(hub); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const calls = (uid: string): CallHub => { const { client, session } = player(uid); return (id, input) => callHub(client, session, id, input); };
async function create(uid: string) {
  const answer = await calls(uid)('fighter.room_create', { sim: SIM_VERSION });
  if (!answer.ok) throw new Error(answer.error);
  return answer.body as { code: string; matchId: string };
}

/** One page in a room, with everything it was told. */
function page(uid: string, matchId: string, code?: string) {
  const { client, session } = player(uid, `${uid}-name`);
  const seen = { views: [] as RoomView[], starts: [] as DuelStart[], ends: [] as DuelOutcome[], errors: [] as string[], renewed: 0 };
  const room = new RoomDuel(client, session, {
    onStart: start => seen.starts.push(start), onSignal() {}, onRelay() {}, onOutcome: end => seen.ends.push(end), onError: error => seen.errors.push(error.message),
  }, {
    matchId, onRoom: view => seen.views.push(view),
    renew: code === undefined ? undefined : () => { seen.renewed++; return calls(uid)('fighter.room_join', { code, sim: SIM_VERSION }); },
  });
  void room.enter(false);
  return { room, seen, view: () => seen.views.at(-1) };
}
async function both() {
  const { code, matchId } = await create('ada');
  const host = page('ada', matchId);
  await pass(hub, 100);
  await calls('bea')('fighter.room_join', { code, sim: SIM_VERSION });
  const friend = page('bea', matchId, code);
  await pass(hub, 100);
  return { code, matchId, host, friend, match: hub.matches.get(matchId)! };
}
const hellos = (uid: string) => hub.sent.filter(message => message.user === uid && message.op === OP.HELLO).map(message => message.body);

describe('a room before its fight', () => {
  it('shows the other player on both pages and sends no HELLO before Ready', async () => {
    const { host, friend, match } = await both();
    expect(host.view()).toEqual({ inside: true, other: 'bea-name' });
    expect(friend.view()).toEqual({ inside: true, other: 'ada-name' });
    await pass(hub, 5000);
    expect(hub.sent).toEqual([]);
    expect(match.phase).toBe('joining');
  });

  it('starts as soon as both are ready, with the host in the first seat and on the host stage', async () => {
    const { host, friend } = await both();
    host.room.ready({ fighter: 'rivet', stage: 'dojo' });
    await pass(hub, 3000);
    expect(host.seen.starts).toEqual([]);
    expect(hellos('ada')).toEqual([{ fighter: 'rivet', stage: 'dojo', sim: SIM_VERSION }]);
    friend.room.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(hub, 200);
    expect(host.seen.starts).toEqual([{ seat: 0, fighters: ['rivet', 'vela'], stage: 'dojo', names: ['ada-name', 'bea-name'], wager: null }]);
    expect(friend.seen.starts).toEqual([{ ...host.seen.starts[0], seat: 1 }]);
  });

  it('says Ready again after a lost connection, because the hub forgets it with every join', async () => {
    const { host, friend, match } = await both();
    host.room.ready({ fighter: 'rivet', stage: 'dojo' });
    await pass(hub, 100);
    expect(match.hello.has('ada')).toBe(true);
    socketsOf('ada')[0].drop();
    await pass(hub, 500);
    expect(hellos('ada')).toHaveLength(2);
    expect(host.view()).toEqual({ inside: true, other: 'bea-name' });
    friend.room.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(hub, 200);
    expect(host.seen.starts).toHaveLength(1);
  });

  it('is not ready after a reload, and finds the way back by the match id alone', async () => {
    const { host, friend, match, matchId } = await both();
    friend.room.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(hub, 100);
    socketsOf('bea')[0].drop();
    void friend.room.leave();
    const again = page('bea', matchId, undefined);
    await pass(hub, 300);
    expect(again.view()).toEqual({ inside: true, other: 'ada-name' });
    expect(match.hello.has('bea')).toBe(false);
    host.room.ready({ fighter: 'rivet', stage: 'dojo' });
    await pass(hub, 1000);
    expect(host.seen.starts).toEqual([]);
    again.room.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(hub, 100);
    expect(again.seen.starts).toHaveLength(1);
  });

  it('tells when the friend loses the connection and when they are back', async () => {
    const { host } = await both();
    WireSocket.cut.add('bea');
    socketsOf('bea')[0].drop();
    await pass(hub, 200);
    expect(host.view()).toEqual({ inside: true, other: null });
    WireSocket.cut.clear();
    await pass(hub, 3000);
    expect(host.view()).toEqual({ inside: true, other: 'bea-name' });
  });

  it('keeps trying to come back for the two minutes the hub keeps the room', async () => {
    const { code, matchId } = await create('ada');
    const host = page('ada', matchId);
    await pass(hub, 200);
    WireSocket.cut.add('ada');
    socketsOf('ada')[0].drop();
    await pass(hub, 60_000);
    expect(host.view()!.inside).toBe(false);
    expect(host.seen.errors).toEqual([]);
    WireSocket.cut.clear();
    await pass(hub, 3000);
    expect(host.view()!.inside).toBe(true);
    const joined = await calls('bea')('fighter.room_join', { code, sim: SIM_VERSION });
    expect(joined.ok).toBe(true);
  });

  it('gives up when the room must be closed by now', async () => {
    const { matchId } = await create('ada');
    const host = page('ada', matchId);
    await pass(hub, 200);
    WireSocket.cut.add('ada');
    socketsOf('ada')[0].drop();
    await pass(hub, 135_000);
    expect(host.seen.errors).toEqual(['offline']);
    expect(hub.matches.get(matchId)!.outcome).toMatchObject({ reason: 'room_closed' });
  });

  it('does not wait for the answer of a connection that has closed', async () => {
    const { matchId } = await create('ada');
    const host = page('ada', matchId);
    await pass(hub, 200);
    WireSocket.slam.add('ada');
    socketsOf('ada')[0].drop();
    await pass(hub, 4000);
    expect(host.view()).toEqual({ inside: false, other: null });
    WireSocket.slam.clear();
    await pass(hub, 1500);
    expect(host.view()).toEqual({ inside: true, other: null });
  });

  it('is told that the room is over when it comes back after that', async () => {
    const { matchId } = await create('ada');
    hub.run(125);
    const host = page('ada', matchId);
    await pass(hub, 300);
    expect(host.seen.errors).toEqual(['match_over']);
  });

  it('uses the code again when the place on the way has run out', async () => {
    const { code, matchId } = await create('ada');
    page('ada', matchId);
    await calls('bea')('fighter.room_join', { code, sim: SIM_VERSION });
    WireSocket.cut.add('bea');
    const friend = page('bea', matchId, code);
    // Refused connections use the code again and again; here even that does not get through.
    hub.silent = true;
    await pass(hub, 35_000);
    expect(hub.matches.get(matchId)!.players).toEqual(['ada']);
    hub.silent = false;
    WireSocket.cut.clear();
    await pass(hub, 3000);
    expect(friend.seen.renewed).toBeGreaterThan(0);
    expect(friend.view()).toEqual({ inside: true, other: 'ada' + '-name' });
  });

  it('passes on why the place is gone for good', async () => {
    const { code, matchId } = await create('ada');
    page('ada', matchId);
    await pass(hub, 100);
    await calls('bea')('fighter.room_join', { code, sim: SIM_VERSION });
    WireSocket.cut.add('bea');
    const friend = page('bea', matchId, code);
    hub.silent = true;
    await pass(hub, 32_000);
    hub.silent = false;
    await calls('cyd')('fighter.room_join', { code, sim: SIM_VERSION });
    await pass(hub, 3000);
    expect(friend.seen.errors).toEqual(['room_full']);
  });

  it('gets in although the answer to the first join was lost and the code has ended with it', async () => {
    const { code, matchId } = await create('ada');
    const host = page('ada', matchId);
    await pass(hub, 100);
    await calls('bea')('fighter.room_join', { code, sim: SIM_VERSION });
    WireSocket.lose.add('bea');
    const friend = page('bea', matchId, code);
    await pass(hub, 3000);
    expect(hub.codes.has(code)).toBe(false);
    expect(friend.seen.errors).toEqual([]);
    expect(friend.view()).toEqual({ inside: true, other: 'ada-name' });
    expect(host.view()).toEqual({ inside: true, other: 'bea-name' });
  });

  it('gets in the same way while a restart of the hub refuses every code', async () => {
    const { code, matchId } = await create('ada');
    page('ada', matchId);
    await pass(hub, 100);
    await calls('bea')('fighter.room_join', { code, sim: SIM_VERSION });
    WireSocket.lose.add('bea');
    const friend = page('bea', matchId, code);
    hub.maintenance = 1;
    await pass(hub, 3000);
    expect(friend.seen.errors).toEqual([]);
    expect(friend.view()).toEqual({ inside: true, other: 'ada-name' });
  });

  it('is told that no room has the code once neither the code nor the place is left', async () => {
    const { code, matchId } = await create('ada');
    page('ada', matchId);
    await pass(hub, 100);
    await calls('bea')('fighter.room_join', { code, sim: SIM_VERSION });
    WireSocket.cut.add('bea');
    const friend = page('bea', matchId, code);
    hub.silent = true;
    await pass(hub, 32_000);
    hub.silent = false;
    // Somebody else took the place and is in: the code has ended with that.
    await calls('cyd')('fighter.room_join', { code, sim: SIM_VERSION });
    page('cyd', matchId);
    await pass(hub, 100);
    WireSocket.cut.clear();
    await pass(hub, 3000);
    expect(friend.seen.errors).toEqual(['room_not_found']);
  });

  it.each([[true, ['open_elsewhere']], [false, []]])('does not take the place back from another tab of the same player (told of it: %s)', async (tellsReplaced, errors) => {
    hub.setup.tellsReplaced = tellsReplaced;
    const { matchId, host, match } = await both();
    const second = page('ada', matchId);
    await pass(hub, 500);
    expect(host.seen.errors).toEqual(errors);
    expect(second.view()).toEqual({ inside: true, other: 'bea-name' });
    const place = match.present.get('ada');
    await pass(hub, 5000);
    // The first page is closed: that takes nothing from the second one.
    await host.room.leave();
    await pass(hub, 5000);
    expect(match.present.get('ada')).toBe(place);
    expect(second.seen.errors).toEqual([]);
    expect(second.view()).toEqual({ inside: true, other: 'bea-name' });
  });

  it('cannot join a fight that has begun without it', async () => {
    const { host, friend, matchId } = await both();
    host.room.ready({ fighter: 'rivet', stage: 'dojo' });
    friend.room.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(hub, 200);
    expect(friend.seen.starts).toHaveLength(1);
    void friend.room.leave();
    const late = page('bea', matchId);
    await pass(hub, 200);
    expect(late.seen.errors).toEqual(['match_over']);
    expect(late.seen.starts).toEqual([]);
  });

  it.each([
    ['nobody comes', 601, 'join_timeout'],
  ])('ends with the hub reason when %s', async (_, seconds, reason) => {
    const { matchId } = await create('ada');
    const host = page('ada', matchId);
    await pass(hub, seconds * 1000);
    expect(host.seen.ends).toMatchObject([{ status: 'cancelled', reason }]);
    expect(host.seen.errors).toEqual([]);
  }, 60_000);

  it('ends when a second room is made', async () => {
    const { matchId } = await create('ada');
    const host = page('ada', matchId);
    await pass(hub, 200);
    await create('ada');
    await pass(hub, 200);
    expect(host.seen.ends).toMatchObject([{ status: 'cancelled', reason: 'room_closed' }]);
  });

  it('notices a dead connection that never closes', async () => {
    const { host, friend } = await both();
    socketsOf('ada')[0].deaf = true;
    await pass(hub, 13_000);
    expect(socketsOf('ada').filter(socket => !socket.deaf)).toHaveLength(1);
    expect(host.view()).toEqual({ inside: true, other: 'bea-name' });
    expect(host.seen.errors).toEqual([]);
    expect(friend.view()).toEqual({ inside: true, other: 'ada-name' });
  });

  it('leaves without a word and without coming back', async () => {
    const { host, friend } = await both();
    await host.room.leave();
    await pass(hub, 5000);
    expect(socketsOf('ada')).toHaveLength(0);
    expect(host.seen.errors).toEqual([]);
    expect(friend.view()).toEqual({ inside: true, other: null });
  });

  it('is a duel like any other once it has started: a lost connection does not say HELLO again', async () => {
    const { host, friend, match } = await both();
    host.room.ready({ fighter: 'rivet', stage: 'dojo' });
    friend.room.ready({ fighter: 'vela', stage: 'ranch' });
    await pass(hub, 200);
    socketsOf('ada')[0].drop();
    await pass(hub, 1500);
    expect(match.present.has('ada')).toBe(true);
    expect(hellos('ada')).toHaveLength(1);
    expect(host.seen.errors).toEqual([]);
  });
});

describe('what the hub knows', () => {
  it('finds the rooms without making one', async () => {
    expect(await hubHasRooms(calls('ada'))).toBe(true);
    expect(hub.matches.size).toBe(0);
    expect(hub.calls.map(call => call.answer.error)).toEqual(['version_mismatch', 'version_mismatch']);
  });
  it('knows an older hub from one that does not answer', async () => {
    const older = new FakeDuelHub({ sim: SIM_VERSION, rooms: false });
    WireSocket.hub = older; wire(older);
    expect(await hubHasRooms(calls('ada'))).toBe(false);
    older.silent = true;
    expect(await hubHasRooms(calls('ada'))).toBe(null);
  });
});

describe('the way into the room of a party', () => {
  /** One try, as the SDK wants it: it decides about the next one. */
  function come(uid: string, matchId: string) {
    const { client, session } = player(uid, `${uid}-name`), ends: string[] = [], views: RoomView[] = [], outcomes: DuelOutcome[] = [];
    const room = new RoomDuel(client, session, { onStart() {}, onSignal() {}, onRelay() {}, onOutcome: end => outcomes.push(end), onError: error => ends.push((error as Error).message) }, { matchId, party: true, onRoom: view => views.push(view) });
    void room.enter(false);
    return { room, ends, views, outcomes };
  }
  it('ends with the first refusal, in a word that the SDK knows', async () => {
    const match = hub.partyRoom(['ada', 'bea']);
    const third = come('cy', match.id), nowhere = come('ada', 'gone.node');
    await pass(hub, 200);
    expect(third.ends).toEqual(['not_a_player']);
    expect(nowhere.ends).toEqual(['match_not_found']);
    match.cancel('join_timeout');
    const late = come('ada', match.id);
    await pass(hub, 200);
    // The room was over before this page was in it. `match_over` would give the place up for good.
    expect(late.ends).toEqual(['match_ended']);
    await pass(hub, 5000);
    expect([third, nowhere, late].map(page => page.ends.length)).toEqual([1, 1, 1]);
  });
  it('ends when the connection does not open, and does not try again by itself', async () => {
    const match = hub.partyRoom(['ada', 'bea']);
    WireSocket.cut.add('ada');
    const page = come('ada', match.id);
    await pass(hub, 500);
    WireSocket.cut.clear();
    await pass(hub, 5000);
    expect(page.ends).toEqual(['rt_connect_failed']);
    expect(match.present.size).toBe(0);
  });
  it('once in it, a lost connection is repaired as in any room', async () => {
    const match = hub.partyRoom(['ada', 'bea']), page = come('ada', match.id);
    await pass(hub, 200);
    socketsOf('ada')[0].drop();
    await pass(hub, 500);
    expect(page.ends).toEqual([]);
    expect(page.views.at(-1)).toEqual({ inside: true, other: null });
  });
  it.each([['is over by then', (match: { cancel(reason: string): void }) => match.cancel('join_timeout'), 'match_ended'], ['is not there any more', () => { hub.matches.clear(); }, 'match_not_found'], ['is for others by then', (match: { players: string[] }) => { match.players[0] = 'cy'; }, 'not_a_player']] as const)('and when the room %s, the end is not called a fight', async (_name, close, reason) => {
    const match = hub.partyRoom(['ada', 'bea']), page = come('ada', match.id);
    await pass(hub, 200);
    WireSocket.cut.add('ada');
    socketsOf('ada')[0].drop();
    await pass(hub, 200);
    close(match);
    WireSocket.cut.clear();
    await pass(hub, 2000);
    expect(page.ends).toEqual([reason]);
  });
  it('and somebody taken out of the party stays until they leave', async () => {
    const match = hub.partyRoom(['ada', 'bea']), ada = come('ada', match.id), bea = come('bea', match.id);
    await pass(hub, 200);
    match.drop('bea');
    await pass(hub, 500);
    expect(match.phase).toBe('joining');
    void bea.room.leave();
    await pass(hub, 500);
    expect(ada.outcomes).toMatchObject([{ status: 'cancelled', reason: 'player_left' }]);
  });
});
