import { ROSTER, type PlayableFighterId } from '../core';
import { lockReason, requiredRelics } from './roster';

/** What the player reads when the hub cancels a duel with `fighter_locked`, and whose pick it was. */
export interface DuelLockNotice {
  title: string;
  copy: string;
  /** The hub's cancel names a seat, but no seats were given out yet, so this side works out whose fighter it was. */
  whose: 'mine' | 'theirs' | 'unknown';
}

/**
 * The hub checks both picks before a duel starts (sproto_duel.ts, `fighter_locked`): a fighter another game's
 * Relic unlocks needs that Relic on the player's account. Nothing is staked by then.
 * `relics` is what the hub said this account owns when the visit began.
 */
export function duelLockNotice(fighter: PlayableFighterId, relics: readonly string[], wager: boolean): DuelLockNotice {
  const { name } = ROSTER[fighter], stake = wager ? ' No Tickets were taken.' : '';
  const missing = lockReason(fighter, relics);
  if (missing) return {
    whose: 'mine', title: `${name} is locked`,
    copy: `${name} is not unlocked on your hub account, so the match did not start.${stake} ${missing} to unlock this fighter, or choose another one.`,
  };
  if (requiredRelics(fighter).length === 0) return {
    whose: 'theirs', title: 'Your opponent’s fighter is locked',
    copy: `They picked a fighter their hub account has not unlocked, so the match did not start.${stake} ${name} is fine: start again to look for another opponent.`,
  };
  // A Relic fighter this visit counts as unlocked: the opponent's pick, or a Relic the hub no longer lists here.
  return {
    whose: 'unknown', title: 'A fighter is locked',
    copy: `One of the two fighters is not unlocked on its player’s hub account, so the match did not start.${stake} Start again to look for another opponent. If this repeats with ${name}, choose another fighter, or return to the hub and open the game again.`,
  };
}
