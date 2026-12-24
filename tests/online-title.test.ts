import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { beginHubVisit, createHubSdk } from '@metaverse/hub-sdk';
import { createMockHub, type MockHub } from '@metaverse/hub-sdk/mock';
import { announceOnlineWin, onlineTitleNote } from '../src/hub/onlineTitle';
import { connectHub, type HubLink } from '../src/hub/link';
import type { DuelOutcome } from '../src/net/hubDuel';

const GAME = 'sproto-fighter' as const, TITLE = 'fighter_duelist_title';
const outcome = (change: Partial<DuelOutcome> = {}) => ({ status: 'settled', winnerSeat: 0, reason: 'verified', wager: false, ...change }) as DuelOutcome;
/** One page load in the hub visit that is open, or in a new one. */
async function visit(hub: MockHub) {
  const page = hub.page(GAME, { hash: await hub.enter(GAME) });
  beginHubVisit(GAME, page.visit);
  const link = await connectHub(createHubSdk(page.env)), lines: string[] = [];
  return { link, lines, ends: (result: DuelOutcome | null, seat = 0) => announceOnlineWin(link, result, seat, (title, sub) => lines.push(`${title} | ${sub}`)) };
}
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);

// The SDK's mock hub comes with 0.17.0: with the vendored 0.16.1 these skip themselves.
describe.skipIf(!createMockHub)('the title for the first online win', () => {
  beforeEach(() => { vi.useFakeTimers({ now: Date.UTC(2026, 11, 1) }); });
  afterEach(() => { vi.useRealTimers(); });

  it('is announced once, also when the hub gives it after the result', async () => {
    const hub = createMockHub(), { link, lines, ends } = await visit(hub);
    void ends(outcome());
    await seconds(3); hub.player().give(TITLE);
    expect(lines).toEqual([]);
    await seconds(4);
    expect(lines).toEqual([expect.stringMatching(/^New title \| You earned Duelist\. Use it in .+\.$/)]);
    // The next win, and an outcome that a reconnect brings a second time.
    void ends(outcome()); void ends(outcome()); await seconds(10);
    expect(lines).toHaveLength(1);
    expect(onlineTitleNote(link), 'nothing left to say').toBe('');
    expect(hub.calls().filter(call => JSON.stringify(call).includes('srv.')), 'the game asks for nothing itself').toEqual([]);
  });

  it('is announced once for two results at the same moment', async () => {
    const hub = createMockHub(), { lines, ends } = await visit(hub);
    hub.player().give(TITLE);
    void ends(outcome()); void ends(outcome()); await seconds(10);
    expect(lines).toHaveLength(1);
  });

  it('is no news on a later visit', async () => {
    const hub = createMockHub();
    const first = await visit(hub);
    void first.ends(outcome()); hub.player().give(TITLE);
    const later = await visit(hub);
    void later.ends(outcome()); await seconds(10);
    expect(later.lines).toEqual([]);
    expect(onlineTitleNote(later.link)).toBe('');
  });

  it('is not looked for after a loss, a draw, a refund or a cancelled match', async () => {
    const hub = createMockHub(), { lines, ends } = await visit(hub);
    hub.player().give(TITLE);
    for (const end of [outcome({ winnerSeat: 1 }), outcome({ winnerSeat: 2 }), outcome({ status: 'refunded', winnerSeat: null }), outcome({ status: 'cancelled', winnerSeat: null })]) void ends(end);
    await seconds(10);
    expect([lines, hub.calls('inventory.get')]).toEqual([[], []]);
    void ends(outcome({ winnerSeat: 1, reason: 'forfeit' }), 1); await seconds(10);
    expect(lines, 'the right seat wins too').toHaveLength(1);
  });

  it('is looked for when the connection was lost before the result', async () => {
    const hub = createMockHub(), { lines, ends } = await visit(hub);
    void ends(null); hub.player().give(TITLE); await seconds(10);
    expect(lines).toHaveLength(1);
  });

  it('comes alone: the Belt has its own message', async () => {
    const hub = createMockHub(), { lines, ends } = await visit(hub);
    hub.player().give('tidebreaker_belt');
    void ends(outcome()); await seconds(10);
    expect(lines).toEqual([]);
  });

  it('says nothing once the session is over, without a hub, and when the hub fails', async () => {
    const hub = createMockHub(), { link, lines, ends } = await visit(hub);
    hub.player().give(TITLE);
    void ends(outcome());
    // The SDK learns of the sign-out from its next call.
    await hub.plaza().rpc('account.sign_out'); await link.onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' });
    await seconds(1); expect(link.endedText).not.toBeNull();
    await seconds(10); void ends(outcome()); await seconds(10);
    expect([lines, hub.calls('inventory.get')]).toEqual([[], []]);

    const broken = createMockHub(), other = await visit(broken);
    broken.fail('inventory.get', 'offline', 9); broken.player().give(TITLE);
    await Promise.all([other.ends(outcome()), seconds(10)]);
    expect(other.lines).toEqual([]);

    const page = createMockHub().page(GAME), alone = await connectHub(createHubSdk(page.env));
    await announceOnlineWin(alone, outcome(), 0, () => { throw new Error('no hub, no title'); });
    expect(onlineTitleNote(alone)).toBe('');
  });
});

describe.skipIf(!createMockHub)('what the online screen says about it', () => {
  const note = async (hub: MockHub) => onlineTitleNote((await visit(hub)).link as HubLink);
  it('names the title to who can win it, and tells a guest why not', async () => {
    expect(await note(createMockHub())).toMatch(/signed-in.*Duelist/);
    expect(await note(createMockHub({ player: { name: 'guest-1', guest: true } }))).toMatch(/guest.*no title/i);
    expect(await note(createMockHub({ features: ['identity.v1'] })), 'a hub without items').toBe('');
    const { link } = await visit(createMockHub());
    link.session!.items = [];
    expect(onlineTitleNote(link), 'nobody knows whether the player has it').toBe('');
  });
  it('gives a guest nothing to announce', async () => {
    const hub = createMockHub({ player: { name: 'guest-1', guest: true } });
    vi.useFakeTimers(); const { lines, ends } = await visit(hub);
    void ends(outcome()); await seconds(10); vi.useRealTimers();
    expect([lines, hub.calls('inventory.get')]).toEqual([[], []]);
  });
});
