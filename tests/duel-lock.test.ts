import { describe, expect, it } from 'vitest';
import { ROSTER } from '../src/core';
import { duelLockNotice } from '../src/hub/duelLock';
import { ALL_FOUR_RELICS, ALL_RELICS_FIGHTER, RELIC_FIGHTERS, RELIC_ONLY_FIGHTERS } from '../src/hub/roster';

describe('a duel the hub cancels with fighter_locked', () => {
  it('names the player’s own locked fighter, the Relic to earn and the other way out', () => {
    const notice = duelLockNotice('sproto3152', [], false);
    expect(notice.whose).toBe('mine');
    expect(notice.title).toBe(`${ROSTER.sproto3152.name} is locked`);
    expect(notice.copy).toContain("Earn Cone's Tip in NOBU: Saviour Dog or Breakwater Coin in Sproto Arcade to unlock this fighter, or choose another one.");
  });
  it('covers every fighter the hub checks, and counts what is still missing for the one that needs all four', () => {
    for (const id of RELIC_ONLY_FIGHTERS) expect(duelLockNotice(id, [], false).whose, id).toBe('mine');
    expect(duelLockNotice(ALL_RELICS_FIGHTER, ALL_FOUR_RELICS.slice(1), false).copy).toContain('1 still missing');
  });
  it('blames the opponent only when this player’s fighter needs no Relic', () => {
    const notice = duelLockNotice('highsproto', [], false);
    expect(notice.whose).toBe('theirs');
    expect(notice.copy).toContain(`${ROSTER.highsproto.name} is fine`);
  });
  it('does not guess when a Relic fighter looks unlocked here but the hub refused someone', () => {
    for (const [relic, id] of Object.entries(RELIC_FIGHTERS)) {
      const notice = duelLockNotice(id, [relic], false);
      expect(notice.whose, id).toBe('unknown');
      expect(notice.copy).toContain(ROSTER[id].name);
    }
  });
  it('says no Tickets were taken for a wager, and does not mention Tickets otherwise', () => {
    for (const [fighter, relics] of [['captain', []], ['highsproto', []], ['captain', ['tinubu_crown']]] as const) {
      expect(duelLockNotice(fighter, relics, true).copy).toContain('No Tickets were taken.');
      expect(duelLockNotice(fighter, relics, false).copy).not.toContain('Ticket');
    }
  });
});
