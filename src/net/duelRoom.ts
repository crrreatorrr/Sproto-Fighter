// A friend's room (metaverse-hub docs/sproto-online-duels.md, Rooms): a `sproto_duel` match joined by its id,
// which waits until both players are there and ready. From START on it is a duel like any other.
//
// What a room needs before START, and HubDuel does not do:
// - HELLO means "ready", so it goes out when the player says so. Every join takes it back: a connection that
//   repairs itself says it again, a reload does not.
// - The hub keeps the room for two minutes with nobody in it, so coming back is tried for as long.
// - The place of a friend on the way is kept for 30 s, counted anew each time the code is used.
// - An ACK before START means that the fight runs already, and this page cannot join it any more.
//
// The room of a party's trip is one of these too, without a code: the hub names the match, and the two travellers have
// their places from the beginning (metaverse-hub docs/contracts/social-travel.md, 7.2).
import type { Client, Match, MatchData, MatchPresenceEvent, Presence, Session, Socket } from '@heroiclabs/nakama-js';
import type { HubAnswer } from './hubCalls';
import { HubDuel, OP, type DuelHandlers } from './hubDuel';
import { SIM_VERSION } from './simVersion';

/** The hub closes a room that nobody has been in for 2 minutes: after that there is nothing to come back to. */
export const ROOM_LOST_MS = 125_000;
const RETRY_MS = 1000;
/** The longest one try to connect may take. nakama-js gives a join 10 s as well. */
const CONNECT_MS = 10_000;
/** A dead connection is noticed within twice this. */
const HEARTBEAT_MS = 5000;
const ROOM_GONE = /match_over|not found/i;
/** Answers to the code that say nothing about the room: the next try may work. */
export const PASSING = ['offline', 'rpc_failed', 'bad_answer', 'rate_limited'];
/** Refusals of the code that a player who is in the room already gets as well: the code ends with their own arrival. */
const PLACE_MAY_STAND = ['room_not_found', 'maintenance'];
/** Why a page is not in its party's room, as the SDK wants it: it asks the hub again after the first two, and tries again after a lost connection. */
const partyRefusal = (problem: string): string => (/match_over/.test(problem) ? 'match_ended' : /not found/i.test(problem) ? 'match_not_found'
  // The hub's own codes have a _ in them. Everything else is about the connection.
  : /^[a-z0-9]+(_[a-z0-9]+)+$/.test(problem) ? problem : 'rt_connect_failed');

/** Who is in the room, as far as this page can see. */
export interface RoomView {
  /** This page is in the room. False while it connects or comes back. */
  inside: boolean;
  /** The other player's name while they are in the room, else null. */
  other: string | null;
}
export interface RoomPlan {
  matchId: string;
  /** Uses the code again, for a friend whose place may have run out. Absent for the player who made the room. */
  renew?: () => Promise<HubAnswer>;
  /** A party's room. The way in is tried once for each call: the SDK decides whether there is another try, and how long. */
  party?: boolean;
  onRoom(view: RoomView): void;
}
export interface RoomPick { fighter: string; stage: string }

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String((error as { message?: unknown } | null)?.message ?? error));

export class RoomDuel extends HubDuel {
  private started = false;
  /** This page has been in the room, so the hub knows the player and the code is not needed any more. */
  private arrived = false;
  /** This page's own session on the current socket, and the names of the other player's by session. */
  private self = '';
  private readonly others = new Map<string, string>();

  constructor(client: Client, session: Session, handlers: DuelHandlers, private readonly plan: RoomPlan) {
    super(client, session, handlers);
  }

  /** Go into the room. Every end before START reaches onError with a reason of roomTexts.ts, or onOutcome. */
  async enter(useSSL: boolean): Promise<void> {
    this.useSSL = useSSL;
    this.matchId = this.plan.matchId;
    await this.comeIn();
  }

  /** The player is ready: the fight can start at any moment from now on, with this pick. */
  ready(pick: RoomPick): void {
    this.hello = { ...pick, sim: SIM_VERSION };
    this.sayReady();
  }

  override async reconnect(): Promise<void> {
    await (this.started ? super.reconnect() : this.comeIn());
  }

  private sayReady(): void {
    const socket = this.socket;
    // Without a connection it is said once the page is back in the room.
    if (!socket || !this.hello || !this.matchId) return;
    void socket.sendMatchState(this.matchId, OP.HELLO, JSON.stringify(this.hello)).catch(() => { if (socket === this.socket) void this.reconnect(); });
  }

  private show(): void {
    const names = [...this.others.values()];
    this.plan.onRoom({ inside: !!this.socket, other: names.length ? names[names.length - 1] : null });
  }

  private end(reason: string): void {
    this.over = true;
    this.reconnecting = false;
    this.handlers.onError?.(new Error(reason));
  }

  /** Joins, and joins again after a lost connection, until the hub says no or the room cannot be there any more. */
  private async comeIn(): Promise<void> {
    if (this.reconnecting || this.left || this.over) return;
    this.reconnecting = true;
    if (this.socket) this.drop(this.socket);
    this.socket = null;
    // The next join is a new session: its own arrival must not look like another page's.
    this.self = '';
    this.others.clear();
    this.show();
    const since = Date.now();
    for (;;) {
      const problem = await this.tryOnce();
      if (this.left || this.over) { this.reconnecting = false; return; }
      if (problem === null) {
        this.reconnecting = false;
        this.arrived = true;
        this.sayReady();
        this.show();
        return;
      }
      if (this.plan.party && !this.arrived) { this.end(partyRefusal(problem)); return; }
      // Why a room is over that this page has been in, nobody tells it. Only an ACK says that the fight has begun.
      const gone = this.plan.party ? partyRefusal(problem) : 'match_over';
      if (ROOM_GONE.test(problem)) { this.end(gone); return; }
      const noPlace = /not_a_player/.test(problem);
      if (!this.arrived && this.plan.renew) {
        const answer = await this.plan.renew();
        if (this.left) { this.reconnecting = false; return; }
        // The last try may have come through, with only its answer lost. Then the next join gets in without the code.
        if (!answer.ok && !PASSING.includes(answer.error) && (noPlace || !PLACE_MAY_STAND.includes(answer.error))) { this.end(answer.error); return; }
      } else if (noPlace) { this.end(gone); return; }
      // Looked at after a try, not before: a phone that slept through the two minutes still asks the hub once.
      if (Date.now() - since > ROOM_LOST_MS) { this.end('offline'); return; }
      await new Promise(resolve => setTimeout(resolve, RETRY_MS));
      if (this.left) { this.reconnecting = false; return; }
    }
  }

  /** One connection and one join. Answers what went wrong, or null. */
  private async tryOnce(): Promise<string | null> {
    const socket = this.openSocket();
    let late: ReturnType<typeof setTimeout> | undefined;
    try {
      const opened = socket.connect(this.session, true);
      // A socket that opens after it was given up must not stay open.
      const tooLate = new Promise<never>((_, reject) => { late = setTimeout(() => { reject(new Error('timed out')); void opened.then(() => this.drop(socket), () => undefined); }, CONNECT_MS); });
      // Nor is a closed one waited for: nakama-js would, until its own time runs out.
      const closed = new Promise<never>((_, reject) => { socket.ondisconnect = () => reject(new Error('closed')); });
      await Promise.race([opened, closed, tooLate]);
      if (this.left) { this.drop(socket); return 'left'; }
      const match = await Promise.race([socket.joinMatch(this.plan.matchId), closed]);
      if (this.left) { this.drop(socket); return 'left'; }
      this.moveIn(socket, match);
      return null;
    } catch (error) {
      this.drop(socket);
      return messageOf(error);
    } finally {
      clearTimeout(late);
    }
  }

  private moveIn(socket: Socket, match: Match): void {
    this.socket = socket;
    socket.ondisconnect = () => this.lost(socket);
    this.self = match.self?.session_id ?? '';
    this.meet(match.presences ?? []);
  }

  private meet(players: Presence[]): void {
    for (const player of players) if (player.user_id !== this.userId) this.others.set(player.session_id, player.username ?? '');
  }

  private drop(socket: Socket): void {
    socket.ondisconnect = () => undefined;
    socket.onmatchpresence = () => undefined;
    try { socket.disconnect(false); } catch { /* not open */ }
  }

  protected override openSocket(): Socket {
    const socket = super.openSocket();
    socket.onmatchpresence = event => this.seen(socket, event);
    socket.setHeartbeatTimeoutMs?.(HEARTBEAT_MS);
    // nakama-js closes a silent socket itself, right after this call, but a browser can take a minute to say so.
    socket.onheartbeattimeout = () => queueMicrotask(() => { if (!this.started) this.lost(socket); });
    return socket;
  }

  /** The other player comes and goes. Events can arrive before the answer to this page's own join. */
  private seen(socket: Socket, event: MatchPresenceEvent): void {
    if (this.started || this.over || this.left || event.match_id !== this.matchId || (this.socket && socket !== this.socket)) return;
    const joins = event.joins ?? [], leaves = event.leaves ?? [];
    this.meet(joins);
    for (const player of leaves) this.others.delete(player.session_id);
    const mine = (player: Presence) => player.user_id === this.userId;
    // The hub gives the place to the newest page of an account. This one lets go instead of taking it back. Often it never
    // hears of it: the hub can have taken it out of the match before the news goes out.
    if (this.self && (joins.some(player => mine(player) && player.session_id !== this.self) || leaves.some(player => mine(player) && player.session_id === this.self))) {
      this.end('open_elsewhere');
      return;
    }
    if (this.socket) this.show();
  }

  protected override receive(data: MatchData): void {
    if (!this.started && !this.over && data.match_id === this.matchId) {
      if (data.op_code === OP.START) this.started = true;
      else if (data.op_code === OP.ACK) { this.end('match_over'); return; }
      // The room ends in the moment in which this page comes: it was never in it.
      else if (data.op_code === OP.CANCEL && this.plan.party && !this.arrived) { this.end('match_ended'); return; }
    }
    if (this.over && !this.started) return;
    super.receive(data);
  }
}
