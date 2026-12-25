// Ranked duels: the way into the queue, what a duel is worth, what it did to the rating, and every end without a result.
// The hub is tests/fake-ranking.ts behind tests/fake-duel-hub.ts, the client is the real nakama-js.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cpuInput, createState, step } from '../src/core';
import { feedbackMode } from '../src/feedback';
import { pageHub } from '../src/net/hubCalls';
import type { DuelOutcome, DuelStart } from '../src/net/hubDuel';
import { OnlineMatch } from '../src/net/onlineMatch';
import { duelsText, endText, listText, needsSignIn, rankedIsOn, rankedText, readCheck, readRankedList, readRankedRecord, readTerms, recordWords, signed, termsText, type RankedInfo } from '../src/net/ranked';
import { NO_DUEL_LIMIT, NO_DUEL_WAIT_MS } from '../src/net/rankedDuel';
import { SIM_VERSION } from '../src/net/simVersion';
import { FakeDuelHub, FakeMatch, OP } from './fake-duel-hub';
import { pass, sessionFor, socketsOf, wire, WireSocket } from './hub-page';

let hub: FakeDuelHub;
beforeEach(() => {
  vi.useFakeTimers();
  hub = new FakeDuelHub({ sim: SIM_VERSION, game: { createState, step }, ranked: true });
  wire(hub);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function page(uid: string) {
  const seen = { phases: [] as string[], starts: [] as DuelStart[], outcomes: [] as DuelOutcome[], ratings: [] as unknown[], gates: 0 };
  const match: OnlineMatch = new OnlineMatch({
    noHubText: 'no hub', onPhase: (phase, detail) => seen.phases.push(detail ? `${phase}: ${detail}` : phase), onStart: start => seen.starts.push(start), onEvent() {},
    onOutcome: outcome => seen.outcomes.push(outcome), onRating: () => seen.ratings.push(match.outcome?.record),
  }, 2);
  const as = <T,>(run: () => T) => { vi.stubGlobal('sessionStorage', sessionFor(uid)); return run(); };
  const check = async () => readCheck(await as(() => pageHub(() => undefined).call('fighter.ranked_check')));
  const gate = async () => { seen.gates++; const { open, reason } = await check(); return open ? '' : reason; };
  const sent = (...ops: number[]) => hub.sent.filter(message => message.user === uid && ops.includes(message.op)).map(message => message.body);
  return { uid, match, seen, sent, check, gate, search: (stage = 'dojo', ask = gate) => as(() => match.queueRanked({ fighter: uid === 'ada' ? 'rivet' : 'vela', stage, gate: ask })) };
}
type Page = ReturnType<typeof page>;
async function paired(first = page('ada'), second = page('bea')) {
  await first.search();
  await second.search();
  await pass(hub, 200);
  return [first, second] as const;
}
/** The first one is played by the built-in opponent, the other one stands still. Whoever is not in `playing` sends nothing. */
async function fight(pages: readonly Page[], seconds: number, playing: readonly Page[] = pages) {
  for (const { match } of playing) if (match.phase === 'starting') { match.markReady(); match.play(); }
  for (let tick = 0; tick < seconds * 20 && !pages[0].seen.outcomes.length; tick++) {
    for (let frame = 0; frame < 3; frame++) for (const { match } of playing) if (match.confirmedKo) match.linger(); else match.tick(match === pages[0].match ? cpuInput(match.session!.state, 0, 6) : 0);
    await pass(hub, 50);
  }
  await pass(hub, 200);
}

describe('looking for an opponent', () => {
  it('asks the hub first, then sends a ticket of its own kind without a rematch', async () => {
    const [ada, bea] = await paired();
    const properties = { game: 'sproto-fighter', wager: 'ranked', sim: SIM_VERSION };
    const query = `+properties.game:sproto-fighter +properties.wager:ranked +properties.sim:${SIM_VERSION}`;
    expect(hub.tickets).toEqual([{ user: 'ada', query, properties }, { user: 'bea', query, properties }]);
    expect([ada.seen.gates, bea.seen.gates]).toEqual([1, 1]);
    expect(ada.seen.phases).toEqual(['queued', 'starting']);
    expect(ada.sent(OP.HELLO)).toEqual([{ fighter: 'rivet', stage: 'dojo', sim: SIM_VERSION }]);
  });
  it('never meets a quick duel', async () => {
    const ada = page('ada'), bea = page('bea');
    await ada.search();
    vi.stubGlobal('sessionStorage', sessionFor('bea'));
    await bea.match.queue({ wager: false, fighter: 'vela', stage: 'ranch' });
    await pass(hub, 500);
    expect([ada.match.phase, bea.match.phase]).toEqual(['queued', 'queued']);
  });
  it('asks once more when the hub has forgotten the question', async () => {
    const ada = page('ada');
    let first = true;
    await ada.search('dojo', async () => { const why = await ada.gate(); if (first) hub.ranking.forgetCheck('ada'); first = false; return why; });
    expect([ada.match.phase, ada.seen.gates, hub.tickets.length]).toEqual(['queued', 2, 2]);
  });
  it('gives up when the hub forgets it again', async () => {
    const ada = page('ada');
    await ada.search('dojo', async () => { const why = await ada.gate(); hub.ranking.forgetCheck('ada'); return why; });
    expect([ada.seen.phases, ada.seen.gates]).toEqual([['failed: check_first'], 2]);
  });
  it.each([
    ['ranked_off', () => { hub.ranking.on = () => false; }],
    ['sign_in_required', () => { hub.ranking.guests.add('ada'); }],
    ['maintenance', () => { hub.maintenance = Date.now() + 60_000; }],
  ])('says %s, whether the check or the ticket finds it', async (reason, happen) => {
    const late = page('ada');
    await late.search('dojo', async () => { const why = await late.gate(); happen(); return why; });
    expect(late.seen.phases).toEqual([`failed: ${reason}`]);
    const early = page('ada');
    await early.search();
    expect(early.seen.phases).toEqual([`failed: ${reason}`]);
    expect(hub.tickets).toHaveLength(1);
  });
  it('names a page of another version', async () => {
    hub.setup.sim = 'newer';
    const ada = page('ada');
    await ada.search();
    expect(ada.seen.phases).toEqual(['failed: version_mismatch']);
  });
  it('searches again after a moment when a pair gets no duel', async () => {
    hub.ranking.unmatched = 1;
    const [ada, bea] = await paired();
    expect([ada.seen.gates, bea.seen.gates, ada.match.phase]).toEqual([1, 1, 'queued']);
    await pass(hub, NO_DUEL_WAIT_MS);
    expect([ada.seen.gates, bea.seen.gates]).toEqual([2, 2]);
    expect([ada.match.phase, bea.match.phase]).toEqual(['starting', 'starting']);
  });
  it('stops with words of its own when no pair gets a duel', async () => {
    hub.ranking.unmatched = Infinity;
    const [ada, bea] = await paired();
    await pass(hub, 60_000);
    expect([ada.seen.gates, bea.seen.gates]).toEqual([NO_DUEL_LIMIT, NO_DUEL_LIMIT]);
    expect([ada.seen.phases, bea.seen.phases]).toEqual([['queued', 'failed: no_duel'], ['queued', 'failed: no_duel']]);
  });
  it('does not search again for a player who left in that moment', async () => {
    hub.ranking.unmatched = 1;
    const [ada] = await paired();
    void ada.match.leave();
    await pass(hub, 2 * NO_DUEL_WAIT_MS);
    expect([ada.seen.gates, hub.tickets.filter(ticket => ticket.user === 'ada').length]).toEqual([1, 1]);
  });
  it('says that a duel was over before the page came in, not that the connection was lost', async () => {
    const ada = page('ada'), join = FakeMatch.prototype.join;
    vi.spyOn(FakeMatch.prototype, 'join').mockImplementation(function (this: FakeMatch, tab) { if (tab.who.user_id === 'ada') this.cancel('other_duel', 0); return join.call(this, tab); });
    await paired(ada);
    vi.restoreAllMocks();
    expect(ada.seen.phases).toEqual(['queued', 'failed: match_over']);
    // The connection is still there, and its end is not the reason.
    socketsOf('ada')[0].drop();
    await pass(hub, 200);
    expect(ada.seen.phases.at(-1)).toBe('failed: match_over');
  });
  it('leaves no ticket behind when the player goes while the hub is asked', async () => {
    const ada = page('ada');
    await ada.search('dojo', async () => { const why = await ada.gate(); void ada.match.leave(); return why; });
    await pass(hub, 200);
    expect(hub.tickets).toHaveLength(0);
  });
  it('says that the search has stopped when the connection breaks', async () => {
    const ada = page('ada');
    await ada.search();
    socketsOf('ada')[0].drop();
    await pass(hub, 200);
    expect(ada.seen.phases.at(-1)).toBe('failed: lost');
  });
});

describe('a rated duel', () => {
  it('says before the fight what it is worth, to each player their own', async () => {
    hub.ranking.rows.set('bea', { rating: 1200, duels: 20, opponents: 9 });
    const [ada, bea] = await paired();
    expect(readTerms(ada.seen.starts[0].ranked)).toEqual({ rated: true, rating: 1000, win: 24, draw: 8, lose: -8, limit: '' });
    expect(readTerms(bea.seen.starts[0].ranked)).toEqual({ rated: true, rating: 1200, win: 8, draw: -8, lose: -24, limit: '' });
  });
  it('brings the change and the new rating with the result', async () => {
    const [ada, bea] = await paired();
    await fight([ada, bea], 60);
    expect(ada.seen.outcomes).toMatchObject([{ status: 'settled', winnerSeat: 0, reason: 'verified', record: { state: 'changed', change: 16, rating: 1016, duels: 1 } }]);
    expect(bea.seen.outcomes).toMatchObject([{ winnerSeat: 0, record: { state: 'changed', change: -16, rating: 984, duels: 1 } }]);
    expect((await ada.check()).info).toMatchObject({ rating: 1016, duels: 1, opponents: 1 });
  });
  it('waits for a rating that comes later', async () => {
    hub.ranking.busy = true;
    const [ada, bea] = await paired();
    await fight([ada, bea], 60);
    expect(ada.match.outcome?.record).toEqual({ state: 'later' });
    hub.ranking.busy = false;
    await pass(hub, 1500);
    expect(ada.seen.ratings).toEqual([{ state: 'changed', change: 16, rating: 1016, duels: 1 }]);
    expect(ada.match.outcome).toMatchObject({ status: 'settled', reason: 'verified', record: { state: 'changed' } });
    expect(ada.match.phase).toBe('finished');
  });
  it('hears after half a minute that the points could not be saved', async () => {
    hub.ranking.busy = true;
    const [ada, bea] = await paired();
    await fight([ada, bea], 60);
    await pass(hub, 32_000);
    expect(bea.seen.ratings).toEqual([{ state: 'unchanged', reason: 'not_saved' }]);
  });
  it('says so when the connection breaks before the rating came', async () => {
    hub.ranking.busy = true;
    const [ada, bea] = await paired();
    await fight([ada, bea], 60);
    socketsOf('ada')[0].drop();
    await pass(hub, 200);
    expect(ada.match.phase).toBe('finished');
    expect(readRankedRecord(ada.seen.ratings[0])).toEqual({ state: 'unknown' });
  });
  it('counts a player who stays away as beaten', async () => {
    const [ada, bea] = await paired();
    await fight([ada, bea], 1);
    void bea.match.leave();
    await fight([ada, bea], 14, [ada]);
    expect(ada.seen.outcomes).toMatchObject([{ reason: 'forfeit', winnerSeat: 0, record: { change: 16 } }]);
  });
  it('ends without a loser when the fight stands still', async () => {
    const [ada, bea] = await paired();
    await fight([ada, bea], 1);
    await fight([ada, bea], 14, [ada]);
    expect(ada.seen.outcomes).toMatchObject([{ status: 'cancelled', reason: 'stalled', record: { state: 'unchanged', reason: 'no_result' } }]);
    expect(ada.seen.phases.at(-1)).toBe('failed: stalled');
    expect((await bea.check()).info).toMatchObject({ rating: 1000, duels: 0 });
  });
  it('pays nothing once the points with one opponent are used up', async () => {
    const last = { win: 0, limit: '' };
    for (let duel = 0; duel < 12 && last.limit !== 'opponent'; duel++) {
      const [ada, bea] = await paired();
      const terms = readTerms(ada.seen.starts[0].ranked);
      if (terms?.rated) Object.assign(last, { win: terms.win, limit: terms.limit });
      void bea.match.leave();
      await pass(hub, 11_000);
      void ada.match.leave();
      await pass(hub, 100);
    }
    expect(last.limit).toBe('opponent');
    expect(hub.ranking.row('ada').rating).toBeLessThanOrEqual(1060);
  }, 30_000);
});

describe('a connection that breaks around the start or the end', () => {
  /** The hub sends START to a connection of the first player that is already dead. */
  async function startLost() {
    const ada = page('ada'), bea = page('bea');
    await ada.search(); await bea.search();
    await vi.advanceTimersByTimeAsync(0);
    expect([ada.sent(OP.HELLO).length, bea.sent(OP.HELLO).length]).toEqual([1, 1]);
    const [socket] = socketsOf('ada');
    socket.deaf = true;
    hub.step();
    await vi.advanceTimersByTimeAsync(0);
    socket.deaf = false;
    socket.drop();
    await pass(hub, 1000);
    return [ada, bea] as const;
  }
  it('knows from the hub’s count of frames that a duel runs whose START was lost', async () => {
    const [ada] = await startLost();
    expect(ada.seen.starts).toEqual([]);
    expect([ada.match.missedStart, ada.seen.phases]).toEqual([true, ['queued', 'starting']]);
    await pass(hub, 31_000);
    expect(ada.seen.phases.slice(2)).toEqual(['failed: stalled']);
  });
  it('gets the result and the rating of a duel whose START was lost', async () => {
    const [ada, bea] = await startLost();
    void bea.match.leave();
    await pass(hub, 11_000);
    expect(ada.seen.phases).toEqual(['queued', 'starting', 'finished: forfeit']);
    expect(ada.match.outcome).toMatchObject({ status: 'settled', reason: 'forfeit', record: { state: 'changed', change: 16, rating: 1016 } });
  });
  it('tells a search that stopped from a duel that may have begun', async () => {
    const ada = page('ada');
    await ada.search(); await page('bea').search();
    await vi.advanceTimersByTimeAsync(0);
    WireSocket.cut.add('ada');
    socketsOf('ada')[0].drop();
    await pass(hub, 12_000);
    expect(ada.seen.phases.at(-1)).toBe('failed: lost_duel');
  });
  it('keeps the hub’s reason when the connection breaks after it', async () => {
    const [ada, bea] = await paired();
    for (const match of hub.matches.values()) match.cancel('server_shutdown');
    await pass(hub, 100);
    for (const user of ['ada', 'bea']) socketsOf(user)[0].drop();
    await pass(hub, 12_000);
    for (const { seen, match } of [ada, bea]) expect([seen.phases.at(-1), match.outcome?.reason]).toEqual(['failed: server_shutdown', 'server_shutdown']);
  });
});

describe('a ranked duel without a rating', () => {
  it('says why, before and after', async () => {
    hub.ranking.network = () => 'home';
    const [ada, bea] = await paired();
    expect(readTerms(ada.seen.starts[0].ranked)).toEqual({ rated: false, reason: 'same_network' });
    await fight([ada, bea], 60);
    expect(bea.match.outcome?.record).toEqual({ state: 'unchanged', reason: 'same_network' });
  });
  it('gives way to a newer duel of one of the two', async () => {
    const ada = page('ada'), bea = page('bea'), again = page('ada'), cid = page('cid');
    await ada.search();
    hub.ranking.made(['ada'], 'a newer one');
    await bea.search();
    hub.ranking.made(['ada'], 'a newer one');
    await pass(hub, 200);
    expect(bea.seen.phases.at(-1)).toBe('failed: other_duel');
    await paired(again, cid);
    expect(again.match.phase).toBe('starting');
  });
});

describe('what the hub says', () => {
  const info: RankedInfo = { rating: 1016, duels: 3, opponents: 2, listed: false, from: { duels: 10, opponents: 5 } };
  it('shows ranked only to a player the hub has it for', async () => {
    const ada = page('ada'), shown = async () => rankedIsOn(await ada.check());
    expect(await shown()).toBe(true);
    hub.maintenance = Date.now() + 60_000;
    expect(await shown()).toBe(true);
    hub.maintenance = null;
    hub.ranking.guests.add('ada');
    expect(await shown()).toBe(true);
    hub.ranking.on = () => false;
    expect(await shown()).toBe(false);
    hub.setup.ranked = false;
    expect(await shown()).toBe(false);
    hub.silent = true;
    expect(await shown()).toBe(null);
  });
  it('never takes a broken answer for a rating of zero', () => {
    expect(readCheck({ ok: true, body: { open: true } }).info).toBe(null);
    expect(readCheck({ ok: true, body: {} })).toEqual({ open: false, reason: 'bad_answer', retryAt: null, info: null });
    for (const broken of [null, {}, { rated: true }, { rated: 'yes' }]) expect(readTerms(broken)).toBe(null);
    for (const broken of [null, {}, { state: 'changed', change: 1 }, { state: 'new' }]) expect(readRankedRecord(broken)).toBe(null);
  });
  it('reads the list with the player in it', async () => {
    for (const [i, id] of ['bea', 'cid', 'ada'].entries()) hub.ranking.rows.set(id, { rating: 1100 - 50 * i, duels: 10, opponents: 5 });
    hub.ranking.rows.set('new', { rating: 1500, duels: 2, opponents: 2 });
    vi.stubGlobal('sessionStorage', sessionFor('ada'));
    const answer = await pageHub(() => undefined).call('leaderboard.top', { boardId: 'fighter_rating', limit: 50 });
    const list = readRankedList(answer.ok ? answer.body : null);
    expect(list?.rows.map(row => [row.rank, row.name, row.rating])).toEqual([[1, 'bea', 1100], [2, 'cid', 1050], [3, 'ada', 1000]]);
    expect(list?.me).toEqual({ userId: 'ada', name: 'ada', rating: 1000, rank: 3 });
    expect(readRankedList({})).toBe(null);
  });
  it('has words for the rating and the way to the list', () => {
    expect([duelsText(info), duelsText({ ...info, duels: 1 }), duelsText({ ...info, duels: 0 })]).toEqual(['3 rated duels so far.', '1 rated duel so far.', 'No rated duel yet. Everybody starts at 1000.']);
    expect(listText(info)).toBe('The ranked list takes 10 rated duels against 5 different opponents. You have 3 duels against 2 opponents.');
    expect(listText({ ...info, listed: true })).toBe('You are on the ranked list.');
    expect(listText({ ...info, duels: 40, opponents: 9 })).toMatch(/30 days/);
  });
  it('has words for what a duel is worth', () => {
    expect([signed(16), signed(-4), signed(0)]).toEqual(['+16', '−4', '0']);
    expect(termsText({ rated: true, rating: 1000, win: 16, draw: 0, lose: -16, limit: '' })).toBe('Rated duel. You have 1000.\nWin +16 · Draw 0 · Loss −16.');
    expect(termsText({ rated: true, rating: 1060, win: 0, draw: 0, lose: -19, limit: 'opponent' })).toMatch(/no points left to win/i);
    expect(termsText({ rated: true, rating: 1055, win: 5, draw: 0, lose: -19, limit: 'opponent' })).toMatch(/Win \+5 .* all that is left/);
    expect(termsText({ rated: false, reason: 'same_network' })).toMatch(/not rated.*same network/);
  });
  it('has words for what a duel did', () => {
    expect(recordWords({ state: 'changed', change: 16, rating: 1016, duels: 1, limit: '' })).toBe('Rating +16: you have 1016 now.');
    expect(recordWords({ state: 'changed', change: 0, rating: 1060, duels: 9, limit: 'opponent' })).toMatch(/^Your rating stays at 1060\. .*60 points/);
    expect(recordWords({ state: 'later' })).toMatch(/follows/);
    expect(recordWords({ state: 'unknown' })).toMatch(/connection/);
    expect(recordWords({ state: 'unchanged', reason: 'not_saved' })).toMatch(/could not save/);
    expect(recordWords({ state: 'unchanged', reason: 'no_result' })).toBe('Your rating has not changed.');
  });
  it('never speaks of a room, which ranked does not have', () => {
    for (const reason of ['fighter_locked', 'unknown_call', 'player_left', 'match_over', 'no_duel', 'lost_duel', 'room_closed', 'room_not_found', 'sim_mismatch', 'bad_fighter', 'flood', 'server_error', 'server_shutdown', 'maintenance', 'version_mismatch', 'rate_limited', 'offline', 'rpc_failed', 'bad_answer', 'bad_json'])
      expect(rankedText(reason), reason).not.toMatch(/\broom\b|\bcode\b|\bfriend/i);
  });
  it('has words for every reason, and never shows a code word', () => {
    for (const reason of ['ranked_off', 'sign_in_required', 'maintenance', 'version_mismatch', 'check_first', 'lost', 'offline', 'no_session', 'rate_limited', 'join_timeout', 'other_duel', 'match_over', 'no_duel', 'lost_duel', 'unknown_call', 'stalled', 'desync', 'flood', 'something_new']) {
      expect(rankedText(reason)).not.toMatch(/_|undefined/);
      expect(rankedText(reason).length).toBeGreaterThan(20);
    }
    expect(rankedText('maintenance', Date.now() + 5 * 60_000)).toMatch(/5 minutes/);
    expect(['sign_in_required', 'unauthorized', 'stalled'].map(needsSignIn)).toEqual([true, true, false]);
    for (const reason of ['verified', 'draw', 'time_up', 'forfeit', 'both_left', 'timeout']) expect(endText(reason, null)).not.toMatch(/refund/i);
  });
  it('is told apart in a note to the makers', () => {
    expect(feedbackMode({ screen: 'fight', mode: 'versus', story: null, online: { seat: 0, wager: false, ranked: true, phase: 'playing' } })).toBe('online-ranked');
  });
});
