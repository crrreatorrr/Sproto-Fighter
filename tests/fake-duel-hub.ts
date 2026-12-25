// A stand-in for the hub's side of Sproto Fighter's online duels, at the level of what goes over the wire: Nakama's
// HTTP answers to `rpc`, and its realtime envelopes. It follows metaverse-hub's server/modules/src/sproto_duel.ts,
// games/fighter_rooms.ts and games/fighter_records.ts (docs/sproto-online-duels.md): the same order of refusals, the
// same waiting times, the same messages. Ranked duels are in tests/fake-ranking.ts. The tests move its clock with run(); scripts/online-room-browser.mjs lets it
// tick in real time behind two pages.
import { FakeRanking, QUEUE, type RankedMatch } from './fake-ranking';
type Json = Record<string, any>;
export const OP = { HELLO: 1, START: 2, SIGNAL: 3, RELAY: 4, OUTCOME: 6, CANCEL: 7, INPUTS: 8, ACK: 9, DESYNC: 10, RATING: 11 } as const;
export const TICK_MS = 50;
const TICK_RATE = 20, ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const WAIT_S = 600, JOIN_S = 120, HOLD_S = 30, EMPTY_S = 120, QUICK_JOIN_S = 30, RECONNECT_S = 10, FOUND_S = 2, STAKE = 10;

export interface HubSetup {
  /** The simulation id the hub accepts. */
  sim: string;
  fighters?: readonly string[];
  /** Fighters an account may not play (`fighter_locked`). */
  locked?: (userId: string, fighter: string) => boolean;
  /** The game's own simulation. With it a fight is decided from both streams, as on the hub. */
  game?: { createState(a: any, mode: any, b: any): any; step(state: any, inputs: [number, number]): void };
  /** False for a hub from before rooms, or from before records. */
  rooms?: boolean;
  records?: boolean;
  /** True for a hub with ranked duels. */
  ranked?: boolean;
  /** Whether a page hears that another page of its player has taken its place. The real hub mostly removes it before that. */
  tellsReplaced?: boolean;
}
interface Presence { user_id: string; session_id: string; username: string }
interface Page { who: Presence; send(message: Json): void; close(): void }
/** `waitS` 0: made for both, for a party's trip. `came` and `dropped` are about that kind only. */
interface Room { waitS: number; code: string; since: number; admitted: number; emptySince: number; came: Set<string>; dropped: Set<string> }

export class FakeMatch {
  phase: 'joining' | 'playing' | 'done' = 'joining';
  present = new Map<string, Page>();
  hello = new Map<string, { fighter: string; stage: string }>();
  names = new Map<string, string>();
  outcome: Json | null = null;
  inputs: [number[], number[]] = [[], []];
  /** Frames simulated so far. */
  frame = 0;
  private game: any = null;
  private startedTick = 0;
  /** When it ended. It can still be found for 2 s, and refuses everybody. */
  doneTick = -1;
  private createdTick: number;
  private leftTick = new Map<string, number>();
  private streamTick: [number, number] = [0, 0];
  /** What a ranked duel adds. Null for every other one. */
  ranked: RankedMatch | null = null;

  constructor(private readonly hub: FakeDuelHub, readonly id: string, public players: string[], readonly wager: boolean, readonly room: Room | null) { this.createdTick = hub.tick; }

  seat(userId: string) { return this.players.indexOf(userId); }
  send(op: number, body: unknown, to: Iterable<Page> = this.present.values()) {
    const data = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)).toString('base64');
    for (const page of to) page.send({ match_data: { match_id: this.id, op_code: String(op), data } });
  }
  cancel(reason: string, seat: number | null = null, more: Json = {}) {
    this.phase = 'done';
    this.doneTick = this.hub.tick;
    if (this.room) this.release();
    this.outcome = { status: 'cancelled', reason, seat, ...more };
    if (this.ranked) this.outcome.record = this.hub.ranking.cancelled(this.ranked)[0];
    this.send(OP.CANCEL, this.outcome);
  }
  close(winnerSeat: number | null, reason: string) {
    this.phase = 'done';
    this.doneTick = this.hub.tick;
    this.outcome = { status: winnerSeat === null ? 'refunded' : 'settled', winnerSeat, reason, wager: this.wager, stake: STAKE, deltas: {} };
    if (this.ranked) this.each(OP.OUTCOME, this.hub.ranking.settle(this.ranked, this.players, winnerSeat, reason).map(record => ({ ...this.outcome, record })));
    else this.send(OP.OUTCOME, this.outcome);
    if (['verified', 'draw', 'time_up', 'forfeit'].includes(reason)) this.hub.record(this, winnerSeat, reason);
  }
  /** Each player gets their own. */
  private each(op: number, bodies: unknown[]) { for (const [seat, user] of this.players.entries()) { const page = this.present.get(user); if (page) this.send(op, bodies[seat], [page]); } }
  private release() { if (this.room?.code) this.hub.codes.delete(this.room.code); if (this.room) this.room.code = ''; }
  private expect(userId: string) { if (this.room!.admitted >= 0 && userId === this.players[1]) this.room!.admitted = this.hub.tick; }

  /** Nakama's answer to a join: null when the player is in, else the reject message. */
  join(page: Page): string | null {
    const { user_id: user } = page.who;
    if (this.phase === 'done') return 'match_over';
    if (this.seat(user) < 0) return 'not_a_player';
    if (this.room) this.expect(user);
    const old = this.present.get(user);
    this.present.set(user, page);
    this.leftTick.delete(user);
    // Everybody there hears of it, the newcomer too.
    const told = old && this.hub.setup.tellsReplaced ? [old] : [];
    const event = { match_presence_event: { match_id: this.id, joins: [page.who] } };
    for (const there of new Set([...this.present.values(), ...told])) there.send(event);
    if (old && old !== page) for (const there of new Set([...this.present.values(), ...told])) there.send({ match_presence_event: { match_id: this.id, leaves: [old.who] } });
    if (this.room) {
      this.names.set(user, page.who.username);
      if (this.phase === 'joining') this.hello.delete(user);
      if (!this.room.waitS && !this.room.came.has(user)) { this.room.came.add(user); if (this.room.came.size > 1) this.room.since = this.hub.tick; }
      if (this.room.admitted >= 0 && user === this.players[1]) { this.room.admitted = -1; this.room.since = this.hub.tick; this.release(); }
    }
    if (this.phase === 'playing') this.send(OP.ACK, { have: this.held(this.seat(user)) }, [page]);
    return null;
  }
  leave(page: Page) {
    if (this.present.get(page.who.user_id) !== page) return;
    this.present.delete(page.who.user_id);
    this.leftTick.set(page.who.user_id, this.hub.tick);
    for (const there of this.present.values()) there.send({ match_presence_event: { match_id: this.id, leaves: [page.who] } });
  }
  private held(seat: number) { return this.frame + this.inputs[seat].length; }

  receive(page: Page, op: number, raw: string) {
    const user = page.who.user_id, seat = this.seat(user);
    if (this.phase === 'done' || seat < 0 || this.present.get(user) !== page) return;
    if (op === OP.SIGNAL || op === OP.RELAY) {
      const other = this.present.get(this.players[1 - seat]);
      if (other && this.phase === 'playing') this.send(op, raw, [other]);
      return;
    }
    const body = JSON.parse(raw) as Json;
    if (op === OP.HELLO && this.phase === 'joining') {
      if (body.sim !== this.hub.setup.sim) { this.cancel('sim_mismatch', seat, { expected: this.hub.setup.sim }); return; }
      if (this.hub.setup.fighters && !this.hub.setup.fighters.includes(String(body.fighter))) { this.cancel('bad_fighter', seat); return; }
      this.hello.set(user, { fighter: String(body.fighter), stage: String(body.stage || 'ranch') });
    } else if (op === OP.INPUTS && this.phase === 'playing') {
      const have = this.held(seat);
      if (body.start > have) { this.send(OP.ACK, { have }, [page]); return; }
      const added = (body.masks as number[]).slice(have - body.start);
      this.inputs[seat].push(...added);
      if (added.length) this.streamTick[seat] = this.hub.tick;
      // A rated fight begins with the first frame of both.
      if (added.length && !have && this.rated) this.streamTick[1 - seat] = this.hub.tick;
    } else if (op === OP.DESYNC && this.phase === 'playing') this.cancel('desync', seat);
  }

  loop() {
    const now = this.hub.tick, [a, b] = this.players;
    if (this.phase === 'done') {
      const records = this.ranked && this.hub.ranking.again(this.ranked, this.players);
      if (records) this.each(OP.RATING, records.map(record => ({ record })));
      return;
    }
    if (this.phase === 'joining') {
      const elsewhere = this.ranked ? this.hub.ranking.elsewhere(this.players, this.id, user => this.present.has(user)) : -1;
      if (elsewhere >= 0) { this.cancel('other_duel', elsewhere); return; }
      if (this.hello.has(a) && this.hello.has(b) && this.present.has(a) && this.present.has(b)) { this.start(); return; }
      const over = this.room ? this.waited(this.room) : now - this.createdTick > QUICK_JOIN_S * TICK_RATE ? 'join_timeout' : '';
      if (over) this.cancel(over);
      return;
    }
    const steps = Math.min(this.inputs[0].length, this.inputs[1].length);
    if (this.game) {
      const [mine, theirs] = [this.inputs[0].splice(0, steps), this.inputs[1].splice(0, steps)];
      for (let i = 0; i < steps; i++) {
        this.hub.setup.game!.step(this.game, [mine[i], theirs[i]]);
        this.frame++;
        if (this.game.winner === null) continue;
        this.close(this.game.winner === 2 ? null : this.game.winner, this.game.winner === 2 ? 'draw' : 'verified');
        return;
      }
    }
    if ((now - this.startedTick) % (TICK_RATE / 2) === 0) for (const [seat, user] of this.players.entries()) { const page = this.present.get(user); if (page) this.send(OP.ACK, { have: this.held(seat) }, [page]); }
    const gone = [0, 1].filter(seat => {
      const left = this.leftTick.get(this.players[seat]), quiet = (s: number) => now - this.streamTick[s] > RECONNECT_S * TICK_RATE;
      return (left !== undefined && now - left > RECONNECT_S * TICK_RATE) || (!this.rated && quiet(seat) && !quiet(1 - seat));
    });
    if (gone.length) { this.close(gone.length === 2 ? null : 1 - gone[0], gone.length === 2 ? 'both_left' : 'forfeit'); return; }
    if (!this.rated || this.present.size < 2) return;
    // Both are here and the fight stands still. Until its first frame a page has as long as for joining.
    const loading = [0, 1].filter(seat => !this.held(seat));
    const still = loading.length ? (now - this.startedTick > QUICK_JOIN_S * TICK_RATE ? loading : []) : [0, 1].filter(seat => now - this.streamTick[seat] > RECONNECT_S * TICK_RATE);
    if (still.length) this.cancel('stalled', still.length === 1 ? still[0] : null);
  }
  private get rated() { return !!this.ranked && !this.ranked.unrated; }
  private start() {
    const picks = this.players.map(user => this.hello.get(user)!), lockedSeat = this.players.findIndex((user, seat) => this.hub.setup.locked?.(user, picks[seat].fighter));
    if (lockedSeat >= 0) { this.cancel('fighter_locked', lockedSeat); return; }
    this.phase = 'playing';
    this.startedTick = this.hub.tick;
    this.streamTick = [this.hub.tick, this.hub.tick];
    const fighters = picks.map(pick => pick.fighter);
    this.game = this.hub.setup.game?.createState(fighters[0], 'versus', fighters[1]) ?? null;
    const terms = this.ranked && this.hub.ranking.terms(this.ranked, this.players);
    for (const [seat, user] of this.players.entries()) {
      this.send(OP.START, { seat, fighters, stage: picks[0].stage, names: this.players.map((player, i) => this.names.get(player) || `Player ${i + 1}`), wager: this.wager ? { stake: STAKE, pot: STAKE * 2 } : null, ...(terms ? { ranked: terms[seat] } : {}) }, [this.present.get(user)!]);
    }
  }
  /** FighterRooms.over: why a room that has not started ends now, or ''. */
  private waited(room: Room): string {
    const now = this.hub.tick;
    if (room.admitted >= 0 && now - room.admitted > HOLD_S * TICK_RATE) { this.players = [this.players[0]]; room.admitted = -1; }
    if (this.players.some(user => room.dropped.has(user) && !this.present.has(user))) return 'player_left';
    const here = this.present.size;
    if (here) room.emptySince = -1; else if (room.emptySince < 0) room.emptySince = now;
    if (room.admitted >= 0) return '';
    const alone = this.players.length < 2;
    if (now - room.since > (alone ? room.waitS : JOIN_S) * TICK_RATE) return 'join_timeout';
    if (!here && room.waitS && now - room.emptySince > EMPTY_S * TICK_RATE) return 'room_closed';
    return alone && this.hub.maintenance ? 'maintenance' : '';
  }
  /** `drop:<user>`: the hub has taken somebody out of the party. */
  drop(userId: string) {
    if (this.phase !== 'joining' || this.seat(userId) < 0) return;
    if (this.present.has(userId)) this.room!.dropped.add(userId); else this.cancel('player_left');
  }
  /** `admit:<user>`: the second place for somebody who has the code. */
  admit(userId: string): string | null {
    if (this.phase === 'done') return 'room_closed';
    this.expect(userId);
    if (this.seat(userId) >= 0) return null;
    if (this.players.length > 1) return 'room_full';
    this.players = [this.players[0], userId];
    this.room!.admitted = this.hub.tick;
    return null;
  }
}

/** One player's realtime connection, seen from the hub. */
export interface HubSocket { receive(text: string): void; closed(): void }

export class FakeDuelHub {
  tick = 0;
  /** When a deploy ends, in milliseconds, while one is under way. */
  maintenance: number | null = null;
  /** The hub does not answer calls: offline. */
  silent = false;
  codes = new Map<string, { matchId: string; until: number }>();
  matches = new Map<string, FakeMatch>();
  /** Every call and every message a page sent, in order. */
  calls: { user: string; id: string; body: Json; answer: Json }[] = [];
  sent: { user: string; op: number; body: any }[] = [];
  tickets: { user: string; query: string; properties: Json }[] = [];
  records: { players: string[]; names: string[]; fighters: string[]; winner: number | null; reason: string; mode: string; seconds: number; at: number }[] = [];
  private queue: { page: Page; ticket: string; properties: Json }[] = [];
  private lastRoom = new Map<string, string>();
  private windows = new Map<string, { from: number; n: number }>();
  private serial = 0;

  readonly ranking = new FakeRanking(this);

  constructor(readonly setup: HubSetup) {}

  get now() { return this.tick * TICK_MS; }
  /** One loop of every match. */
  step() { this.tick++; for (const match of this.matches.values()) match.loop(); }
  /** Lets this many seconds pass. */
  run(seconds: number) { for (let i = 0; i < seconds * TICK_RATE; i++) this.step(); }

  private allow(key: string, max: number, ms: number): boolean {
    const old = this.windows.get(key);
    if (!old || this.now - old.from >= ms) { this.windows.set(key, { from: this.now, n: 1 }); return true; }
    return ++old.n <= max;
  }

  /** What Nakama's HTTP API answers to `POST /v2/rpc/<id>`: the status, and the JSON body. */
  rpc(user: string, id: string, payload: string): { status: number; body: Json } {
    const known = { 'fighter.room_create': this.setup.rooms !== false, 'fighter.room_join': this.setup.rooms !== false, 'fighter.record': this.setup.records !== false, 'fighter.ranked_check': !!this.setup.ranked, 'leaderboard.top': true }[id];
    const body = JSON.parse(payload || '{}') as Json;
    if (!known) { this.calls.push({ user, id, body, answer: {} }); return { status: 404, body: { code: 5, message: 'RPC function not found' } }; }
    const answer = this.answer(user, id, body);
    this.calls.push({ user, id, body, answer });
    return { status: 200, body: { id, payload: JSON.stringify(answer) } };
  }
  private answer(user: string, id: string, body: Json): Json {
    const refuse = (error: string, more: Json = {}) => ({ error, message: error, ...more });
    if (id === 'fighter.record') return this.allow(`record:${user}`, 30, 60000) ? this.recordOf(user) : refuse('rate_limited');
    if (id === 'fighter.ranked_check') return this.allow(`ranked:${user}`, 30, 60000) ? this.ranking.check(user) : refuse('rate_limited');
    if (id === 'leaderboard.top') return this.setup.ranked && body.boardId === 'fighter_rating' ? this.ranking.top(user, body.limit) : refuse('bad_board');
    if (body.sim !== this.setup.sim) return refuse('version_mismatch');
    if (this.maintenance) return refuse('maintenance', { retryAt: this.maintenance });
    if (id === 'fighter.room_create') return this.allow(`create:${user}`, 5, 60000) ? this.makeRoom(user) : refuse('rate_limited');
    if (!this.allow(`join:${user}`, 8, 10000)) return refuse('rate_limited');
    const code = String(body.code ?? '').toUpperCase().replace(/[\s-]/g, ''), row = this.codes.get(code), match = row && row.until >= this.now ? this.matches.get(row.matchId) : null;
    const refused = match ? match.admit(user) : 'room_not_found';
    return refused === null ? { matchId: match!.id } : refuse(refused === 'room_full' ? 'room_full' : 'room_not_found');
  }
  private makeRoom(user: string): Json {
    const code = Array.from({ length: 6 }, (_, i) => ALPHABET[(this.serial * 7 + i * 5 + 3) % ALPHABET.length]).join('');
    const match = this.make([user], false, { waitS: WAIT_S, code, since: this.tick, admitted: -1, emptySince: -1, came: new Set(), dropped: new Set() });
    this.codes.set(code, { matchId: match.id, until: this.now + WAIT_S * 1000 });
    // An account has one waiting room: the new one ends the one before.
    const last = this.matches.get(this.lastRoom.get(user) ?? '');
    if (last?.phase === 'joining') last.cancel('room_closed');
    this.lastRoom.set(user, match.id);
    return { code, matchId: match.id };
  }
  /** The room of a party's trip: for these two, the one who started it first, and without a code. */
  partyRoom(players: [string, string], id?: string): FakeMatch {
    return this.make([...players], false, { waitS: 0, code: '', since: this.tick, admitted: -1, emptySince: -1, came: new Set(), dropped: new Set() }, id);
  }
  private make(players: string[], wager: boolean, room: Room | null, id = `match${++this.serial}.node`): FakeMatch {
    const match = new FakeMatch(this, id, players, wager, room);
    this.matches.set(match.id, match);
    return match;
  }
  record(match: FakeMatch, winner: number | null, reason: string) {
    this.records.unshift({ players: [...match.players], names: match.players.map(p => match.names.get(p) ?? p), fighters: match.players.map(p => match.hello.get(p)!.fighter), winner, reason, mode: match.ranked ? 'ranked' : match.wager ? 'wager' : match.room ? 'room' : 'quick', seconds: Math.round(match.frame / 60), at: Date.now() });
  }
  private recordOf(user: string): Json {
    const mine = this.records.filter(row => row.players.includes(user)).map(row => ({ row, seat: row.players.indexOf(user) }));
    const result = ({ row, seat }: typeof mine[number]) => (row.winner === null ? 'draw' : row.winner === seat ? 'win' : 'loss');
    const n = (kind: string) => mine.filter(entry => result(entry) === kind).length;
    return { wins: n('win'), losses: n('loss'), draws: n('draw'), last: mine.slice(0, 10).map(entry => ({ result: result(entry), reason: entry.row.reason, mode: entry.row.mode, opponent: entry.row.names[1 - entry.seat], fighter: entry.row.fighters[entry.seat], opponentFighter: entry.row.fighters[1 - entry.seat], seconds: entry.row.seconds, at: entry.row.at })) };
  }

  /** A realtime connection of `user`. `send` gets Nakama's envelopes as text. */
  connect(user: string, username: string, send: (text: string) => void, close: () => void = () => {}): HubSocket {
    const page: Page = { who: { user_id: user, session_id: `s${++this.serial}`, username }, send: message => send(JSON.stringify(message)), close };
    const gone = () => { for (const match of this.matches.values()) match.leave(page); this.queue = this.queue.filter(entry => entry.page !== page); };
    return {
      closed: gone,
      receive: text => {
        const message = JSON.parse(text) as Json, { cid } = message;
        if (message.match_data_send) {
          const { match_id, op_code, data } = message.match_data_send, op = Number(op_code), raw = Buffer.from(data ?? '', 'base64').toString();
          this.sent.push({ user, op, body: op === OP.RELAY ? raw : JSON.parse(raw) });
          this.matches.get(match_id)?.receive(page, op, raw);
        } else if (message.match_join) {
          const match = this.matches.get(message.match_join.match_id);
          const there = match ? [...match.present.values()].filter(other => other !== page).map(other => other.who) : [];
          const refused = !match || match.phase === 'done' && match.present.size === 0 && this.tick - match.doneTick > FOUND_S * TICK_RATE ? { code: 4, message: 'Match not found' } : null;
          const rejected = refused ? null : match!.join(page);
          page.send(refused ? { cid, error: refused } : rejected ? { cid, error: { code: 5, message: rejected } } : { cid, match: { match_id: match!.id, authoritative: true, size: match!.present.size, presences: there, self: page.who } });
        } else if (message.match_leave) {
          this.matches.get(message.match_leave.match_id)?.leave(page);
          page.send({ cid });
        } else if (message.matchmaker_add) {
          const { query, string_properties: sent } = message.matchmaker_add, ticket = `t${++this.serial}`, ranked = !!this.setup.ranked && sent.wager === 'ranked';
          this.tickets.push({ user, query, properties: sent });
          const why = ranked ? this.ranking.refuse(user, sent) : '';
          if (why) { page.send({ cid, error: { code: 7, message: `Error: ${why} at noteAdd (index.js:1:1)` } }); return; }
          // The hub writes a ranked ticket itself, so that it meets only its own kind.
          const properties = ranked ? { game: QUEUE, wager: 'ranked', sim: this.setup.sim, rematch: 'none' } : sent;
          page.send({ cid, matchmaker_ticket: { ticket } });
          const rival = this.queue.find(entry => entry.page.who.user_id !== user && ['game', 'wager', 'sim', 'rematch'].every(key => entry.properties[key] === properties[key]));
          if (!rival) { this.queue.push({ page, ticket, properties }); return; }
          this.queue = this.queue.filter(entry => entry !== rival);
          const terms = ranked ? this.ranking.pair([rival.page.who.user_id, user]) : null;
          if (ranked && !terms) { for (const entry of [rival, { page, ticket }]) entry.page.send({ matchmaker_matched: { ticket: entry.ticket, token: 'a match without a referee', users: [] } }); return; }
          const match = this.make([rival.page.who.user_id, user], properties.wager === '1', null);
          if (terms) { match.ranked = terms; this.ranking.made(match.players, match.id); }
          for (const entry of [rival, { page, ticket }]) { match.names.set(entry.page.who.user_id, entry.page.who.username); entry.page.send({ matchmaker_matched: { ticket: entry.ticket, match_id: match.id, token: '', users: [] } }); }
        } else if (message.matchmaker_remove) {
          this.queue = this.queue.filter(entry => entry.ticket !== message.matchmaker_remove.ticket);
          page.send({ cid });
        } else if (cid) page.send(message.ping ? { cid, pong: {} } : { cid });
      },
    };
  }
}
