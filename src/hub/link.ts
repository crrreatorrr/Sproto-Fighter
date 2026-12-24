import { createHubSdk, HubSdkError } from '@metaverse/hub-sdk';
import { BELT_NAME, BELT_RELIC, BOSS_EVENT, HUB_GAME_ID } from './config';
import { inVisit, ONE_LOGIN, rewardWaits, SESSION_ENDED_TEXT, waitingText, type HubAccountView, type HubSdk, type InitResult } from './nextSdk';
import { planFighterWin, type FighterWin } from './report';
import { nakamaUrl } from '../net/nakamaUrl';
import { pageServerKey } from '../net/serverKey';

export type Notify = (title: string, sub: string) => void;

/**
 * The game's view of one hub visit, entered from the arcade cabinet in the hub's Bar or by Sign in.
 * `init` returns a profile even for standalone play. The visit is hub-connected only when the SDK
 * holds a session. Otherwise the game plays on its own and reports nothing.
 */
export class HubLink {
  connected = false;
  /** The hub account playing this visit, or null when standalone. Progress is saved under it. */
  playerId: string | null = null;
  /** Relics from the hub init result. Empty when standalone. Nothing in the game writes these back. */
  relics: string[] = [];
  /** Name, guest or not, and the 18+ answer. Null when standalone, and on a hub older than 0.17.0. */
  account: HubAccountView | null = null;
  /** What to tell the player once the hub session has ended, else null. The game itself goes on. */
  endedText: string | null = null;
  /** What the hub said at the start of this visit (`worn`, `items`, …). Null when standalone. */
  session: InitResult | null = null;
  balance: number | null = null;
  error: string | null = null;
  private saves = true;
  private readonly endListeners = new Set<(text: string) => void>();

  constructor(private readonly api: HubSdk = createBrowserSdk()) {
    api.onSessionState?.(state => {
      const text = state.status === 'ended' ? SESSION_ENDED_TEXT[state.savesContinue ? 'saved' : state.atLoad ? 'loaded' : 'device'] : null;
      if (text === this.endedText) return;
      this.saves = state.status !== 'ended' || state.savesContinue;
      this.endedText = text;
      if (text) for (const listener of this.endListeners) listener(text);
    });
  }

  /** An account is playing and its rewards count. Otherwise (alone, a guest, an ended session) the menus offer Sign in. */
  get signedIn(): boolean {
    return this.connected && !this.account?.guest && !this.endedText;
  }

  /** What to tell the player when the ended session also takes no more saves, else null: most endings let them go on. */
  get savesStopped(): string | null {
    return this.saves ? null : this.endedText;
  }

  /** Calls `listener` when the hub session ends, also when it already has. */
  onSessionEnd(listener: (text: string) => void): void {
    this.endListeners.add(listener);
    if (this.endedText) listener(this.endedText);
  }

  /** The SDK behind this visit, for features the SDK ships whole (the feedback window). */
  get sdk(): HubSdk {
    return this.api;
  }

  attach(session: InitResult | null): void {
    this.session = session;
    this.connected = session !== null;
    this.playerId = session?.playerId || null;
    this.relics = [...(session?.relics ?? [])];
    this.account = session?.account ?? null;
    this.error = null;
  }

  fail(err: unknown): void {
    this.session = null;
    this.connected = false;
    this.playerId = null;
    this.relics = [];
    this.account = null;
    this.error = err instanceof Error ? err.message : String(err);
  }

  /**
   * Report a finished round. Standalone visits, losses, practice and CPU wins the hub has no rule for do nothing.
   * The match id is the operation id, so a queued call the SDK resends on the next init keeps it.
   * Returns true when this call granted the Tidebreaker Belt.
   */
  async onRoundEnd(win: Omit<FighterWin, 'matchId'>, notify: Notify = () => {}): Promise<boolean> {
    if (!this.connected) return false;
    const calls = planFighterWin({ ...win, matchId: crypto.randomUUID() });
    let title = '';
    let sub = '';
    let belt = false;
    for (const call of calls) {
      try {
        // Since hub SDK 0.7.1, reportEvent returns the `tickets` the server credited for a story boss.
        // A server that predates it leaves the field out, so the balance is still read before and after
        // the report: the difference is the fallback when `tickets` is absent, and when neither is
        // available the toast makes no claim about payment at all.
        const boss = call.eventId === BOSS_EVENT;
        const before = boss ? await this.readBalance() : null;
        const reported = await this.api.reportEvent(call.eventId, call.data, call.key);
        if (boss) {
          const after = await this.readBalance();
          if (after !== null) this.balance = after;
          const credited = typeof reported.tickets === 'number' && Number.isFinite(reported.tickets)
            ? reported.tickets
            : before !== null && after !== null ? after - before : null;
          const balance = after !== null ? ` · Balance ${after}` : '';
          if (credited === null) {
            title = 'Boss defeated';
            sub = 'Reported to the hub';
          } else if (credited > 0) {
            title = `+${credited} Tickets`;
            sub = `Story boss defeated${balance}`;
          } else {
            title = 'Boss defeated';
            sub = `No Tickets credited: each boss pays once per day${balance}`;
          }
        }
        if (reported.granted === BELT_RELIC) {
          belt = true;
          if (!this.relics.includes(BELT_RELIC)) this.relics.push(BELT_RELIC);
          title = `Relic: ${BELT_NAME}`;
          sub = sub ? `${sub} · On its plinth in the Bar` : 'On its plinth in the Bar';
        }
      } catch (err) {
        if (call.eventId === BOSS_EVENT) {
          title = 'Boss defeated';
          sub = bossReportFailure(err);
          continue;
        }
        const kept = waitingText && rewardWaits(err);
        // Only the first Belt is news: a later win's report has nothing to promise.
        if (kept && this.relics.includes(BELT_RELIC)) continue;
        const message = kept ? waitingText!(BELT_NAME, err) : err instanceof Error ? err.message : String(err);
        if (!title) title = 'Hub';
        sub = sub ? `${sub} · ${message}` : message;
      }
    }
    if (title) notify(title, sub);
    return belt;
  }

  /** This game's Ticket balance from the hub, or null when it cannot be read. */
  private async readBalance(): Promise<number | null> {
    try {
      const result = await this.api.getTicketBalance();
      return typeof result?.balance === 'number' && Number.isFinite(result.balance) ? result.balance : null;
    } catch {
      return null;
    }
  }

  /** Leave for the hub's sign-in, which brings the player back to this address. */
  signIn(): void {
    this.api.signIn?.(HUB_GAME_ID);
  }

  /** Close the hub session and go back to the Bar's arcade cabinet. */
  exitHub(): void {
    const sdkNavigates = this.connected;
    this.api.exit('return');
    if (!sdkNavigates) redirectToHub();
  }
}

/** What a boss report that did not resolve means for its Tickets. The SDK decides whether it keeps the report and sends it again. */
function bossReportFailure(err: unknown): string {
  const code = err instanceof HubSdkError ? err.code : '';
  if (rewardWaits(err)) {
    return ONE_LOGIN && code === 'session_closed'
      ? 'No Tickets yet: your hub session has ended. This win is kept and sent when you sign in again'
      : 'Tickets not confirmed yet: the report is kept and sent again when the hub is reachable';
  }
  if (code === 'session_closed') return 'No Tickets credited: your hub session has ended';
  if (code === 'daily_ticket_cap') return 'No Tickets credited: today\'s Ticket limit is reached';
  if (code === 'session_ticket_cap') return 'No Tickets credited: this visit\'s Ticket limit is reached';
  return `No Tickets credited: the hub refused the report (${code})`;
}

/** Why online play does not start without a visit, and what to do. */
export const NO_HUB_TEXT = ONE_LOGIN
  ? 'Online play needs the hub. Choose Sign in, or open the game from the hub’s arcade cabinet to play as a guest.'
  : 'Online play needs the hub: open Sproto Fighter from the arcade cabinet.';

/** Redeem a portal ticket when the fragment has one, or resume a cached visit. Never throws. */
export async function connectHub(api?: HubSdk): Promise<HubLink> {
  const sdk = api ?? createBrowserSdk();
  const link = new HubLink(sdk);
  try {
    const profile = await sdk.init(HUB_GAME_ID);
    link.attach(inVisit(sdk) ? profile : null);
  } catch (err) {
    link.fail(err);
  }
  return link;
}

/** True when this build knows where the hub is, so Return to hub can show without a session. */
export function hubConfigured(): boolean {
  return Boolean(import.meta.env.VITE_HUB_URL?.trim());
}

function createBrowserSdk(): HubSdk {
  const serverUrl = nakamaUrl();
  // Nakama's client server key (public, not a secret). `VITE_NAKAMA_SERVER_KEY` for a build,
  // `defaultkey` in dev or on a loopback host (see ../net/serverKey.ts). The SDK no longer embeds one.
  const serverKey = pageServerKey();
  // SDK 0.17.0 also goes to the hub to sign in, so it needs the address it asks for. 0.16.1 only ever leaves.
  return createHubSdk({ serverUrl, serverKey, hubUrl: hubPageUrl(), ...(ONE_LOGIN ? {} : { assign: redirectToHub }) });
}

/** Build-time hub page. Dev default is same-origin `/hub/`; production is `https://<domain>/hub`. `beginHubVisit` needs the same one. */
export function hubPageUrl(): string {
  const configured = import.meta.env.VITE_HUB_URL?.trim();
  return configured ? configured.split('#')[0] : '/hub/';
}

export function hubExitUrl(): string {
  return `${hubPageUrl()}#from=${HUB_GAME_ID}`;
}

function redirectToHub(): void {
  if (typeof window === 'undefined') return;
  window.location.assign(hubExitUrl());
}
