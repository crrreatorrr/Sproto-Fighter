// One online duel from queue to outcome: hub matchmaking (HubDuel), the peer
// link (PeerLink), and the rollback session that owns the match state.
// main.ts calls tick() once per simulation frame with this player's input.
import { createState, type CombatState, type PlayableFighterId } from '../core';
import { RoomDuel, type RoomPick, type RoomPlan } from './duelRoom';
import { RankedDuel, type RankedGate } from './rankedDuel';
import { HubDuel, hubDuelSession, type DuelHandlers, type DuelOutcome, type DuelStart } from './hubDuel';
import { PeerLink, type LinkKind, type SignalMessage } from './peer';
import { decodePacket, encodePacket } from './protocol';
import { RollbackSession } from './rollback';
import { nakamaUrl } from './nakamaUrl';
import { pageServerKey } from './serverKey';

/** `room`: in a friend's room, or on the way in, until its fight starts. */
export type OnlinePhase = 'connecting' | 'queued' | 'room' | 'starting' | 'playing' | 'finished' | 'failed';

/** Side effects released only for confirmed frames (never twice through a rollback). */
/** `ko` carries the confirmed result for the announcer and the KO sounds (client-side only; the hub never sees it). */
export type OnlineEvent = { kind: 'ko'; winner: 0 | 1 | 2; hp: [number, number]; byTime: boolean } | { kind: 'move'; slot: number; move: string };

export interface OnlineHooks {
  /** What to tell a player who has no hub visit. */
  readonly noHubText: string;
  /** The live hub session's token. Without one, the session kept in this tab counts. */
  readonly hubToken?: string;
  onPhase(phase: OnlinePhase, detail?: string): void;
  onStart(start: DuelStart): void;
  onEvent(event: OnlineEvent): void;
  onOutcome(outcome: DuelOutcome): void;
  /** The rating of a ranked duel came after its outcome, and is in `match.outcome.record` now. */
  onRating?(): void;
}

export interface OnlineStatus {
  link: LinkKind;
  pingMs: number | null;
  rollback: number;
  framesAhead: number;
  stalled: boolean;
  /** The hub socket dropped and is being replaced (the match goes on if it rejoins in time). */
  reconnecting: boolean;
}

/** With no hub ACK for this long, the socket counts as dead and is replaced (the hub ACKs twice a second). */
export const ACK_SILENCE_MS = 5000;

export class OnlineMatch {
  phase: OnlinePhase = 'connecting';
  session: RollbackSession<OnlineEvent> | null = null;
  start: DuelStart | null = null;
  /** The hub match id once started (for a rematch with the same opponent). */
  matchId: string | null = null;
  outcome: DuelOutcome | null = null;
  /** Two friends: a room's fight, or a rematch of one. */
  friends = false;
  /** A duel of the ranked queue, whether it is rated or not. */
  ranked = false;
  /** The connection was broken at the START of this ranked duel: the hub runs it, and this page cannot show it. */
  missedStart = false;
  /** The KO as confirmed by both players' inputs (a predicted KO can still be rolled back). */
  confirmedKo = false;
  private duel: HubDuel | null = null;
  private room: RoomDuel | null = null;
  private peer: PeerLink | null = null;
  private ticks = 0;
  /** Date.now() of the latest hub ACK; null until the hub sends one (an older hub never does). */
  private lastAckAt: number | null = null;
  private reconnecting = false;
  private desyncReported = false;

  constructor(private readonly hooks: OnlineHooks, private readonly inputDelay = 2) {}

  private connection() {
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* storage disabled */ }
    return hubDuelSession(storage, nakamaUrl(), pageServerKey(), this.hooks.hubToken);
  }

  private setPhase(phase: OnlinePhase, detail?: string): void {
    this.phase = phase;
    this.hooks.onPhase(phase, detail);
  }

  /** Connect to the hub and queue for an opponent. */
  /** `rematchOf` pairs only with the opponent from that match (who must also choose Rematch). */
  async queue(options: { wager: boolean; fighter: PlayableFighterId; stage: string; rematchOf?: string }): Promise<void> {
    const connection = this.connection();
    if (!connection) { this.setPhase('failed', this.hooks.noHubText); return; }
    this.duel = new HubDuel(connection.client, connection.session, this.duelHandlers());
    try {
      await this.duel.connect(connection.useSSL);
      await this.duel.queue(options);
      this.setPhase('queued');
    } catch (error) {
      this.setPhase('failed', error instanceof Error ? error.message : 'Could not reach the hub.');
    }
  }

  /** Look for a ranked duel. `gate` asks the hub first; every failure before the start is a reason of net/ranked.ts. */
  async queueRanked(options: { fighter: PlayableFighterId; stage: string; gate: RankedGate }): Promise<void> {
    this.ranked = true;
    const connection = this.connection();
    if (!connection) { this.setPhase('failed', 'no_session'); return; }
    const duel = new RankedDuel(connection.client, connection.session, this.duelHandlers(), options.gate);
    this.duel = duel;
    try { await duel.connect(connection.useSSL); } catch { this.setPhase('failed', 'offline'); return; }
    try {
      await duel.search({ fighter: options.fighter, stage: options.stage });
      // The opponent may have been found while the hub's answer about the ticket was on its way.
      if (this.phase === 'connecting') this.setPhase('queued');
    } catch (error) { this.setPhase('failed', (error as Error).message); }
  }

  /** Go into a friend's room. Its fight starts once both players are ready. */
  async enterRoom(plan: RoomPlan): Promise<void> {
    const connection = this.connection();
    if (!connection) { this.setPhase('failed', 'no_session'); return; }
    this.duel = this.room = new RoomDuel(connection.client, connection.session, this.duelHandlers(), plan);
    this.setPhase('room');
    await this.room.enter(connection.useSSL);
  }
  /** Ready in a room: the fight can start at any moment from now on. */
  ready(pick: RoomPick): void { this.room?.ready(pick); }

  private duelHandlers(): DuelHandlers {
    return {
      onStart: start => this.begin(start),
      onSignal: message => {
        if ((message as SignalMessage | null)?.kind === 'ready') { this.receiveReady(); return; }
        void this.peer?.handleSignal(message as SignalMessage);
      },
      onRelay: packet => this.peer?.handleRelay(packet),
      onOutcome: outcome => { this.outcome = outcome; this.setPhase(outcome.status === 'cancelled' ? 'failed' : 'finished', outcome.reason); this.hooks.onOutcome(outcome); },
      onError: error => {
        this.setReconnecting(false);
        // The first end is the one to tell: a connection that breaks after it changes nothing any more.
        if (!this.outcome && this.phase !== 'failed') this.setPhase('failed', this.reasonOf(error));
        // Except for a rating on its way: a match that is over takes nobody back in, so it does not come any more.
        else if ((this.outcome?.record as { state?: unknown } | undefined)?.state === 'later') this.rated({ state: 'unknown' });
      },
      onRating: record => this.rated(record),
      onAck: have => this.receiveAck(have),
      onReconnecting: () => this.setReconnecting(true),
      onReconnected: () => { this.setReconnecting(false); this.lastAckAt = Date.now(); },
    };
  }

  /** Why the connection or the way into the match failed. nakama-js rejects with plain objects as well. */
  private reasonOf(error: unknown): string {
    const message = String((error as { message?: unknown } | null)?.message ?? error);
    if (/match_over|not found/i.test(message)) return 'match_over';
    if (!this.ranked || /^[a-z_]+$/.test(message)) return message;
    return this.duel?.currentMatchId ? 'lost_duel' : 'lost';
  }

  private rated(record: unknown): void {
    if (!this.outcome) return;
    this.outcome = { ...this.outcome, record };
    this.hooks.onRating?.();
  }

  private begin(start: DuelStart): void {
    this.start = start;
    this.matchId = this.duel?.currentMatchId ?? null;
    const state = createState(start.fighters[0] as PlayableFighterId, 'versus', start.fighters[1] as PlayableFighterId);
    const observer = {
      before: (s: CombatState) => ({ winner: s.winner, moves: s.fighters.map(f => f.move?.id ?? null) }),
      after: (s: CombatState, token: unknown): OnlineEvent[] => {
        const before = token as { winner: number | null; moves: (string | null)[] };
        const events: OnlineEvent[] = [];
        if (before.winner === null && s.winner !== null) events.push({ kind: 'ko', winner: s.winner as 0 | 1 | 2, hp: [s.fighters[0].hp, s.fighters[1].hp], byTime: s.notice === 'TIME' && s.noticeLife > 0 });
        s.fighters.forEach((f, slot) => { const id = f.move?.id ?? null; if (id && id !== before.moves[slot]) events.push({ kind: 'move', slot, move: id }); });
        return events;
      },
    };
    this.session = new RollbackSession<OnlineEvent>(state, { localSlot: start.seat, inputDelay: this.inputDelay }, observer, (frame, events) => {
      for (const event of events) {
        // The hub waits for each player's check at the KO frame before it settles (FIGHT-ON-006).
        if (event.kind === 'ko') { this.confirmedKo = true; this.session?.addLogCheck(frame); }
        this.hooks.onEvent(event);
      }
    });
    this.peer = new PeerLink({
      initiator: start.seat === 0,
      signal: message => this.duel?.sendSignal(message),
      relay: packet => this.duel?.sendRelay(packet),
      onPacket: packet => { const p = decodePacket(packet); if (p) this.session?.receivePacket(p, performance.now()); },
    });
    this.setPhase('starting');
    this.hooks.onStart(start);
  }

  /** The other player has loaded the match (their READY arrived). */
  peerReady = false;
  private readyWaiters: (() => void)[] = [];
  private receiveReady(): void {
    this.peerReady = true;
    for (const resolve of this.readyWaiters.splice(0)) resolve();
  }

  /** Tell the other player this side has loaded the match. Sent through the hub, which relays it reliably. */
  markReady(): void { this.duel?.sendSignal({ kind: 'ready' } satisfies SignalMessage); }

  /**
   * Resolves true once the other player is ready, or false after `timeoutMs`
   * (an older client never sends READY; a very slow one should not hold the match).
   */
  peerReadyWithin(timeoutMs: number): Promise<boolean> {
    if (this.peerReady) return Promise.resolve(true);
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.readyWaiters = this.readyWaiters.filter(w => w !== done); resolve(false); }, timeoutMs);
      const done = () => { clearTimeout(timer); resolve(true); };
      this.readyWaiters.push(done);
    });
  }

  /** The fight has begun on this side (after the countdown). */
  play(): void { if (this.phase === 'starting') this.setPhase('playing'); }

  /**
   * One simulation tick: schedule this player's input, simulate (or wait if the
   * other side is too far behind), and send packets. A side running ahead sits
   * out one tick in four so both share the rollbacks.
   */
  tick(localInput: number): void {
    const session = this.session;
    if (!session || this.phase !== 'playing') return;
    if (this.checkDesync(session)) return;
    this.ticks++;
    if (!(session.framesAhead >= 2 && this.ticks % 4 === 0)) {
      session.addLocalInput(localInput);
      session.advance();
    }
    this.peer?.send(encodePacket(session.makePacket(performance.now())));
    if (this.ticks % 6 === 0) this.stream(session);
    this.watchHub();
  }

  /** Send the not-yet-acknowledged part of this player's stream, with the input-log checks. */
  private stream(session: RollbackSession<OnlineEvent>): void {
    const stream = session.takeInputsForServer();
    this.duel?.sendInputs(stream.start, stream.masks, session.logChecks());
  }

  /** The hub holds `have` frames of this player's stream: resend from there (FIGHT-ON-004). */
  private receiveAck(have: number): void {
    this.lastAckAt = Date.now();
    // The hub counts frames only in a running fight, and it sends START once.
    if (this.ranked && !this.start && !this.missedStart) { this.missedStart = true; this.setPhase('starting'); }
    this.session?.serverAck(have);
  }

  private setReconnecting(on: boolean): void { this.reconnecting = on; }

  /** A hub that ACKs but has gone quiet has a dead socket (open but silent): replace it. */
  private watchHub(): void {
    if (this.lastAckAt === null || this.reconnecting || Date.now() - this.lastAckAt < ACK_SILENCE_MS) return;
    this.lastAckAt = Date.now();
    void this.duel?.reconnect();
  }

  /**
   * The peers' states differ (FIGHT-004): the two screens no longer show the same fight. Report it
   * to the hub, which cancels the match and refunds any stakes, and stop the fight here.
   */
  private checkDesync(session: RollbackSession<OnlineEvent>): boolean {
    if (!session.desync) return false;
    if (!this.desyncReported) {
      this.desyncReported = true;
      this.duel?.sendDesync({ ...session.desync });
      this.setPhase('failed', 'desync');
    }
    return true;
  }

  /** Keep packets and the server stream flowing after the KO, until the outcome arrives. */
  linger(): void {
    const session = this.session;
    if (!session || this.phase === 'failed' || this.outcome) return;
    if (this.checkDesync(session)) return;
    session.addLocalInput(0);
    session.advance();
    this.peer?.send(encodePacket(session.makePacket(performance.now())));
    this.stream(session);
    this.watchHub();
  }

  status(): OnlineStatus {
    const s = this.session;
    return { link: this.peer?.kind ?? 'relay', pingMs: s?.rttMs ?? null, rollback: s?.lastRollback ?? 0, framesAhead: s?.framesAhead ?? 0, stalled: s?.stalled ?? false, reconnecting: this.reconnecting };
  }

  /** Leave the queue or the match (mid-match, this forfeits after the reconnect window). */
  async leave(): Promise<void> {
    this.peer?.close();
    this.peer = null;
    await this.duel?.leave();
    this.duel = this.room = null;
  }
}
