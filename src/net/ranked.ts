// Ranked duels (metaverse-hub docs/sproto-online-duels.md, Ranked): reading what the hub says about a rating, and the
// words for it. Whatever the page cannot read is named as not known, never as zero.
import type { HubAnswer } from './hubCalls';
import { roomText } from './roomTexts';

/** The player's own numbers. `duels` and `opponents` count rated duels, `from` is what the ranked list takes. */
export interface RankedInfo { rating: number; duels: number; opponents: number; listed: boolean; from: { duels: number; opponents: number } | null }
/** What `fighter.ranked_check` said: whether the player may look for an opponent now, or why not. */
export interface RankedCheck { open: boolean; reason: string; retryAt: number | null; info: RankedInfo | null }
/** What a duel is worth, from the player's own side. */
export type RankedTerms = { rated: true; rating: number; win: number; draw: number; lose: number; limit: string } | { rated: false; reason: string };
/** What a duel did to the rating. `later`: the hub sends it in a moment. `unknown`: it was on its way when the connection broke. */
export type RankedRecord = { state: 'changed'; change: number; rating: number; duels: number; limit: string } | { state: 'unchanged'; reason: string } | { state: 'later' } | { state: 'unknown' };
export interface RankedRow { userId: string; name: string; rating: number; rank: number }
export interface RankedList { rows: RankedRow[]; me: RankedRow | null }

type Json = Record<string, unknown>;
const object = (value: unknown): Json | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : null);
const whole = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) ? value : null);
const count = (value: unknown): number | null => { const n = whole(value); return n !== null && n >= 0 ? n : null; };
const word = (value: unknown): string => (typeof value === 'string' ? value : '');

function readInfo(body: Json): RankedInfo | null {
  const rating = count(body.rating), duels = count(body.duels);
  if (rating === null || duels === null) return null;
  const from = object(body.listFrom), needDuels = count(from?.duels), needOpponents = count(from?.opponents);
  return { rating, duels, opponents: count(body.opponents) ?? 0, listed: body.listed === true, from: needDuels !== null && needOpponents !== null ? { duels: needDuels, opponents: needOpponents } : null };
}
export function readCheck(answer: HubAnswer): RankedCheck {
  if (!answer.ok) return { open: false, reason: answer.error, retryAt: answer.retryAt, info: null };
  const { body } = answer, open = body.open === true;
  return { open, reason: open ? '' : word(body.reason) || 'bad_answer', retryAt: whole(body.retryAt), info: readInfo(body) };
}
/** Whether ranked is there for this player: yes, no (an older hub, or it is switched off), or not known yet. */
export function rankedIsOn({ open, reason }: RankedCheck): boolean | null {
  if (open || reason === 'sign_in_required' || reason === 'maintenance') return true;
  return reason === 'ranked_off' || reason === 'unknown_call' ? false : null;
}
export function readTerms(value: unknown): RankedTerms | null {
  const body = object(value);
  if (body?.rated === false) return { rated: false, reason: word(body.reason) };
  const rating = count(body?.rating), win = whole(body?.win), draw = whole(body?.draw), lose = whole(body?.lose);
  return body?.rated === true && rating !== null && win !== null && draw !== null && lose !== null ? { rated: true, rating, win, draw, lose, limit: word(body.limit) } : null;
}
export function readRankedRecord(value: unknown): RankedRecord | null {
  const body = object(value);
  if (body?.state === 'later' || body?.state === 'unknown') return { state: body.state };
  if (body?.state === 'unchanged') return { state: 'unchanged', reason: word(body.reason) };
  const change = whole(body?.change), rating = count(body?.rating), duels = count(body?.duels);
  return body?.state === 'changed' && change !== null && rating !== null && duels !== null ? { state: 'changed', change, rating, duels, limit: word(body.limit) } : null;
}
/** The answer of `leaderboard.top`, or null when it is not one. */
export function readRankedList(value: unknown): RankedList | null {
  const body = object(value);
  if (!Array.isArray(body?.rows)) return null;
  const row = (from: unknown): RankedRow | null => {
    const line = object(from), rating = whole(line?.value), rank = whole(line?.rank);
    return rating === null || rank === null ? null : { userId: word(line!.userId), name: word(line!.name).trim() || 'Unnamed player', rating, rank };
  };
  return { rows: body.rows.map(row).filter(line => line !== null), me: row(body.me) };
}

/** "+16", "−4" or "0". */
export const signed = (points: number): string => (points > 0 ? `+${points}` : points < 0 ? `−${-points}` : '0');
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const duelsText = ({ duels }: RankedInfo): string => (duels ? `${some(duels, 'rated duel', 'rated duels')} so far.` : 'No rated duel yet. Everybody starts at 1000.');
/** On the ranked list, or what is missing. */
export function listText({ duels, opponents, listed, from }: RankedInfo): string {
  if (listed) return 'You are on the ranked list.';
  if (!from) return '';
  if (duels >= from.duels && opponents >= from.opponents) return 'After 30 days without a rated duel you leave the ranked list. Your next one puts you back.';
  return `The ranked list takes ${from.duels} rated duels against ${from.opponents} different opponents. You have ${some(duels, 'duel', 'duels')} against ${some(opponents, 'opponent', 'opponents')}.`;
}

const SAME_NETWORK = 'This duel is not rated, because you both play from the same network.';
/** Before the fight: what each end is worth, or why nothing is. The line break shows on the card and is a space elsewhere. */
export function termsText(terms: RankedTerms | null): string {
  if (!terms) return 'The hub did not say what this duel is worth.';
  if (!terms.rated) return terms.reason === 'same_network' ? SAME_NETWORK : 'This duel is not rated.';
  const less = terms.limit === 'opponent' ? (terms.win ? ' That is all that is left to win from this opponent.' : ' You have no points left to win from this opponent.') : terms.limit === 'zero' ? ' Your opponent has no more points to lose.' : '';
  return `Rated duel. You have ${terms.rating}.\nWin ${signed(terms.win)} · Draw ${signed(terms.draw)} · Loss ${signed(terms.lose)}.${less}`;
}
/** After the fight: the change and the new rating, or why nothing changed. */
export function recordWords(record: RankedRecord | null): string {
  if (!record) return 'The hub did not say what this did to your rating. Ranked in the online menu shows it.';
  if (record.state === 'later') return 'Your new rating follows in a moment…';
  if (record.state === 'unknown') return 'The connection was lost before your new rating came. Ranked in the online menu will show it.';
  if (record.state === 'unchanged') {
    return record.reason === 'same_network' ? `${SAME_NETWORK} Your rating stays the same.`
      : record.reason === 'not_saved' ? 'The hub could not save the points of this duel, so your rating has not changed.'
        : 'Your rating has not changed.';
  }
  const less = record.limit === 'opponent' ? ' Between the same two players only 60 points can change hands.' : record.limit === 'zero' ? ' Nobody falls below 0.' : '';
  return (record.change ? `Rating ${signed(record.change)}: you have ${record.rating} now.` : `Your rating stays at ${record.rating}.`) + less;
}

/** Whose fighter or page it was. Before the start the page does not know its seat, so both cases are named. */
const TEXTS: Record<string, string> = {
  // Why the player cannot look for an opponent.
  ranked_off: 'Ranked is switched off at the moment. The other online choices are still there.',
  unknown_call: 'Ranked is not available on the hub right now. The other online choices are still there.',
  sign_in_required: 'Ranked needs a hub account: a guest has no rating.',
  no_session: 'Your hub session has ended. Sign in to play ranked.',
  unauthorized: 'Your hub session has ended. Sign in to play ranked.',
  wrong_scope: 'This page is not signed in for Sproto Fighter. Sign in to play ranked.',
  check_first: 'The hub did not let this page in. Try again.',
  lost: 'The connection to the hub was lost, so the search has stopped. Search again when you are ready.',
  lost_duel: 'The connection to the hub was lost while a duel was about to begin. If it has begun, being away for more than 10 seconds usually counts as a loss. Ranked in the online menu shows your rating.',
  match_over: 'This duel was already over when your page came in. If you have a newer ranked duel in another tab or on another device, go on there. If not, look for the next opponent.',
  no_duel: 'The hub tried several times, but could not start a duel. If you are searching in another tab or on another device too, stop the search there. Then search again.',
  // Why a duel ends without a result. What it does to the rating comes after these words.
  join_timeout: 'Your opponent did not come in time. Look for the next one.',
  other_duel: 'One of you has a newer ranked duel. If it is yours, go on there, in your other tab or on your other device. If not, look for the next opponent.',
  stalled: 'The fight stood still for too long, so the hub ended it. Nobody loses, because the hub cannot tell whose connection it was. Check yours before the next duel.',
  desync: 'The two screens no longer showed the same fight, so the hub ended it.',
  input_mismatch: 'The hub saw another fight than one of the two screens, so it ended the duel.',
  flood: 'The hub ended the duel, because one connection sent far too many messages.',
  sim_mismatch: 'One of the two pages has an older version of the game. Reload this page, then look again.',
  bad_fighter: 'The hub does not know one of the two fighters. Reload the page or choose another fighter, then look again.',
  server_error: 'The hub had a problem and ended the duel. Look for the next opponent.',
  server_shutdown: 'The hub restarted and ended the duel. Try again in a minute.',
};
/** The answers that read the same for a room. Its other words are about codes and friends. */
const SHARED = ['maintenance', 'version_mismatch', 'rate_limited', 'offline', 'rpc_failed', 'bad_answer', 'bad_json'];
/** The words for a refusal, or for a duel that was cancelled. Always an answer. */
export function rankedText(reason: string, retryAt: number | null = null): string {
  return Object.hasOwn(TEXTS, reason) ? TEXTS[reason] : (SHARED.includes(reason) ? roomText(reason, { retryAt }) : null) ?? 'The hub ended this. Try again in a moment.';
}
/** These answers go away with a sign-in. */
export const needsSignIn = (reason: string): boolean => ['sign_in_required', 'no_session', 'unauthorized', 'wrong_scope'].includes(reason);

/** While a duel runs that this page has missed the start of, and once it is over. */
export const MISSED_DUEL = 'The duel began while your connection was broken, so this page cannot show it. Stay here, because leaving forfeits it. The hub ends it in about half a minute.';
export const MISSED_RESULT = 'It began while your connection was broken, so this page could not show it.';
/** How a ranked duel with a result ended, or '' for a plain knockout, which its title names. `won` is null without a winner. */
export function endText(reason: string, won: boolean | null): string {
  if (reason === 'forfeit') return won ? 'Your opponent left the duel.' : 'You were away for too long, so the duel counts as lost.';
  if (reason === 'time_up') return won === null ? 'Time is up and both have the same health: a draw.' : 'Time is up: more health wins.';
  if (reason === 'draw') return 'A double knockout is a draw.';
  if (reason === 'both_left') return 'You were both away for too long, so the duel has no result.';
  if (reason === 'timeout') return 'The duel took too long, so it has no result.';
  return '';
}
