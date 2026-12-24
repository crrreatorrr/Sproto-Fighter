// A friend's room in words: the code, every refusal, every way a room can end, and the note that finds it after a reload.
import { describe, expect, it } from 'vitest';
import { roomWords, type RoomState } from '../src/friendDialog';
import { forgetRoom, ROOM_LIFE_MS, savedParty, savedRoom, saveParty, saveRoom, type PartyNote, type RoomNote } from '../src/net/roomStore';
import { partyGoes, partyText } from '../src/net/partyTexts';
import { codeProblem, plainCode, roomText, roomTextOr } from '../src/net/roomTexts';

describe('a code as it is typed', () => {
  it.each([['abc234'], ['ABC 234'], [' abc-234 '], ['a b c – 2 3 4'], ['ABC\u00a0234']])('%j is ABC234', typed => {
    expect(plainCode(typed)).toBe('ABC234');
    expect(codeProblem(typed)).toBe('');
  });
  it('says what is wrong before the hub is asked', () => {
    expect(codeProblem('  ')).toMatch(/Type the code/);
    expect(codeProblem('ABC23')).toMatch(/6 letters or numbers. This one has 5/);
    expect(codeProblem('ABC2345')).toMatch(/This one has 7/);
    for (const typed of ['ABC0EF', 'ABC1EF', 'ABCIEF', 'ABCLEF', 'ABCOEF', 'ABÇDEF', 'ABC.EF']) expect(codeProblem(typed), typed).toMatch(/never 0, 1, I, L or O/);
  });
});

/** Every answer of the hub to Create and Join, and every reason of its CANCEL (docs/sproto-online-duels.md in metaverse-hub). */
const REFUSALS = ['room_not_found', 'room_full', 'version_mismatch', 'maintenance', 'rate_limited', 'busy', 'room_code_busy', 'room_failed', 'unauthorized', 'wrong_scope', 'bad_json'];
const CANCELS = ['join_timeout', 'room_closed', 'player_left', 'maintenance', 'sim_mismatch', 'bad_fighter', 'fighter_locked', 'flood', 'server_error', 'server_shutdown'];
const OURS = ['offline', 'no_session', 'rpc_failed', 'bad_answer', 'unknown_call', 'match_over', 'open_elsewhere'];

describe('the words for what goes wrong', () => {
  it.each([...REFUSALS, ...CANCELS, ...OURS])('%s has its own', reason => {
    for (const mine of [undefined, true, false]) for (const friendCame of [true, false]) for (const role of [undefined, 'host', 'friend'] as const) {
      const text = roomText(reason, { mine, friendCame, role });
      expect(text).toMatch(/^[A-Z].{20,}\.$/);
      expect(text).not.toMatch(/_|undefined|null|NaN/);
    }
  });
  it('says when the restart is over', () => {
    expect(roomText('maintenance', { retryAt: 1000 + 170_000, now: 1000 })).toMatch(/after the restart, in about 3 minutes/);
    expect(roomText('maintenance', { retryAt: 500, now: 1000 })).toMatch(/in about 1 minute\./);
    expect(roomText('maintenance')).toMatch(/after the restart, in a few minutes/);
  });
  it('tells the two waits apart', () => {
    expect(roomText('join_timeout', { friendCame: false })).toMatch(/10 minutes/);
    expect(roomText('join_timeout', { friendCame: true })).toMatch(/both ready within 2 minutes/);
  });
  it('tells the friend that the host closed the room, and the host why', () => {
    expect(roomText('room_closed', { role: 'friend' })).toBe('Your friend closed this room by making a new one. Ask them for the new code.');
    expect(roomText('room_closed', { role: 'host' })).toMatch(/you made a new one, or nobody was in it/);
  });
  it('says whose fighter or page it is about', () => {
    expect(roomText('fighter_locked', { mine: true })).toMatch(/^Your fighter/);
    expect(roomText('fighter_locked', { mine: false })).toMatch(/^Your friend’s fighter/);
    expect(roomText('sim_mismatch', { mine: true })).toMatch(/Reload this page/);
    expect(roomText('sim_mismatch', { mine: false })).toMatch(/Reload your friend’s page/);
  });
  it('never shows a code word it does not know', () => {
    for (const reason of [undefined, 'something_new', 'constructor', 'toString']) {
      expect(roomText(reason)).toBe(null);
      expect(roomTextOr(reason)).toMatch(/^The room closed\./);
    }
  });
});

const note = (more: Partial<RoomNote> = {}): RoomNote => ({ matchId: 'm1.node', code: 'ABC234', role: 'host', userId: 'ada', madeAt: 1_000_000, friendAt: null, sooner: false, fighter: 'rivet', stage: 'dojo', ...more });
describe('the way back after a reload', () => {
  const store = () => { const kept = new Map<string, string>(); return { kept, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) }; };
  it('keeps the room for its own account and its own time', () => {
    const here = store();
    saveRoom(note({ friendAt: 1_000_500, sooner: true }), here);
    expect(savedRoom('ada', 1_001_000, here)).toEqual(note({ friendAt: 1_000_500, sooner: true }));
    expect(savedRoom('bea', 1_001_000, here)).toBe(null);
    expect(savedRoom('ada', 1_000_000 + ROOM_LIFE_MS + 1, here)).toBe(null);
    forgetRoom(here);
    expect(savedRoom('ada', 1_001_000, here)).toBe(null);
  });
  it('ignores what is no note, and a page without storage', () => {
    for (const text of ['', 'x', 'null', '7', '{}', '{"matchId":3,"userId":"ada","madeAt":1}']) {
      const here = store();
      here.kept.set('hub:sproto-fighter:room', text);
      expect(savedRoom('ada', 2, here)).toBe(null);
    }
    expect(savedRoom('ada', 2, null)).toBe(null);
    saveRoom(note(), null); forgetRoom(null);
  });
});

describe('what the room page says', () => {
  const room = (more: Partial<RoomState> = {}, friendAt: number | null = 1_010_000): RoomState => ({ note: note({ friendAt }), view: { inside: true, other: 'bea' }, entered: true, ready: false, ...more });
  const status = (more?: Partial<RoomState>, friendAt?: number | null, name = 'bea') => roomWords(room(more, friendAt), name, 1_010_000).status;
  it('asks for the friend, then for Ready, then waits', () => {
    expect(status({ view: { inside: true, other: null } }, null, '')).toMatch(/Send this code/);
    expect(status()).toBe('bea is here. Press Ready to fight: it can start at any moment then.');
    expect(status({ ready: true })).toBe('You are ready. The fight starts as soon as bea is ready too.');
  });
  it('tells who is away, and that Ready still stands', () => {
    const away = ' After a lost connection they come back by themselves. If they left, leave this room and make a new one.';
    expect(status({ view: { inside: true, other: null } })).toBe(`bea is not in the room now.${away}`);
    expect(status({ view: { inside: true, other: null }, ready: true }, undefined, '')).toBe(`You are ready. Your friend is not in the room now.${away}`);
    // The host was away when the friend came in and went again.
    const missed = { note: note({ friendAt: 1_010_000, sooner: true }), view: { inside: true, other: null } };
    expect(status(missed, undefined, '')).toBe(`Your friend came in while you were away, and has used up the code. They are not in the room now.${away}`);
    expect(status(missed)).toBe(`bea is not in the room now.${away}`);
    expect(status({ view: { inside: false, other: null }, ready: true })).toBe('The connection was lost. Going back into the room… You are still ready.');
    expect(status({ view: { inside: false, other: null }, entered: false })).toBe('Going into the room…');
  });
  it('counts down the ten minutes of the code and the two minutes for Ready', () => {
    expect(roomWords(room({}, null), '', 1_000_000 + 75_000).time).toBe('The code works for 8:45 more, for one friend.');
    expect(roomWords(room(), 'bea', 1_010_000 + 61_000).time).toBe('The room closes in 0:59, unless you are both ready before.');
    expect(roomWords(room(), 'bea', 1_010_000 + 500_000).time).toMatch(/in 0:00/);
  });
  it('promises no more than it knows when the page was away', () => {
    expect(roomWords(room({ note: note({ friendAt: 1_010_000, sooner: true }) }), 'bea', 1_010_000 + 1000).time).toBe('The room closes in 1:59 or sooner, unless you are both ready before.');
    expect(roomWords(room({ note: note({ sooner: true }) }), '', 1_000_000 + 75_000).time).toBe('The code works for 8:45 or less, for one friend.');
  });
});

/** What the hub's docs/contracts/social-travel.md lets a page hear about a trip, and what this page adds. */
const TRIPS = ['party_too_small', 'room_ended', 'match_ended', 'match_not_found', 'removed', 'not_a_player', 'not_on_travel', 'version_mismatch', 'game_unavailable', 'maintenance', 'room_failed', 'already_in_match', 'timeout', 'rt_connect_failed', 'too_late', 'session_closed', 'no_answer', 'rate_limited'];
describe('the room of a party has no code', () => {
  const room = (more: Partial<RoomState> = {}, friendAt: number | null = 1_010_000, again = false): RoomState => ({ note: note({ code: '', friendAt }), view: { inside: true, other: 'bea' }, entered: true, ready: false, party: { again }, ...more });
  const alone = { view: { inside: true, other: null } };
  /** The other one came while this page had lost its connection. */
  const missed = (more: Partial<RoomState> = {}) => room({ note: note({ code: '', friendAt: 1_010_000, sooner: true }), ...more });
  it('and no word about one, whatever happens', () => {
    for (const reason of [...TRIPS, ...CANCELS, ...OURS, 'something_new', undefined]) for (const mine of [undefined, true, false]) for (const friendCame of [true, false]) for (const name of ['Bea', '']) {
      const text = partyText(reason, name, { mine, friendCame });
      expect(text, reason).toMatch(/^[A-Z].{20,}\.$/);
      expect(text, reason).not.toMatch(/\bcodes?\b|new room|new one|_|undefined|null|NaN/i);
    }
    for (const state of [room(), room({ ready: true }), room(alone, null), room(alone), room({ view: { inside: false, other: null } }), missed(), missed(alone)]) for (const name of ['bea', '']) {
      const { status, time } = roomWords(state, name, 1_010_000);
      expect(`${status} ${time}`).not.toMatch(/code|new room|new one/i);
    }
  });
  it('shows two minutes from the moment both are there for the first time, and before that no number', () => {
    for (const now of [1_000_000, 1_060_000, 1_110_000]) expect(roomWords(room(alone, null), 'bea', now)).toEqual({ status: 'Waiting for bea…', time: 'The room closes if bea does not come soon.' });
    expect(roomWords(room(), 'bea', 1_010_000).time).toBe('The room closes in 2:00, unless you are both ready before.');
    // The friend's page is loading again, or this page has lost its connection: the hub does not begin anew.
    expect(roomWords(room(alone), 'bea', 1_010_000 + 61_000).time).toBe('The room closes in 0:59, unless you are both ready before.');
  });
  it('says that somebody who is away may have left', () => {
    expect(roomWords(room({ ...alone, ready: true }), 'bea', 1_010_000).status).toBe('You are ready. bea is not in the room now. After a lost connection they come back by themselves. If they left, leave this room too.');
  });
  it('shows no number after a reload, or when this page was away as the friend came', () => {
    for (const state of [missed(), missed(alone), room({}, 1_010_000, true), room(alone, 1_010_000, true), room(alone, null, true)]) expect(roomWords(state, 'bea', 1_050_000).time).not.toMatch(/\d/);
  });
  it('says who did not come, and who was not ready', () => {
    expect(partyText('join_timeout', 'bea', { friendCame: false })).toBe('bea did not come in time, so the room closed.');
    expect(partyText('join_timeout', 'bea', { friendCame: true })).toBe('You were not both ready in time, so the room closed.');
  });
  it('names the game the party goes to, and never an id', () => {
    expect(partyGoes('sproto-racer')).toBe('Your party is going to Sproto Racer.');
    expect(partyGoes('sproto-fighter')).toBe('Your party is starting a new duel here.');
    for (const unknown of ['new-game', 'constructor']) expect(partyGoes(unknown)).toBe('Your party is going to another game.');
  });
  it('is kept for its own trip and its own visit, and a broken note is no note', () => {
    const kept = new Map<string, string>(), here = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    const mine: PartyNote = { travelId: 't1', visit: 's1', matchId: 'm1.node', done: false, fighter: 'rivet', stage: 'dojo' };
    saveParty(mine, here);
    expect(savedParty('t1', 's1', here)).toEqual(mine);
    expect(savedParty('t2', 's1', here)).toBe(null);
    // The hub's own "Rejoin" is another visit.
    expect(savedParty('t1', 's2', here)).toBe(null);
    // It is not the note of a room with a code.
    expect(savedRoom('ada', 1_000_000, here)).toBe(null);
    for (const broken of ['', '{', 'null', '7', '[]']) { kept.set([...kept.keys()][0], broken); expect(savedParty('t1', 's1', here)).toBe(null); }
    saveParty(mine, null);
    expect(savedParty('t1', 's1', null)).toBe(null);
  });
});
