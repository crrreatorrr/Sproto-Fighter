import { announceEarned } from '@metaverse/hub-sdk';
import type { DuelOutcome } from '../net/hubDuel';
import { DUELIST_TITLE } from './config';
import type { HubLink, Notify } from './link';

/**
 * An online match is over. Its winner may have just earned a title: the hub's server decides and gives it, which can be
 * a moment after the result, so the SDK looks 2 and 6 seconds later and names what is new to this account. `outcome` is
 * null when the connection was lost before the result: the hub settles that match too. Never rejects.
 */
export async function announceOnlineWin(link: HubLink, outcome: DuelOutcome | null, seat: number, notify: Notify): Promise<void> {
  const visit = link.session;
  // A refund, a cancelled match and a draw have no winning seat.
  if (!visit || (outcome && outcome.winnerSeat !== seat)) return;
  await announceEarned(link.sdk, visit, ({ def, text }) => {
    // A Relic has its own message (`HubLink.onRoundEnd`).
    if (def.type === 'relic') return;
    (visit.items ??= []).push(def.id);
    notify(def.type === 'title' ? 'New title' : 'New item', text);
  });
}

/** One sentence for the search screen: who can win the title here. Empty for its owner, and where the hub has none to give. */
export function onlineTitleNote(link: HubLink | null): string {
  const visit = link?.session;
  // Every account owns something: an empty list says that the hub could not read it.
  if (!visit?.account || !link!.sdk.supports?.('items.v1') || !visit.items?.length || visit.items.includes(DUELIST_TITLE)) return '';
  return visit.account.guest
    ? 'A guest earns no title here. With a hub account, a win over another signed-in player earns the title Duelist.'
    : 'Your first win over another signed-in player earns the title Duelist. A win over a guest does not.';
}
