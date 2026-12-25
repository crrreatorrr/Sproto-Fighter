// Calls to the hub's own functions that the vendored SDK has no method for: the private rooms and the
// player's online record (metaverse-hub docs/sproto-online-duels.md). They use the Nakama client and the
// session the online duels already use.
import type { Client, Session } from '@heroiclabs/nakama-js';
import { hubDuelSession } from './hubDuel';
import { nakamaUrl } from './nakamaUrl';
import { pageServerKey } from './serverKey';

export type HubAnswer =
  | { ok: true; body: Record<string, unknown> }
  /** `error` is the hub's own code, or one of ours: `unknown_call`, `offline`, `no_session`, `bad_answer`. `retryAt` is in milliseconds. */
  | { ok: false; error: string; retryAt: number | null };
export type CallHub = (id: string, input?: Record<string, unknown>) => Promise<HubAnswer>;

const refused = (error: string, retryAt: unknown = null): HubAnswer =>
  ({ ok: false, error, retryAt: typeof retryAt === 'number' && Number.isFinite(retryAt) ? retryAt : null });

/** One call. The hub answers a refusal as `{error}`; Nakama itself answers an HTTP status. Never rejects. */
export async function callHub(client: Client, session: Session, id: string, input: Record<string, unknown> = {}): Promise<HubAnswer> {
  try {
    const { payload } = await client.rpc(session, id, input) as { payload?: unknown };
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return refused('bad_answer');
    const body = payload as Record<string, unknown>;
    return typeof body.error === 'string' ? refused(body.error, body.retryAt) : { ok: true, body };
  } catch (error) {
    // nakama-js rejects with the Response itself, or with whatever broke the request.
    const status = (error as { status?: unknown } | null)?.status;
    if (typeof status !== 'number') return refused('offline');
    return refused(status === 404 ? 'unknown_call' : status === 401 ? 'unauthorized' : 'rpc_failed');
  }
}

/** This page's hub visit, looked up anew each time. `liveToken` is the SDK's own: a browser may keep no storage. */
export function pageHub(liveToken: () => string | undefined): { call: CallHub; userId(): string; visitId(): string } {
  const visit = () => {
    let storage: Storage | null = null;
    try { storage = window.sessionStorage; } catch { /* storage disabled */ }
    return hubDuelSession(storage, nakamaUrl(), pageServerKey(), liveToken());
  };
  return {
    call: async (id, input) => {
      const now = visit();
      return now ? callHub(now.client, now.session, id, input) : refused('no_session');
    },
    /** The account that plays this hub visit, or '' without one. */
    userId: () => visit()?.session.user_id ?? '',
    /** The hub's own number of this visit, or ''. A reload keeps it. */
    visitId: () => String((visit()?.session.vars as { sid?: unknown } | undefined)?.sid ?? ''),
  };
}

/** What an answer says about the hub knowing a call: yes, no (an older hub), or not known yet. */
export function knowsCall(answer: HubAnswer): boolean | null {
  if (answer.ok) return true;
  if (answer.error === 'unknown_call') return false;
  // No answer, a broken one, or one about the session: the hub may or may not have the call.
  return ['offline', 'no_session', 'bad_answer', 'rpc_failed', 'unauthorized', 'wrong_scope'].includes(answer.error) ? null : true;
}

/**
 * Whether the hub has private rooms. Asked without a simulation id, both calls answer `version_mismatch` and make no
 * room. An older hub knows neither name.
 */
export async function hubHasRooms(call: CallHub): Promise<boolean | null> {
  const answers = (await Promise.all([call('fighter.room_create'), call('fighter.room_join')])).map(knowsCall);
  return answers.includes(false) ? false : answers.includes(null) ? null : true;
}
