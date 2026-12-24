import { describe, expect, it, vi } from 'vitest';
import { beginHubVisit, createHubSdk } from '@metaverse/hub-sdk';
import { createMockHub, type MockHub, type MockPage } from '@metaverse/hub-sdk/mock';
import { connectHub } from '../src/hub/link';
import { RELIC_ONLY_RECRUITS } from '../src/storyProgress';
import { isUnlocked } from '../src/hub/roster';
import { createSharedItems } from '../src/hub/sharedItems';

const GAME = 'sproto-fighter' as const;
/** One page load of the game on the mock hub, as src/main.ts does it. */
async function load(page: MockPage) {
  beginHubVisit(GAME, page.visit);
  const link = await connectHub(createHubSdk(page.env));
  const changed = vi.fn(), items = createSharedItems(changed);
  items.attach(link);
  await vi.waitFor(() => expect(items.busy).toBe(false));
  return { link, items, changed };
}
const enter = async (hub: MockHub) => hub.page(GAME, { hash: await hub.enter(GAME) });
const wearInPlaza = (hub: MockHub, slot: string, itemId: string) => hub.plaza().rpc('loadout.equip', { v: 1, target: 'hub', slot, itemId, seq: Date.now() });
const ids = (items: ReturnType<typeof createSharedItems>) => items.rows().map(row => row.id);

describe('what the player’s account wears here', () => {
  it('shows the item and the title the hub names, with the title’s name from the catalog', async () => {
    const hub = createMockHub({ player: { name: 'kenji', matureOk: true } });
    hub.player().give('pb_gavel'); hub.player().give('fighter_duelist_title');
    await wearInPlaza(hub, 'title', 'fighter_duelist_title');
    const page = await enter(hub);
    const { items } = await load(page);
    expect(items.nameplate()).toEqual({ item: null, title: 'Duelist' });
    expect(await items.wear('pb_gavel')).toBeNull();
    expect(items.nameplate()).toEqual({ item: 'pb_gavel', title: 'Duelist' });
    // The hub keeps it: another visit, and another device.
    expect((await load(hub.page(GAME, { hash: await hub.enter(GAME), device: 'phone' }))).items.nameplate()).toEqual({ item: 'pb_gavel', title: 'Duelist' });
  });

  it('shows what is worn in the plaza until the player chooses here, also nothing on purpose', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail');
    await wearInPlaza(hub, 'trail', 'hpos_speed_trail');
    const { items } = await load(await enter(hub));
    expect(items.nameplate()?.item).toBe('hpos_speed_trail');
    expect(await items.wear(null)).toBeNull();
    expect(items.nameplate()).toBeNull();
    expect((await load(await enter(hub))).items.nameplate()).toBeNull();
  });

  it('asks the hub for the catalog only when there is a title to name', async () => {
    const hub = createMockHub();
    const { items } = await load(await enter(hub));
    expect(items.available).toBe(true);
    expect(hub.calls('inventory.get')).toHaveLength(0);
  });

  it('wears nothing alone, on a hub without items, and after an inventory that fails: the game goes on', async () => {
    const hub = createMockHub();
    const alone = await load(hub.page(GAME));
    expect([alone.items.available, alone.items.nameplate(), alone.items.rows()]).toEqual([false, null, []]);
    const old = createMockHub({ features: ['identity.v1'] });
    const visit = await load(await enter(old));
    expect([visit.items.available, visit.items.nameplate()]).toEqual([false, null]);
    expect(old.calls('inventory.get')).toHaveLength(0);

    hub.player().give('fighter_duelist_title');
    await wearInPlaza(hub, 'title', 'fighter_duelist_title');
    hub.fail('inventory.get', 'offline', 1);
    const { items } = await load(await enter(hub));
    expect(items.nameplate(), 'an id is never shown in place of a name').toBeNull();
    expect(items.failed).toBe(true);
    await items.load();
    expect([items.failed, items.nameplate()?.title]).toEqual([false, 'Duelist']);
    // A later failure keeps the last answer.
    hub.fail('inventory.get', 'offline', 1);
    await items.load();
    expect([items.failed, items.nameplate()?.title, ids(items).includes('fighter_duelist_title')]).toEqual([true, 'Duelist', true]);
  });
});

describe('the Items list', () => {
  const RELICS = ['hpos10i_core', 'cones_tip', 'breakwater_coin', 'tinubu_crown'];
  /** What this game gives: the Belt with what comes with it, and the title. */
  const OWN = ['tidebreaker_belt', 'pet_fighter', 'duel_staff_fighters_might', 'hpos_skin_tidebreaker', 'nobu_champions_crown', 'pb_summon_champion_sproto', 'fighter_duelist_title'];

  it('lists what counts in this game and nothing else, with how to get what is missing', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail'); hub.player().give('cones_tip');
    const { items } = await load(await enter(hub));
    await items.load();
    expect(ids(items).sort()).toEqual([...RELICS, ...OWN, 'hpos_speed_trail', 'duel_warlock_robe'].sort());
    const row = (id: string) => items.rows().find(r => r.id === id)!;
    expect(row('hpos_speed_trail')).toMatchObject({ name: 'Speed Trail', owned: true, worn: false, wearable: true, text: 'A speed trail on your nameplate.' });
    expect(row('duel_warlock_robe')).toMatchObject({ owned: false, wearable: false, text: 'Clear the Boss Gauntlet in Sproto Duel.' });
    expect(row('cones_tip')).toMatchObject({ owned: true, wearable: false, text: 'Unlocks Pissing Sproto. One of the four for Error 333.' });
    expect(row('hpos10i_core')).toMatchObject({ owned: false, text: expect.stringMatching(/ From HPOS10I\. Unlocks sun god\. One of the four for Error 333\.$/) });
    expect(row('breakwater_coin').text).toMatch(/ From Sproto Arcade\. Unlocks Pissing Sproto\.$/);
    expect(row('fighter_duelist_title').text).toBe('Win an online duel in Sproto Fighter.');
    // Owned things first, each group in the hub's order.
    expect(items.rows().map(r => r.owned)).toEqual([...items.rows().map(r => r.owned)].sort((a, b) => Number(b) - Number(a)));
  });

  it('lists this game’s own rewards also when they have no use here, and says where they have one', async () => {
    const hub = createMockHub(), { items } = await load(await enter(hub));
    const row = (id: string) => items.rows().find(r => r.id === id)!;
    await items.load();
    expect(row('tidebreaker_belt')).toMatchObject({ owned: false, wearable: false, text: 'Win the first Story fight.' });
    for (const id of ['tidebreaker_belt', 'fighter_duelist_title']) hub.player().give(id);
    await items.load();
    expect(row('tidebreaker_belt')).toMatchObject({ owned: true, wearable: false, text: 'You earned Tidebreaker Belt.' });
    expect(row('pet_fighter')).toMatchObject({ owned: true, wearable: false, text: 'You earned Fighter Pet. Use it in the plaza.' });
    expect(row('fighter_duelist_title')).toMatchObject({ owned: true, wearable: false, text: 'Shown under your name. Titles are chosen in the plaza.' });
  });

  it('hides 18+ rows without the account’s yes, and keeps what they unlock', async () => {
    for (const matureOk of [false, true]) {
      const hub = createMockHub({ player: { matureOk } });
      for (const id of ['genesis_shard', 'pb_gavel']) hub.player().give(id);
      const { items, link } = await load(await enter(hub));
      await items.load();
      expect(ids(items).filter(id => ['genesis_shard', 'pb_gavel'].includes(id)).length).toBe(matureOk ? 2 : 0);
      if (!matureOk) expect(JSON.stringify(items.rows()), 'nor the game they come from').not.toContain('Bitcoin');
      expect(isUnlocked('sproto3215', link.relics), 'Captain Green').toBe(true);
    }
  });

  it('offers a guest what a guest can get, and the title only to an account', async () => {
    const hub = createMockHub({ player: { name: 'guest-1', guest: true } });
    hub.player().give('hpos_speed_trail');
    const { items } = await load(await enter(hub));
    await items.load();
    expect(ids(items)).toContain('duel_warlock_robe');
    expect(ids(items)).not.toContain('fighter_duelist_title');
    expect(await items.wear('hpos_speed_trail')).toBeNull();
    expect(items.nameplate()?.item).toBe('hpos_speed_trail');
  });

  it('does not offer what can no longer be won, and still lists it for its owner', async () => {
    const hub = createMockHub(), { items, link } = await load(await enter(hub)), read = link.sdk.getInventory!.bind(link.sdk);
    link.sdk.getInventory = async () => {
      const answer = await read(), defs = new Map(answer.defs);
      defs.set('duel_warlock_robe', { ...defs.get('duel_warlock_robe')!, status: 'retired' });
      return { ...answer, defs };
    };
    await items.load();
    expect(ids(items)).not.toContain('duel_warlock_robe');
    hub.player().give('duel_warlock_robe');
    await items.load();
    expect(ids(items)).toContain('duel_warlock_robe');
  });

  it('names every fighter a Relic unlocks', async () => {
    const hub = createMockHub({ player: { matureOk: true } });
    const { items } = await load(await enter(hub));
    await items.load();
    const text = items.rows().map(r => r.text).join(' ');
    for (const name of ['Yelnacio Globulous', 'Pissing Sproto', 'sun god', 'Captain Green', 'Error 333']) expect(text).toContain(name);
    expect(RELIC_ONLY_RECRUITS).toHaveLength(5);
  });
});

describe('a change the hub refuses', () => {
  it('keeps what was worn and says why', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail');
    const { items, link, changed } = await load(await enter(hub));
    await items.load();
    expect(await items.wear('hpos_speed_trail')).toBeNull();
    expect(await items.wear('duel_warlock_robe')).toMatch(/not on this account/);
    expect(items.nameplate()?.item).toBe('hpos_speed_trail');
    expect(items.rows().find(r => r.id === 'hpos_speed_trail')?.worn).toBe(true);
    hub.fail('loadout.equip', 'offline', 1);
    expect(await items.wear(null)).toMatch(/did not answer/i);
    expect(items.nameplate()?.item).toBe('hpos_speed_trail');
    // The session is over: the look stays for this visit, a change needs a sign-in.
    await hub.enter('sproto-racer');
    changed.mockClear();
    expect(await items.wear(null)).toMatch(/session has ended.*sign in/i);
    await vi.waitFor(() => expect(link.endedText).not.toBeNull());
    expect(items.nameplate()?.item).toBe('hpos_speed_trail');
  });
});

describe('answers that come late, or not at all', () => {
  /** The hub decides when a request arrives; its answers take this many ms to come back. */
  function slow(page: MockPage, times: Record<string, number>) {
    const real = page.env.client.rpc.bind(page.env.client) as (id: string, ...rest: unknown[]) => Promise<unknown>;
    page.env.client.rpc = (async (id: string, ...rest: unknown[]) => {
      const answer = real(id, ...rest);
      await answer.catch(() => {});
      await new Promise(done => setTimeout(done, times[id] ?? 0));
      return answer;
    }) as typeof page.env.client.rpc;
  }
  const ORDERS = [['before', 60, 10], ['after', 30, 90]] as const;

  it('reports a failed read when it is over, so that Try again can show', async () => {
    const hub = createMockHub(), { items, changed } = await load(await enter(hub));
    const seen: unknown[] = [];
    changed.mockImplementation(() => seen.push([items.failed, items.busy]));
    hub.fail('inventory.get', 'offline', 1);
    await items.load();
    expect(seen.at(-1)).toEqual([true, false]);
    // Any answer to a change shows that the hub is there again.
    await items.wear(null);
    expect(items.failed).toBe(false);
  });

  it.each(ORDERS)('keeps a change that is made while an older list is on its way, and answered %s it', async (_, read, change) => {
    const hub = createMockHub(), page = await enter(hub);
    hub.player().give('hpos_speed_trail');
    const { items } = await load(page);
    await items.load();
    slow(page, { 'inventory.get': read, 'loadout.equip': change });
    const reads = hub.calls('inventory.get').length, reading = items.load();
    await vi.waitFor(() => expect(hub.calls('inventory.get').length).toBe(reads + 1));
    expect(await items.wear('hpos_speed_trail')).toBeNull();
    await reading;
    expect(items.nameplate()?.item).toBe('hpos_speed_trail');
  });

  it('keeps the list and the look after a sign-out, and says that the session is over', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail');
    const { items, link } = await load(await enter(hub));
    await items.load(); await items.wear('hpos_speed_trail');
    const rows = ids(items);
    expect(items.over).toBe(false);
    // A write finds out; from then on a read is refused, or answered with an empty list.
    await hub.plaza().rpc('account.sign_out');
    expect(await items.wear(null)).toMatch(/session has ended/);
    expect(items.over).toBe(true);
    await vi.waitFor(() => expect(link.endedText).not.toBeNull());
    for (let time = 0; time < 3; time++) {
      await items.load();
      expect([items.failed, items.over, ids(items), items.nameplate()?.item]).toEqual([true, true, rows, 'hpos_speed_trail']);
    }
  });

  it('takes a list in which the account owns nothing for no answer: every account has the starters', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail');
    const { items, link } = await load(await enter(hub)), read = link.sdk.getInventory!.bind(link.sdk);
    await items.load(); await items.wear('hpos_speed_trail');
    const rows = items.rows();
    link.sdk.getInventory = async () => ({ ...await read(), items: [], shown: {} });
    await items.load();
    expect([items.failed, items.rows(), items.nameplate()?.item]).toEqual([true, rows, 'hpos_speed_trail']);
  });

  it('knows that the session is over as soon as anything finds out, without a press on the open list', async () => {
    const hub = createMockHub(), { items, link, changed } = await load(await enter(hub));
    await items.load();
    await hub.enter('sproto-racer');
    changed.mockClear();
    await link.onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' });
    await vi.waitFor(() => expect(link.endedText).not.toBeNull());
    expect([items.over, changed.mock.calls.length > 0]).toEqual([true, true]);
  });

  it('keeps them as well when a save or a win found out about the sign-out', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail');
    const { items, link } = await load(await enter(hub));
    await items.load(); await items.wear('hpos_speed_trail');
    await hub.plaza().rpc('account.sign_out');
    await link.onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' });
    await vi.waitFor(() => expect(link.endedText).not.toBeNull());
    await items.load();
    expect([items.over, ids(items).length > 0, items.nameplate()?.item]).toEqual([true, true, 'hpos_speed_trail']);
  });

  it.each(ORDERS)('shows a change whose answer got lost as the hub has it, also when it is lost %s an older list came', async (_, read, change) => {
    const hub = createMockHub(), page = await enter(hub);
    hub.player().give('hpos_speed_trail');
    const { items } = await load(page);
    await items.load();
    slow(page, { 'inventory.get': read, 'loadout.equip': change });
    hub.fail('loadout.equip', 'lost_answer', 1);
    const reads = hub.calls('inventory.get').length;
    void items.load();
    await vi.waitFor(() => expect(hub.calls('inventory.get').length).toBe(reads + 1));
    expect(await items.wear('hpos_speed_trail')).toMatch(/did not answer/);
    await vi.waitFor(() => expect(items.nameplate()?.item).toBe('hpos_speed_trail'));
  });

  it('takes a list without a catalog for a failed read, which can be tried again', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail');
    const { items, link } = await load(await enter(hub));
    await items.load(); await items.wear('hpos_speed_trail');
    const empty = { ...await link.sdk.getInventory!(), defs: new Map(), items: [], shown: {} };
    const read = link.sdk.getInventory!.bind(link.sdk);
    link.sdk.getInventory = async () => empty;
    await items.load();
    expect([items.failed, items.over, ids(items).length > 0, items.nameplate()?.item]).toEqual([true, false, true, 'hpos_speed_trail']);
    link.sdk.getInventory = read;
    await items.load();
    expect([items.failed, items.nameplate()?.item]).toEqual([false, 'hpos_speed_trail']);
  });

  it('offers no items when the session was over before they could be read', async () => {
    const hub = createMockHub(), { link, items } = await load(await enter(hub));
    // Another game took the session over, so the SDK still has one.
    await hub.enter('sproto-racer');
    await items.wear(null);
    await vi.waitFor(() => expect(link.endedText).not.toBeNull());
    const late = createSharedItems(() => {});
    late.attach(link);
    expect(late.available).toBe(false);
  });

  it('asks for what is worn when the hub could not say it at the start', async () => {
    const hub = createMockHub();
    hub.player().give('hpos_speed_trail');
    const first = await load(await enter(hub));
    await first.items.wear('hpos_speed_trail');
    first.link.session!.worn = undefined;
    const items = createSharedItems(() => {});
    items.attach(first.link);
    await vi.waitFor(() => expect(items.nameplate()?.item).toBe('hpos_speed_trail'));
  });

  it('shows what another device chose since, when the hub refuses for that', async () => {
    const hub = createMockHub();
    for (const id of ['hpos_speed_trail', 'duel_warlock_robe']) hub.player().give(id);
    const here = await load(await enter(hub));
    await here.items.load();
    // The other device's clock is ahead.
    const later = Date.now() + 60_000, clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    await hub.plaza().rpc('loadout.equip', { v: 1, target: GAME, slot: 'nameplate', itemId: 'duel_warlock_robe', seq: later });
    clock.mockRestore();
    const reads = hub.calls('inventory.get').length;
    expect(await here.items.wear('hpos_speed_trail')).toMatch(/another screen/);
    expect(here.items.nameplate()?.item).toBe('duel_warlock_robe');
    await vi.waitFor(() => expect(hub.calls('inventory.get').length).toBe(reads + 1));
  });
});
