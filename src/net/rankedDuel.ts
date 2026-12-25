// The ranked queue (metaverse-hub docs/sproto-online-duels.md, Ranked). The match itself is a duel like any other.
//
// What it needs and HubDuel does not do:
// - The hub lets a player queue for a quarter of an hour after `fighter.ranked_check`, so the page asks before each search.
// - A refused ticket names its reason somewhere in the error's message.
// - A pair can come back without a match: a deploy has just begun, or both tickets are the same player's. Then nobody
//   referees: search again after a moment, a few times.
import type { Client, MatchmakerMatched, Session } from '@heroiclabs/nakama-js';
import { GAME_ID, HubDuel, type DuelHandlers } from './hubDuel';
import { SIM_VERSION } from './simVersion';

/** Asks the hub whether this player may queue now: '' for yes, else the reason. */
export type RankedGate = () => Promise<string>;
/** The wait before the next search after a pair without a match, and how many of those pairs end the search. */
export const NO_DUEL_WAIT_MS = 3000, NO_DUEL_LIMIT = 5;
const REFUSALS = ['check_first', 'ranked_off', 'sign_in_required', 'maintenance', 'version_mismatch'];

/** The hub's word in a refused ticket's error, or `lost` for a connection that broke. */
function refusalIn(error: unknown): string {
  const message = String((error as { message?: unknown } | null)?.message ?? error);
  return REFUSALS.find(reason => message.includes(reason)) ?? 'lost';
}

export class RankedDuel extends HubDuel {
  /** Pairs without a match in this search. */
  private noDuel = 0;

  constructor(client: Client, session: Session, handlers: DuelHandlers, private readonly gate: RankedGate) { super(client, session, handlers); }

  /** Look for the next player who waits. Rejects with a reason that `rankedText` has words for. */
  async search(pick: { fighter: string; stage: string }): Promise<void> {
    this.hello = { ...pick, sim: SIM_VERSION };
    // The check can run out between the two calls, or be lost in a restart of the hub: once more, then it is a refusal.
    for (let again = true; ; again = false) {
      const why = await this.gate();
      if (why) throw new Error(why);
      // The connection broke, or the player left, while the hub was asked.
      if (!this.socket) throw new Error('lost');
      const properties = { game: GAME_ID, wager: 'ranked', sim: SIM_VERSION };
      try {
        const { ticket } = await this.socket.addMatchmaker(`+properties.game:${GAME_ID} +properties.wager:ranked +properties.sim:${SIM_VERSION}`, 2, 2, properties);
        this.ticket = ticket;
        // The player left while the ticket was on its way.
        if (this.left) await this.cancelQueue();
        return;
      } catch (error) {
        const reason = refusalIn(error);
        if (reason !== 'check_first' || !again) throw new Error(reason);
      }
    }
  }

  protected override async join(matched: MatchmakerMatched): Promise<void> {
    if (matched.match_id) { await super.join(matched); return; }
    this.ticket = null;
    if (++this.noDuel >= NO_DUEL_LIMIT) { this.handlers.onError?.(new Error('no_duel')); return; }
    await new Promise(resolve => setTimeout(resolve, NO_DUEL_WAIT_MS));
    if (this.left) return;
    const { fighter, stage } = this.hello!;
    try { await this.search({ fighter, stage }); } catch (error) { if (!this.left) this.handlers.onError?.(error); }
  }
}
