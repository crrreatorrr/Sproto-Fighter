// Client side of the hub's `sproto_duel` match (metaverse-hub
// server/modules/src/sproto_duel.ts): matchmaking, the server-relayed
// WebRTC signaling, the input relay fallback, the stream of this player's own
// inputs (the server simulates the match from both streams and decides the
// winner itself) and the outcome.
//
// The hub ACKs how many of this player's frames it holds; the stream resends from there. A socket
// that drops mid-match reconnects and rejoins the same match within the hub's 10-second window.
import { Client, Session, type Socket, type MatchData, type MatchmakerMatched } from '@heroiclabs/nakama-js';
import { SIM_VERSION } from './simVersion';

export const OP = { HELLO: 1, START: 2, SIGNAL: 3, RELAY: 4, OUTCOME: 6, CANCEL: 7, INPUTS: 8, ACK: 9, DESYNC: 10, RATING: 11 } as const;
/** How long a dropped socket keeps trying to rejoin; the hub forfeits a seat gone for 10 s. */
export const REJOIN_WINDOW_MS = 8000;
const REJOIN_RETRY_MS = 1000;
/** Rejoin errors that mean the match is gone: stop trying. */
const MATCH_GONE = /match_over|not_a_player|not found/i;
export const GAME_ID = 'sproto-fighter';

export interface DuelStart {
  seat: 0 | 1;
  fighters: [string, string];
  stage: string;
  names: [string, string];
  wager: { stake: number; pot: number } | null;
  /** Only in a ranked duel: what it is worth (net/ranked.ts reads it). */
  ranked?: unknown;
}
export interface DuelOutcome {
  status: 'settled' | 'refunded' | 'cancelled';
  winnerSeat?: number | null;
  reason: string;
  wager?: boolean;
  stake?: number;
  /** Ticket change per user id (+stake for the winner, -stake for the loser, 0 on refund). */
  deltas?: Record<string, number>;
  seat?: number | null;
  /** Only in a ranked duel: what it did to this player's rating (net/ranked.ts reads it). */
  record?: unknown;
}

export interface DuelHandlers {
  onStart(start: DuelStart): void;
  onSignal(message: unknown): void;
  onRelay(packet: ArrayBuffer): void;
  onOutcome(outcome: DuelOutcome): void;
  onError?(error: unknown): void;
  /** The rating of a ranked duel, when it comes after the outcome. */
  onRating?(record: unknown): void;
  /** The hub holds `have` frames of this player's stream. */
  onAck?(have: number): void;
  /** The socket dropped mid-match and a rejoin is being tried; then it succeeded. */
  onReconnecting?(): void;
  onReconnected?(): void;
}

function toBase64(bytes: ArrayBuffer): string {
  let text = '';
  for (const b of new Uint8Array(bytes)) text += String.fromCharCode(b);
  return btoa(text);
}
function fromBase64(text: string): ArrayBuffer {
  const raw = atob(text), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

/** One queued or running online duel. duelRoom.ts adds the time before a friend's duel starts. */
export class HubDuel {
  readonly userId: string;
  protected socket: Socket | null = null;
  protected matchId: string | null = null;
  protected ticket: string | null = null;
  /** Set by leave(): a socket still connecting when the player left must not stay open. */
  protected left = false;
  /** The hub sent the outcome: a later drop is the match ending, not something to recover. */
  protected over = false;
  protected reconnecting = false;
  protected useSSL = false;
  private decoder = new TextDecoder();
  /** The current (or just-finished) match id, for a rematch tag. */
  get currentMatchId(): string | null { return this.matchId; }

  constructor(private readonly client: Client, protected readonly session: Session, protected readonly handlers: DuelHandlers) {
    this.userId = session.user_id ?? '';
  }

  /** Open the realtime socket. */
  async connect(useSSL: boolean): Promise<void> {
    this.useSSL = useSSL;
    const socket = this.openSocket();
    socket.onmatchmakermatched = matched => { void this.join(matched); };
    await socket.connect(this.session, true);
    if (this.left) { socket.disconnect(false); throw new Error('left before the hub connected'); }
    this.socket = socket;
  }

  protected openSocket(): Socket {
    const socket = this.client.createSocket(this.useSSL, false);
    socket.onmatchdata = data => this.receive(data);
    socket.ondisconnect = () => this.lost(socket);
    return socket;
  }

  /** The current socket closed: rejoin a running match, otherwise report it. */
  protected lost(socket: Socket): void {
    if (socket !== this.socket || this.left) return;
    if (!this.matchId || this.over) { this.handlers.onError?.(new Error('disconnected from hub')); return; }
    void this.reconnect();
  }

  /**
   * Replace the socket and rejoin the current match (also for a socket that is open but silent).
   * The hub keeps the seat for 10 s and ACKs where to resume the stream; after REJOIN_WINDOW_MS,
   * or if the match is gone, the loss is reported through onError.
   */
  async reconnect(): Promise<void> {
    if (this.reconnecting || this.left || !this.matchId || this.over) return;
    this.reconnecting = true;
    this.handlers.onReconnecting?.();
    const old = this.socket, matchId = this.matchId;
    this.socket = null;
    if (old) { old.ondisconnect = () => undefined; try { old.disconnect(false); } catch { /* already closed */ } }
    const deadline = Date.now() + REJOIN_WINDOW_MS;
    while (!this.left && !this.over && Date.now() < deadline) {
      const socket = this.openSocket();
      try {
        await socket.connect(this.session, true);
        if (this.left) { socket.disconnect(false); break; }
        await socket.joinMatch(matchId);
        this.socket = socket;
        this.reconnecting = false;
        this.handlers.onReconnected?.();
        return;
      } catch (error) {
        socket.ondisconnect = () => undefined;
        try { socket.disconnect(false); } catch { /* not open */ }
        if (MATCH_GONE.test(error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error))) break;
        await new Promise(resolve => setTimeout(resolve, REJOIN_RETRY_MS));
      }
    }
    this.reconnecting = false;
    if (!this.left) this.handlers.onError?.(new Error('disconnected from hub'));
  }

  /** Ask the matchmaker for an opponent; `wager` matches only players who also chose to wager. */
  async queue(options: { wager: boolean; fighter: string; stage: string; rematchOf?: string }): Promise<void> {
    if (!this.socket) throw new Error('not connected');
    this.hello = { fighter: options.fighter, stage: options.stage, sim: SIM_VERSION };
    const wager = options.wager ? '1' : '0';
    // A rematch tag (the previous match id, letters and digits only) pairs only the two players who just fought.
    const rematch = options.rematchOf ? options.rematchOf.split('.')[0].replace(/[^a-zA-Z0-9]/g, '') : 'none';
    const query = `+properties.game:${GAME_ID} +properties.wager:${wager} +properties.sim:${SIM_VERSION} +properties.rematch:${rematch}`;
    const ticket = await this.socket.addMatchmaker(query, 2, 2, { game: GAME_ID, wager, sim: SIM_VERSION, rematch });
    this.ticket = ticket.ticket;
  }
  protected hello: { fighter: string; stage: string; sim: string } | null = null;

  /** Leave the queue (before a match is found). */
  async cancelQueue(): Promise<void> {
    if (this.socket && this.ticket) await this.socket.removeMatchmaker(this.ticket).catch(() => undefined);
    this.ticket = null;
  }

  protected async join(matched: MatchmakerMatched): Promise<void> {
    try {
      const match = await this.socket!.joinMatch(matched.match_id || undefined, matched.token || undefined);
      this.matchId = match.match_id;
      this.ticket = null;
      this.send(OP.HELLO, this.hello);
    } catch (error) {
      this.handlers.onError?.(error);
    }
  }

  protected receive(data: MatchData): void {
    if (data.match_id !== this.matchId) return;
    const text = typeof data.data === 'string' ? data.data : this.decoder.decode(data.data);
    if (data.op_code === OP.RELAY) { this.handlers.onRelay(fromBase64(text)); return; }
    let body: unknown;
    try { body = JSON.parse(text); } catch { return; }
    if (data.op_code === OP.START) this.handlers.onStart(body as DuelStart);
    else if (data.op_code === OP.SIGNAL) this.handlers.onSignal(body);
    else if (data.op_code === OP.ACK) { const have = Number((body as { have?: unknown } | null)?.have); if (Number.isInteger(have)) this.handlers.onAck?.(have); }
    else if (data.op_code === OP.OUTCOME || data.op_code === OP.CANCEL) { this.over = true; this.handlers.onOutcome(body as DuelOutcome); }
    else if (data.op_code === OP.RATING) this.handlers.onRating?.((body as { record?: unknown } | null)?.record);
  }

  private send(op: number, body: unknown): void {
    const socket = this.socket;
    if (!socket || !this.matchId) return;
    void socket.sendMatchState(this.matchId, op, JSON.stringify(body)).catch(error => {
      // Without its HELLO the hub never starts the match, and a rejoin does not send it again.
      if (op === OP.HELLO) this.handlers.onError?.(error);
      // Nakama only refuses a send when the socket is not open, which can be a moment before ondisconnect (E5).
      // Rejoin as for any drop: the hub's ACK then rewinds the stream, and reconnect() reports a loss that lasts.
      else if (socket === this.socket) void this.reconnect();
    });
  }

  /** WebRTC offer/answer/ICE, relayed to the opponent by the server. */
  sendSignal(message: unknown): void { this.send(OP.SIGNAL, message); }

  /** Input packet through the server, used when no direct connection could be made. */
  sendRelay(packet: ArrayBuffer): void {
    if (!this.socket || !this.matchId) return;
    void this.socket.sendMatchState(this.matchId, OP.RELAY, toBase64(packet)).catch(() => undefined);
  }

  /**
   * Stream this player's own inputs from frame `start`; the server simulates the match from both streams.
   * `checks` ([frame, hash] of the input log this side confirmed) let the hub cancel a match whose
   * players saw different fights; an empty list still tells the hub this client reports them.
   */
  sendInputs(start: number, masks: number[], checks: [number, number][] = []): void { if (masks.length) this.send(OP.INPUTS, { start, masks, checks }); }

  /** Report that the peers' state checksums differ; the hub cancels the match. */
  sendDesync(desync: { frame: number; local: number; remote: number }): void { this.send(OP.DESYNC, desync); }

  async leave(): Promise<void> {
    this.left = true;
    await this.cancelQueue();
    if (this.socket && this.matchId) await this.socket.leaveMatch(this.matchId).catch(() => undefined);
    this.matchId = null;
    this.socket?.disconnect(false);
    this.socket = null;
  }
}

/**
 * Nakama client and session for the current hub visit, or null when the game runs standalone. `token` is the
 * SDK's own while its session is live: where the browser keeps no storage, the visit is nowhere else.
 */
export function hubDuelSession(storage: Pick<Storage, 'getItem'> | null, serverUrl: string, serverKey: string, token?: string): { client: Client; session: Session; useSSL: boolean } | null {
  if (!token) try { token = JSON.parse(storage?.getItem(`hub:${GAME_ID}:session`) ?? 'null')?.token; } catch { /* no session */ }
  if (!token) return null;
  const url = new URL(serverUrl);
  const useSSL = url.protocol === 'https:';
  const client = new Client(serverKey, url.hostname, url.port || (useSSL ? '443' : '80'), useSSL);
  return { client, session: Session.restore(token, ''), useSSL };
}
