// Ranked duels on the stand-in hub (tests/fake-duel-hub.ts), after metaverse-hub's server/modules/src/games/fighter_ranked.ts:
// who may queue, the points, which duel of a player is the newest, and a database that is busy for a while.
type Json = Record<string, any>;
export const QUEUE = 'sproto-fighter-ranked';
const START_RATING = 1000, K = 32, PAIR_LIMIT = 60, CHECK_MS = 15 * 60_000, RETRY_TICKS = 30 * 20, LIST_FROM = { duels: 10, opponents: 5 };
const RESULTS = ['verified', 'draw', 'time_up', 'forfeit'];

interface Row { rating: number; duels: number; opponents: number }
export interface RankedMatch { unrated: string; owed: { score: number; next: number; last: number } | null }

export class FakeRanking {
  /** The flag, for one player or for all. */
  on: (user: string) => boolean = () => true;
  guests = new Set<string>();
  /** Where a player's connection comes from. Two in one place play without a rating. */
  network: (user: string) => string = user => user;
  /** The database does not take a rating: OUTCOME says `later`. */
  busy = false;
  /** So many of the next pairs get no duel, as when a deploy has just begun: they are matched without a match id. */
  unmatched = 0;
  rows = new Map<string, Row>();
  /** What the first of two players holds of the second one's points. */
  private held = new Map<string, number>();
  private met = new Set<string>();
  private checked = new Map<string, number>();
  private newest = new Map<string, string>();

  constructor(private readonly hub: { now: number; tick: number; maintenance: number | null; setup: { sim: string } }) {}

  row(user: string): Row { return this.rows.get(user) ?? { rating: START_RATING, duels: 0, opponents: 0 }; }
  private listed(user: string) { const row = this.row(user); return row.duels >= LIST_FROM.duels && row.opponents >= LIST_FROM.opponents; }
  private closed(user: string): string { return !this.on(user) ? 'ranked_off' : this.guests.has(user) ? 'sign_in_required' : ''; }

  /** `fighter.ranked_check` */
  check(user: string): Json {
    const reason = this.closed(user);
    if (reason) return { open: false, reason };
    const answer: Json = { ...this.row(user), listed: this.listed(user), listFrom: LIST_FROM, open: !this.hub.maintenance };
    if (this.hub.maintenance) Object.assign(answer, { reason: 'maintenance', retryAt: this.hub.maintenance });
    else this.checked.set(user, this.hub.now);
    return answer;
  }
  /** The check of this player is older than a quarter of an hour. */
  forgetCheck(user: string) { this.checked.delete(user); }

  /** Why a ranked ticket is refused, or ''. */
  refuse(user: string, properties: Json): string {
    const at = this.checked.get(user);
    return this.closed(user) || (this.hub.maintenance ? 'maintenance' : properties.sim !== this.hub.setup.sim ? 'version_mismatch' : at === undefined || this.hub.now - at > CHECK_MS ? 'check_first' : '');
  }
  /** Two ranked tickets are a pair: what their match is, or null when it gets none. */
  pair(players: string[]): RankedMatch | null {
    if (this.unmatched > 0) { this.unmatched--; return null; }
    if (this.hub.maintenance || players.some(user => this.closed(user))) return null;
    return { unrated: this.network(players[0]) === this.network(players[1]) ? 'same_network' : '', owed: null };
  }
  made(players: string[], matchId: string) { for (const user of players) this.newest.set(user, matchId); }
  /** The seat that has a newer ranked duel, once the opponent is there to hear it, or -1. */
  elsewhere(players: string[], matchId: string, present: (user: string) => boolean): number {
    return [0, 1].findIndex(seat => present(players[1 - seat]) && this.newest.get(players[seat]) !== matchId);
  }

  /** What `a` gains from `b`, who loses as much, with 1 for a win, .5 for a draw and 0 for a defeat. */
  points(a: string, b: string, score: number): { points: number; cut: string | null } {
    const mine = this.row(a).rating, theirs = this.row(b).rating, held = this.held.get(`${a} ${b}`) ?? 0;
    const exact = K * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))), full = Math.sign(exact) * Math.round(Math.abs(exact)) + 0;
    const points = Math.max(Math.min(full, PAIR_LIMIT - held, theirs), -PAIR_LIMIT - held, -mine) + 0;
    return { points, cut: points === full ? null : [PAIR_LIMIT - held, -PAIR_LIMIT - held].includes(points) ? 'opponent' : 'zero' };
  }
  /** `ranked` in each player's START. */
  terms(match: RankedMatch, [a, b]: string[]): Json[] {
    if (match.unrated) return [0, 1].map(() => ({ rated: false, reason: match.unrated }));
    return [[a, b], [b, a]].map(([me, other]) => {
      const [win, draw, lose] = [1, .5, 0].map(score => this.points(me, other, score));
      return { rated: true, rating: this.row(me).rating, win: win.points, draw: draw.points, lose: lose.points, ...(win.cut ? { limit: win.cut } : {}) };
    });
  }
  /** `record` for both when a duel has ended. */
  settle(match: RankedMatch, players: string[], winner: number | null, reason: string): Json[] {
    if (match.unrated || !RESULTS.includes(reason)) return this.cancelled(match);
    match.owed = { score: winner === null ? .5 : winner === 0 ? 1 : 0, next: this.hub.tick + 20, last: this.hub.tick + RETRY_TICKS };
    return this.write(match, players) ?? [0, 1].map(() => ({ state: 'later' }));
  }
  cancelled(match: RankedMatch): Json[] { return [0, 1].map(() => ({ state: 'unchanged', reason: match.unrated || 'no_result' })); }
  private write(match: RankedMatch, [a, b]: string[]): Json[] | null {
    if (this.busy) return null;
    const { points, cut } = this.points(a, b, match.owed!.score), pair = [a, b].sort().join(' '), fresh = this.met.has(pair) ? 0 : 1;
    match.owed = null;
    this.met.add(pair);
    return [[a, b, points], [b, a, -points + 0]].map(([me, other, change]) => {
      const row = this.row(me as string), key = `${me} ${other}`;
      this.held.set(key, (this.held.get(key) ?? 0) + (change as number));
      const next = { rating: row.rating + (change as number), duels: row.duels + 1, opponents: row.opponents + fresh };
      this.rows.set(me as string, next);
      return { state: 'changed', change, rating: next.rating, duels: next.duels, ...(cut ? { limit: cut } : {}) };
    });
  }
  /** Once a second while a rating is owed: what RATING says now, or null. */
  again(match: RankedMatch, players: string[]): Json[] | null {
    const owed = match.owed;
    if (!owed || this.hub.tick < owed.next) return null;
    owed.next = this.hub.tick + 20;
    const written = this.write(match, players);
    if (written || this.hub.tick < owed.last) return written;
    match.owed = null;
    return [0, 1].map(() => ({ state: 'unchanged', reason: 'not_saved' }));
  }

  /** `leaderboard.top` of the board `fighter_rating`. */
  top(user: string, limit = 10): Json {
    const order = [...this.rows.keys()].filter(id => this.listed(id)).sort((a, b) => this.row(b).rating - this.row(a).rating);
    const rows = order.map(id => ({ userId: id, name: id, value: this.row(id).rating, rank: 1 + order.filter(other => this.row(other).rating > this.row(id).rating).length }));
    return { boardId: 'fighter_rating', variant: '', order: 'desc', rows: rows.slice(0, Math.min(50, limit)), me: rows.find(row => row.userId === user) ?? null };
  }
}
