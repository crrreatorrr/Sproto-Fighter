// Online duel recovery and integrity on the client (QA 2026-12-07):
// - FIGHT-ON-004: the hub's ACK rewinds the server stream; a dropped socket reconnects and rejoins
//   the match instead of forfeiting; a silent socket is replaced.
// - FIGHT-ON-006: every input batch carries the input-log checks the hub compares.
// - FIGHT-004: a detected desync is reported to the hub and ends the match on screen.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Client, MatchData, Session } from '@heroiclabs/nakama-js';
import { HubDuel, OP } from '../src/net/hubDuel';
import { OnlineMatch } from '../src/net/onlineMatch';

type Sent = { matchId: string; op: number; data: string };

/** Fake Nakama sockets: each createSocket() makes a new one; the test drives connect/close/messages. */
function fakeHub(opts: { failJoins?: number; joinError?: string } = {}) {
  const sockets: ReturnType<typeof makeSocket>[] = [];
  let joins = 0;
  function makeSocket() {
    const socket = {
      sent: [] as Sent[],
      connected: false,
      disconnected: 0,
      onmatchdata: (_d: MatchData) => {},
      onmatchmakermatched: (_m: unknown) => {},
      ondisconnect: (_e: unknown) => {},
      connect: async () => { socket.connected = true; },
      disconnect(fire: boolean) { this.disconnected++; socket.connected = false; if (fire) socket.ondisconnect({}); },
      addMatchmaker: async () => ({ ticket: 't' }),
      removeMatchmaker: async () => undefined,
      joinMatch: async (matchId?: string) => {
        joins++;
        if (opts.failJoins && joins > 1 && joins - 1 <= opts.failJoins) throw new Error(opts.joinError ?? 'Match not found');
        return { match_id: matchId ?? 'm1' };
      },
      leaveMatch: async () => undefined,
      sendMatchState: async (matchId: string, op: number, data: string) => { socket.sent.push({ matchId, op, data }); },
      /** Deliver a server message on this socket. */
      deliver(op: number, body: unknown) {
        socket.onmatchdata({ match_id: 'm1', op_code: op, data: new TextEncoder().encode(JSON.stringify(body)) } as unknown as MatchData);
      },
      /** The connection drops (Nakama fires ondisconnect). */
      drop() { socket.connected = false; socket.ondisconnect({}); },
    };
    sockets.push(socket);
    return socket;
  }
  const client = { createSocket: () => makeSocket() } as unknown as Client;
  return { client, sockets, joins: () => joins };
}

const flush = async (n = 10) => { for (let i = 0; i < n; i++) await Promise.resolve(); };

async function joinedDuel(hub: ReturnType<typeof fakeHub>, handlers: Partial<ConstructorParameters<typeof HubDuel>[2]> = {}) {
  const events: string[] = [];
  const duel = new HubDuel(hub.client, { user_id: 'u1' } as Session, {
    onStart() {}, onSignal() {}, onRelay() {}, onOutcome() { events.push('outcome'); },
    onError: e => events.push('error:' + (e instanceof Error ? e.message : String(e))),
    onReconnecting: () => events.push('reconnecting'),
    onReconnected: () => events.push('reconnected'),
    ...handlers,
  });
  await duel.connect(false);
  await duel.queue({ wager: false, fighter: 'rivet', stage: 'ranch' });
  hub.sockets[0]!.onmatchmakermatched({ match_id: 'm1' });
  await flush();
  expect(duel.currentMatchId).toBe('m1');
  return { duel, events };
}

describe('hub ACK and input checks (FIGHT-ON-004, FIGHT-ON-006)', () => {
  it('passes the hub ACK on and sends checks with every input batch', async () => {
    const hub = fakeHub();
    const acks: number[] = [];
    const { duel } = await joinedDuel(hub, { onAck: have => acks.push(have) });
    hub.sockets[0]!.deliver(OP.ACK, { have: 42 });
    expect(acks).toEqual([42]);
    duel.sendInputs(10, [1, 2], [[59, 123]]);
    duel.sendInputs(12, [3], []);
    const inputs = hub.sockets[0]!.sent.filter(s => s.op === OP.INPUTS).map(s => JSON.parse(s.data));
    expect(inputs).toEqual([{ start: 10, masks: [1, 2], checks: [[59, 123]] }, { start: 12, masks: [3], checks: [] }]);
  });
});

describe('a dropped hub socket mid-match (FIGHT-ON-004)', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('reconnects and rejoins the same match instead of failing', async () => {
    const hub = fakeHub();
    const { duel, events } = await joinedDuel(hub);
    hub.sockets[0]!.drop();
    await flush(30);
    expect(events).toEqual(['reconnecting', 'reconnected']);
    expect(hub.sockets).toHaveLength(2);
    expect(hub.joins()).toBe(2);
    duel.sendInputs(0, [0], []);
    expect(hub.sockets[1]!.sent.map(s => s.op)).toContain(OP.INPUTS);
    // Messages on the new socket still arrive.
    const acks: number[] = [];
    (duel as unknown as { handlers: { onAck?: (h: number) => void } }).handlers.onAck = h => acks.push(h);
    hub.sockets[1]!.deliver(OP.ACK, { have: 7 });
    expect(acks).toEqual([7]);
  });

  it('keeps trying for a few seconds, then reports the loss', async () => {
    vi.useFakeTimers();
    const hub = fakeHub({ failJoins: 100, joinError: 'socket error' });
    const { events } = await joinedDuel(hub);
    hub.sockets[0]!.drop();
    for (let i = 0; i < 12; i++) { await vi.advanceTimersByTimeAsync(1000); }
    expect(events[0]).toBe('reconnecting');
    expect(events.at(-1)).toBe('error:disconnected from hub');
    expect(hub.joins()).toBeGreaterThan(3);
  });

  it('stops at once when the match is over on the hub', async () => {
    vi.useFakeTimers();
    const hub = fakeHub({ failJoins: 100, joinError: 'match_over' });
    const { events } = await joinedDuel(hub);
    hub.sockets[0]!.drop();
    await vi.advanceTimersByTimeAsync(100);
    expect(events).toEqual(['reconnecting', 'error:disconnected from hub']);
  });

  it('does not reconnect after the outcome or after leaving', async () => {
    const hub = fakeHub();
    const { duel, events } = await joinedDuel(hub);
    hub.sockets[0]!.deliver(OP.OUTCOME, { status: 'settled', reason: 'verified', winnerSeat: 0 });
    hub.sockets[0]!.drop();
    await flush(30);
    expect(events).toEqual(['outcome', 'error:disconnected from hub']);
    expect(hub.sockets).toHaveLength(1);
    const again = fakeHub();
    const second = await joinedDuel(again);
    await second.duel.leave();
    again.sockets[0]!.drop();
    await flush(30);
    expect(again.sockets).toHaveLength(1);
    expect(second.events).toEqual([]);
    void duel;
  });
});

describe('OnlineMatch recovery and desync (FIGHT-ON-004, FIGHT-004)', () => {
  const hooks = () => {
    const phases: [string, string | undefined][] = [];
    return { phases, hooks: { onPhase: (p: string, d?: string) => phases.push([p, d]), onStart() {}, onEvent() {}, onOutcome() {} } };
  };
  const start = { seat: 0 as const, fighters: ['rivet', 'vela'] as [string, string], stage: 'ranch', names: ['a', 'b'] as [string, string], wager: null };

  function begun() {
    const h = hooks();
    const match = new OnlineMatch(h.hooks as never, 2);
    const duel = { sent: [] as unknown[], desyncs: [] as unknown[], reconnects: 0, currentMatchId: 'm1',
      sendSignal() {}, sendRelay() {}, sendInputs(start: number, masks: number[], checks: unknown) { duel.sent.push({ start, masks, checks }); },
      sendDesync(d: unknown) { duel.desyncs.push(d); }, reconnect() { duel.reconnects++; return Promise.resolve(); }, leave: async () => undefined };
    (match as unknown as { duel: unknown }).duel = duel;
    (match as unknown as { begin(s: typeof start): void }).begin(start);
    (match as unknown as { peer: unknown }).peer = { send() {}, close() {}, kind: 'direct' };
    match.play();
    return { match, duel, phases: h.phases };
  }

  it('reports a desync to the hub once and stops the fight on screen', () => {
    const { match, duel, phases } = begun();
    match.session!.desync = { frame: 59, local: 1, remote: 2 };
    match.tick(0);
    match.tick(0);
    expect(duel.desyncs).toEqual([{ frame: 59, local: 1, remote: 2 }]);
    expect(phases.at(-1)).toEqual(['failed', 'desync']);
    const frame = match.session!.frame;
    match.tick(0);
    expect(match.session!.frame).toBe(frame);
  });

  it('streams with checks, rewinds on the hub ACK, and replaces a silent socket', () => {
    vi.useFakeTimers();
    try {
      const { match, duel } = begun();
      for (let i = 0; i < 12; i++) match.tick(0);
      const batches = duel.sent as { start: number; masks: number[]; checks: unknown }[];
      expect(batches.length).toBeGreaterThan(0);
      expect(Array.isArray(batches[0]!.checks)).toBe(true);
      // The hub holds only 1 frame: the next batch resends from there.
      (match as unknown as { receiveAck(h: number): void }).receiveAck(1);
      for (let i = 0; i < 6; i++) match.tick(0);
      expect(batches.at(-1)!.start).toBe(1);
      // No ACK for 5 s on a hub that sends them: the socket is treated as dead and replaced.
      vi.advanceTimersByTime(5100);
      match.tick(0);
      expect(duel.reconnects).toBe(1);
      match.tick(0);
      expect(duel.reconnects).toBe(1);
    } finally { vi.useRealTimers(); }
  });

  it('shows reconnecting in the status while the socket is being replaced', () => {
    const { match } = begun();
    (match as unknown as { setReconnecting(on: boolean): void }).setReconnecting(true);
    expect(match.status().reconnecting).toBe(true);
    (match as unknown as { setReconnecting(on: boolean): void }).setReconnecting(false);
    expect(match.status().reconnecting).toBe(false);
  });
});
