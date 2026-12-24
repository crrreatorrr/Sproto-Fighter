// What a page sends for a quick duel, a wager duel and a rematch, message by message, and what it does with the hub's
// answers. These are the messages of the released game: private rooms (tests/duel-room.test.ts) must not change them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cpuInput, createState, step } from '../src/core';
import type { DuelOutcome, DuelStart } from '../src/net/hubDuel';
import { OnlineMatch } from '../src/net/onlineMatch';
import { SIM_VERSION } from '../src/net/simVersion';
import { FakeDuelHub, OP } from './fake-duel-hub';
import { pass, sessionFor, socketsOf, wire } from './hub-page';

let hub: FakeDuelHub;
beforeEach(() => {
  vi.useFakeTimers();
  hub = new FakeDuelHub({ sim: SIM_VERSION, game: { createState, step } });
  wire(hub);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function page(uid: string) {
  const seen = { phases: [] as string[], starts: [] as DuelStart[], outcomes: [] as DuelOutcome[] };
  const match = new OnlineMatch({ noHubText: 'no hub', onPhase: (phase, detail) => seen.phases.push(detail ? `${phase}: ${detail}` : phase), onStart: start => seen.starts.push(start), onEvent() {}, onOutcome: outcome => seen.outcomes.push(outcome) }, 2);
  const sent = (...ops: number[]) => hub.sent.filter(message => message.user === uid && ops.includes(message.op)).map(message => message.body);
  return { uid, match, seen, sent, queue(options: Parameters<OnlineMatch['queue']>[0]) { vi.stubGlobal('sessionStorage', sessionFor(uid)); return match.queue(options); } };
}
const pick = (fighter: string, stage: string) => ({ fighter: fighter as 'rivet', stage });
async function paired(options: { wager: boolean; rematchOf?: string }) {
  const ada = page('ada'), bea = page('bea');
  await ada.queue({ ...options, ...pick('rivet', 'dojo') });
  await bea.queue({ ...options, ...pick('vela', 'ranch') });
  await pass(hub, 200);
  return { ada, bea };
}
/** Both play: the built-in opponent plays the first one, the other one stands still. */
async function fight(ada: ReturnType<typeof page>, bea: ReturnType<typeof page>, seconds: number) {
  for (const { match } of [ada, bea]) if (match.phase === 'starting') { match.markReady(); match.play(); }
  for (let tick = 0; tick < seconds * 20 && !ada.seen.outcomes.length; tick++) {
    for (let frame = 0; frame < 3; frame++) for (const { match } of [ada, bea]) if (match.confirmedKo) match.linger(); else match.tick(match === ada.match ? cpuInput(match.session!.state, 0, 6) : 0);
    await pass(hub, 50);
  }
  await pass(hub, 200);
}

describe.each([['quick', false], ['wager', true]] as const)('a %s duel', (_, wager) => {
  it('asks the matchmaker for the same game, simulation and kind', async () => {
    await paired({ wager });
    const properties = { game: 'sproto-fighter', wager: wager ? '1' : '0', sim: SIM_VERSION, rematch: 'none' };
    const query = `+properties.game:sproto-fighter +properties.wager:${wager ? '1' : '0'} +properties.sim:${SIM_VERSION} +properties.rematch:none`;
    expect(hub.tickets).toEqual([{ user: 'ada', query, properties }, { user: 'bea', query, properties }]);
  });

  it('says HELLO by itself as soon as it is matched, once, and nothing else before START', async () => {
    const { ada, bea } = await paired({ wager });
    expect(hub.sent).toEqual([
      { user: 'ada', op: OP.HELLO, body: { fighter: 'rivet', stage: 'dojo', sim: SIM_VERSION } },
      { user: 'bea', op: OP.HELLO, body: { fighter: 'vela', stage: 'ranch', sim: SIM_VERSION } },
    ]);
    expect(ada.seen.starts).toEqual([{ seat: 0, fighters: ['rivet', 'vela'], stage: 'dojo', names: ['ada', 'bea'], wager: wager ? { stake: 10, pot: 20 } : null }]);
    expect(bea.seen.starts).toEqual([{ ...ada.seen.starts[0], seat: 1 }]);
    expect(ada.seen.phases).toEqual(['queued', 'starting']);
  });

  it('streams its inputs and ends with the hub verdict', async () => {
    const { ada, bea } = await paired({ wager });
    await fight(ada, bea, 60);
    expect(ada.sent(OP.HELLO)).toHaveLength(1);
    expect(ada.sent(OP.SIGNAL)).toEqual([{ kind: 'ready' }]);
    const batches = ada.sent(OP.INPUTS);
    expect(Object.keys(batches[0]).sort()).toEqual(['checks', 'masks', 'start']);
    expect(batches[0].start).toBe(0);
    expect(ada.seen.outcomes).toEqual([{ status: 'settled', winnerSeat: 0, reason: 'verified', wager, stake: 10, deltas: {} }]);
    expect(bea.seen.outcomes).toEqual(ada.seen.outcomes);
    expect(ada.seen.phases).toEqual(['queued', 'starting', 'playing', 'finished: verified']);
    expect([...new Set(hub.sent.map(message => message.op))].sort((a, b) => a - b)).toEqual([OP.HELLO, OP.SIGNAL, OP.RELAY, OP.INPUTS]);
    expect(hub.calls).toEqual([]);
  });

  it('comes back into the running fight without another HELLO', async () => {
    const { ada, bea } = await paired({ wager });
    await fight(ada, bea, .5);
    socketsOf('ada')[0].drop();
    await fight(ada, bea, 60);
    expect(ada.sent(OP.HELLO)).toHaveLength(1);
    expect(ada.seen.outcomes).toMatchObject([{ status: 'settled', winnerSeat: 0 }]);
  });

  it('reports a match the hub cancels before the start', async () => {
    hub.setup.sim = 'another';
    const { ada } = await paired({ wager });
    expect(ada.seen.phases).toEqual(['queued', 'failed: sim_mismatch']);
    expect(ada.seen.outcomes).toEqual([{ status: 'cancelled', reason: 'sim_mismatch', seat: 0, expected: 'another' }]);
  });
});

describe('a rematch', () => {
  it('looks only for the player of the last match, by its id', async () => {
    const { ada, bea } = await paired({ wager: true, rematchOf: '0f1e2d3c-4b5a.nakama1' });
    expect(hub.tickets.map(ticket => ticket.properties.rematch)).toEqual(['0f1e2d3c4b5a', '0f1e2d3c4b5a']);
    expect(hub.tickets[0].query).toBe(`+properties.game:sproto-fighter +properties.wager:1 +properties.sim:${SIM_VERSION} +properties.rematch:0f1e2d3c4b5a`);
    expect(ada.sent(OP.HELLO)).toEqual([{ fighter: 'rivet', stage: 'dojo', sim: SIM_VERSION }]);
    expect(bea.seen.starts).toHaveLength(1);
  });
});
