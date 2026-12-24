// One page of the game against tests/fake-duel-hub.ts, with the real nakama-js client: only `fetch` and `WebSocket` are
// replaced. The vitest fake timers move the page, and pass() moves the hub's clock along with them.
import { vi } from 'vitest';
import { Client, Session } from '@heroiclabs/nakama-js';
import { FakeDuelHub, TICK_MS, type HubSocket } from './fake-duel-hub';

const token = (uid: string, usn: string) => `e30.${Buffer.from(JSON.stringify({ uid, usn, exp: 4102444800 })).toString('base64url')}.sig`;
const userOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()) as { uid: string; usn: string };

/** Open sockets by user, newest last. `drop` cuts one, `deaf` keeps it open and loses everything. */
export class WireSocket {
  static readonly CONNECTING = 0; static readonly OPEN = 1; static readonly CLOSED = 3;
  static all: WireSocket[] = [];
  static hub: FakeDuelHub;
  /** New connections of these users fail. */
  static cut = new Set<string>();
  /** New connections of these users close without a word, neither opened nor failed. */
  static slam = new Set<string>();
  /** The next join of these users reaches the hub, and the connection breaks before the answer. */
  static lose = new Set<string>();
  readyState = 0;
  deaf = false;
  user: string;
  onopen: ((e: unknown) => void) | null = null; onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null; onmessage: ((e: { data: string }) => void) | null = null;
  private wire: HubSocket | null = null;
  constructor(url: string) {
    const { uid, usn } = userOf(new URL(url).searchParams.get('token')!);
    this.user = uid;
    WireSocket.all.push(this);
    queueMicrotask(() => {
      if (WireSocket.cut.has(uid)) { this.readyState = 3; this.onerror?.({}); return; }
      if (WireSocket.slam.has(uid)) { this.readyState = 3; this.onclose?.({}); return; }
      this.readyState = 1;
      this.wire = WireSocket.hub.connect(uid, usn, text => queueMicrotask(() => { if (this.readyState === 1 && !this.deaf) this.onmessage?.({ data: text }); }), () => this.drop());
      this.onopen?.({});
    });
  }
  send(text: string) {
    if (this.deaf) return;
    this.wire?.receive(text);
    if (text.includes('"match_join"') && WireSocket.lose.delete(this.user)) this.drop();
  }
  /** The page closes it. A browser cannot finish that on a dead line for a long time: then nobody hears of it. */
  close() { if (this.readyState === 3) return; this.readyState = 3; if (this.deaf) return; this.wire?.closed(); queueMicrotask(() => this.onclose?.({})); }
  /** The connection breaks. */
  drop() { this.close(); }
}
export const socketsOf = (user: string) => WireSocket.all.filter(socket => socket.user === user && socket.readyState === 1);

export function wire(hub: FakeDuelHub) {
  WireSocket.hub = hub; WireSocket.all = []; WireSocket.cut = new Set(); WireSocket.slam = new Set(); WireSocket.lose = new Set();
  vi.stubGlobal('WebSocket', WireSocket);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('fetch', async (url: string, init: { headers: Record<string, string>; body: string }) => {
    if (hub.silent) throw new TypeError('Failed to fetch');
    const { uid } = userOf(init.headers.Authorization.replace('Bearer ', ''));
    const { status, body } = hub.rpc(uid, decodeURIComponent(new URL(url).pathname.split('/').pop()!), JSON.parse(init.body));
    return { status, ok: status < 300, json: async () => body };
  });
}
export const player = (uid: string, usn = uid) => ({ client: new Client('defaultkey', '127.0.0.1', '7350', false), session: Session.restore(token(uid, usn), '') });

/** The page's own storage with a hub visit in it, for code that looks the visit up itself. */
export const sessionFor = (uid: string, usn = uid) => ({ getItem: (key: string) => (key === 'hub:sproto-fighter:session' ? JSON.stringify({ token: token(uid, usn) }) : null) });

/** Lets `ms` pass for the pages (vitest's fake timers) and for the hub. */
export async function pass(hub: FakeDuelHub, ms: number) {
  for (let at = 0; at < ms; at += TICK_MS) { hub.step(); await vi.advanceTimersByTimeAsync(TICK_MS); }
}
