// The player's online record: what the hub's answer means, and how it reads on the screen.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROSTER } from '../src/core';
import { agoText, lineDetail, lineTitle, readRecord, reasonText, recordText, type DuelLine } from '../src/net/duelRecord';
import { callHub, knowsCall, pageHub } from '../src/net/hubCalls';
import { FakeDuelHub } from './fake-duel-hub';
import { player, wire } from './hub-page';

const line = (more: Partial<DuelLine> = {}): DuelLine => ({ result: 'win', reason: 'verified', mode: 'room', opponent: 'bea', fighter: 'rivet', opponentFighter: 'vela', seconds: 42, at: 1, ...more });
const answer = (more: object = {}) => ({ wins: 12, losses: 9, draws: 0, last: [], ...more });

describe('reading the hub answer', () => {
  it('takes the totals and the lines as they are', () => {
    expect(readRecord(answer({ last: [line()] }))).toEqual({ wins: 12, losses: 9, draws: 0, last: [line()] });
  });
  it.each([null, undefined, 'x', {}, answer({ wins: '12' }), answer({ losses: undefined }), answer({ draws: -1 }), answer({ last: null })])('is a failed load, never zero wins: %j', body => {
    expect(readRecord(body)).toBe(null);
  });
  it('leaves out a line it cannot read and keeps the others', () => {
    expect(readRecord(answer({ last: [null, { result: 'walkover' }, line()] }))!.last).toEqual([line()]);
  });
  it('keeps the name of a deleted account empty', () => {
    expect(readRecord(answer({ last: [{ ...line(), opponent: '' }] }))!.last[0].opponent).toBe('');
  });
});

describe('the words', () => {
  it.each([
    [{ wins: 12, losses: 9, draws: 0 }, '12 wins, 9 losses'],
    [{ wins: 1, losses: 1, draws: 1 }, '1 win, 1 loss, 1 draw'],
    [{ wins: 0, losses: 0, draws: 2 }, '0 wins, 0 losses, 2 draws'],
    [{ wins: 0, losses: 0, draws: 0 }, 'No online duels yet'],
  ])('%j', (totals, words) => { expect(recordText({ ...totals, last: [] })).toBe(words); });

  it('names every result and every reason the hub writes down', () => {
    expect([line(), line({ result: 'loss' }), line({ result: 'draw' }), line({ opponent: '' })].map(lineTitle)).toEqual(['Won against bea', 'Lost to bea', 'Draw with bea', 'Won against a deleted account']);
    expect(['verified', 'draw', 'time_up', 'forfeit'].map(reason => reasonText({ reason, result: 'win' }))).toEqual(['Knockout', 'Double knockout', 'Time ran out', 'Your opponent left']);
    expect(reasonText({ reason: 'forfeit', result: 'loss' })).toBe('You left');
  });
  it('tells the kinds of duels apart', () => {
    expect(['quick', 'room', 'wager'].map(mode => lineDetail(line({ mode })).split(' · ').at(-1))).toEqual(['Quick duel', 'Friend duel', '10-Ticket wager']);
    expect(lineDetail(line({ seconds: 125.9 }))).toBe(`Knockout · ${ROSTER.rivet.name} against ${ROSTER.vela.name} · 2 min 5 s · Friend duel`);
  });
  it('never shows a code word of a newer hub', () => {
    expect(lineDetail(line({ reason: 'ring_out', mode: 'ranked_v2', fighter: 'guest999' }))).toBe(`an unknown fighter against ${ROSTER.vela.name} · 42 s`);
  });
  it('says how long ago', () => {
    const now = Date.UTC(2026, 5, 20, 12), minute = 60000;
    expect([0.5, 5, 60, 60 * 25, 60 * 24 * 6].map(minutes => agoText(now - minutes * minute, now))).toEqual(['Just now', '5 min ago', '1 hour ago', '1 day ago', '6 days ago']);
    expect(agoText(Date.UTC(2026, 4, 1, 12), now)).toMatch(/2026/);
  });
});

describe('asking the hub', () => {
  let hub: FakeDuelHub;
  const ask = () => { const { client, session } = player('ada'); return callHub(client, session, 'fighter.record'); };
  beforeEach(() => { hub = new FakeDuelHub({ sim: 'x' }); wire(hub); });
  afterEach(() => vi.unstubAllGlobals());
  it('reads an empty record from a hub that knows it', async () => {
    const got = await ask();
    expect(got).toEqual({ ok: true, body: { wins: 0, losses: 0, draws: 0, last: [] } });
    expect(knowsCall(got)).toBe(true);
  });
  it('knows an older hub, and a hub it could not ask', async () => {
    hub.setup.records = false;
    expect(await ask()).toEqual({ ok: false, error: 'unknown_call', retryAt: null });
    expect(knowsCall(await ask())).toBe(false);
    hub.silent = true;
    expect(await ask()).toEqual({ ok: false, error: 'offline', retryAt: null });
    expect(knowsCall(await ask())).toBe(null);
  });
  it('passes on a refusal: too many reads are not an unknown call', async () => {
    for (let i = 0; i < 30; i++) await ask();
    const got = await ask();
    expect(got).toEqual({ ok: false, error: 'rate_limited', retryAt: null });
    expect(knowsCall(got)).toBe(true);
  });
  it('finds the visit where the browser keeps no storage: the SDK has it', async () => {
    const token = player('ada').session.token;
    vi.stubGlobal('window', { get sessionStorage() { throw new Error('blocked'); } });
    const live = pageHub(() => token), none = pageHub(() => undefined);
    expect(live.userId()).toBe('ada');
    expect((await live.call('fighter.record')).ok).toBe(true);
    expect(none.userId()).toBe('');
    expect(await none.call('fighter.record')).toEqual({ ok: false, error: 'no_session', retryAt: null });
  });
});
