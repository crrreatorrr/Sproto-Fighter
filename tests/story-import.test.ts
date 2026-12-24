import { describe, expect, it } from 'vitest';
import { beginHubVisit, createHubSdk, createProgressStore } from '@metaverse/hub-sdk';
import { createMockHub, type MockHub, type MockPage } from '@metaverse/hub-sdk/mock';
import { PLAYABLE_FIGHTERS } from '../src/core';
import { LEGACY_STORY_SAVE_KEY, RELIC_ONLY_RECRUITS, STARTER_FIGHTERS, STORY_ENCOUNTERS, STORY_SAVE_KEY, createStoryProgress, type SaveStorage } from '../src/storyProgress';
import { connectHub } from '../src/hub/link';

const GAME = 'sproto-fighter' as const;
interface Save { version: 3; cleared: string[]; unlocked: string[]; godModeUnlocked: boolean }
const save = (cleared: string[] = [], unlocked: string[] = [], godModeUnlocked = false): Save => ({ version: 3, cleared, unlocked, godModeUnlocked });
const wins = (from: number, to: number) => STORY_ENCOUNTERS.slice(from, to).map(e => e.id);

/** What src/accountProgress.ts and src/main.ts do with one page load. */
async function open(page: MockPage) {
  const start = beginHubVisit(GAME, page.visit);
  const progress = createStoryProgress(page.env.local as SaveStorage, undefined, undefined, createProgressStore);
  if (start.kind !== 'none') progress.hold();
  const link = await connectHub(createHubSdk(page.env));
  if (link.connected && link.playerId) await progress.attach(link.sdk, link.playerId); else progress.release();
  return { progress, link, offer: await progress.importOffer() };
}
/** A player with `device` on this browser signs in to an account that holds `account`. */
async function signIn(device: unknown, account?: Save, options: Parameters<typeof createMockHub>[0] = {}, key = STORY_SAVE_KEY) {
  const hub = createMockHub({ player: { name: 'kenji' }, ...options });
  if (account) hub.player().save(GAME, account as unknown as Record<string, unknown>);
  const page = hub.page(GAME);
  page.env.local!.setItem(key, JSON.stringify(device));
  const alone = await open(page);
  expect(alone.offer, 'play without an account is never asked').toBeNull();
  alone.link.signIn();
  const back = page.reload(await hub.signIn(page.left()!));
  return { hub, page: back, ...(await open(back)) };
}
const cloud = (hub: MockHub) => hub.player().save(GAME).data as unknown as Save;

// The SDK's mock hub comes with 0.17.0: with the vendored 0.16.1 these skip themselves.
describe.skipIf(!createMockHub)('adding this browser’s story progress to an account', () => {
  it('asks after a sign-in, through the SDK itself, and adds the wins and recruits once', async () => {
    const device = save(wins(0, 4), ['rivet']);
    const { hub, page, progress, offer } = await signIn(device);
    expect(progress.snapshot().cleared, 'nothing moves without a yes').toEqual([]);
    expect(offer?.accountName).toBe('kenji');
    expect(offer?.summary).toEqual(['4 story wins', `${new Set([...STORY_ENCOUNTERS.slice(0, 4).flatMap(e => e.opponents), 'rivet']).size} fighters`]);
    expect(await offer!.accept()).toBe('imported');
    expect(cloud(hub).cleared).toEqual(wins(0, 4));
    expect(cloud(hub).unlocked).toContain('rivet');
    expect(progress.snapshot().cleared).toEqual(wins(0, 4));
    expect(JSON.parse(page.env.local!.getItem(STORY_SAVE_KEY)!), 'the browser’s own save is never changed').toEqual(device);
    const later = await open(page.reload());
    expect(later.offer, 'it asks once').toBeNull();
    expect(later.progress.snapshot().cleared).toEqual(wins(0, 4));
    // An import is not a win: nothing is reported or paid for it.
    for (const rpc of ['session.event', 'tickets.earn', 'score.submit']) expect(hub.calls(rpc), rpc).toEqual([]);
  });

  it('offers saves from before v3 too, which stay out of the account until the player says yes', async () => {
    const { hub, progress, offer } = await signIn({ version: 1, cleared: [] }, undefined, {}, LEGACY_STORY_SAVE_KEY);
    expect(progress.isUnlocked('rivet' as never)).toBe(false);
    expect(offer?.summary).toEqual(['1 fighter']);
    expect(await offer!.accept()).toBe('imported');
    expect(progress.isUnlocked('rivet' as never)).toBe(true);
    expect(cloud(hub).unlocked).toContain('rivet');
  });

  it('"Not mine" leaves the account alone and is remembered on this browser', async () => {
    const { hub, page, offer } = await signIn(save(wins(0, 2)), save(wins(5, 6)));
    await offer!.decline();
    expect((await open(page.reload())).offer).toBeNull();
    expect(cloud(hub).cleared).toEqual(wins(5, 6));
  });

  it('a question that was only closed comes back on the next visit', async () => {
    const { page } = await signIn(save(wins(0, 2)));
    expect((await open(page.reload())).offer).not.toBeNull();
  });

  it('never asks a guest, on a hub without the import, or when the browser has nothing the account lacks', async () => {
    expect((await signIn(save(wins(0, 2)), undefined, { player: { name: 'kenji', guest: true } })).offer).toBeNull();
    expect((await signIn(save(wins(0, 2)), undefined, { features: [] })).offer).toBeNull();
    expect((await signIn(save(wins(0, 2)), save(wins(0, 3)))).offer).toBeNull();
    expect((await signIn(save([], [...RELIC_ONLY_RECRUITS]))).offer, 'a Relic fighter alone is nothing to add').toBeNull();
    // Earned on a shorter route that has grown since: God Mode is the account's own.
    expect((await signIn(save([], [], true))).offer).toBeNull();
  });

  it('keeps everything the account had, brings no Relic fighter, and has nothing left to add afterwards, over many saves', async () => {
    let seed = 20261223;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const some = <T,>(all: readonly T[], share: number) => all.filter(() => random() < share);
    const future = ['story-v1-someone-new', 'story-v3-gauntlet-new+newer'], singles = ['story-v1-nick', 'story-v1-guest07', 'story-v1-sproto865', 'story-v1-sproto943'];
    const generated = (share: number) => save([...some(STORY_ENCOUNTERS, share).map(e => e.id), ...some([...future, ...singles], .3)], [...new Set([...some(PLAYABLE_FIGHTERS, share * random()), ...some(RELIC_ONLY_RECRUITS, .5), ...some(['someone-new'], .3)])], random() < .3);
    let asked = 0;
    for (let round = 0; round < 60; round++) {
      // From empty to a finished route, and unequal on the two sides.
      const device = generated([0, .02, .3, 1][round % 4]), account = generated([0, .05, .6, 1][Math.floor(round / 4) % 4]);
      const { hub, page, progress, offer } = await signIn(device, account);
      const before = progress.snapshot(), held = cloud(hub);
      if (!offer) continue;
      asked++;
      expect(await offer.accept()).toBe('imported');
      const after = progress.snapshot(), stored = cloud(hub);
      // Nothing the account had is lost, unknown ids from a newer version included.
      expect(stored.cleared).toEqual(expect.arrayContaining(held.cleared));
      expect(stored.unlocked).toEqual(expect.arrayContaining(held.unlocked));
      expect(held.godModeUnlocked && !stored.godModeUnlocked).toBe(false);
      // Everything the browser had is there, but for the five the hub alone hands out.
      expect(after.cleared).toEqual(expect.arrayContaining(device.cleared.filter(id => STORY_ENCOUNTERS.some(e => e.id === id))));
      expect(stored.unlocked).toEqual(expect.arrayContaining(device.unlocked.filter(id => !RELIC_ONLY_RECRUITS.includes(id))));
      expect(stored.unlocked.filter(id => RELIC_ONLY_RECRUITS.includes(id)).sort()).toEqual(held.unlocked.filter(id => RELIC_ONLY_RECRUITS.includes(id)).sort());
      expect(stored.godModeUnlocked, 'God Mode comes with the finished route, never from the browser’s save').toBe(held.godModeUnlocked || after.completed);
      expect(after.cleared.length + after.unlocked.length).toBeGreaterThan(before.cleared.length + before.unlocked.length);
      expect((await open(page.reload())).offer, 'a second run finds nothing').toBeNull();
    }
    expect(asked).toBeGreaterThan(20);
  });

  it('has no answer yet while the account’s own progress cannot be read, and has one once it is in', async () => {
    const hub = createMockHub({ player: { name: 'kenji' } }), page = hub.page(GAME, { hash: await hub.enter(GAME) });
    page.env.local!.setItem(STORY_SAVE_KEY, JSON.stringify(save(wins(0, 2))));
    hub.fail('save.get', 'offline', 1);
    const { progress, offer } = await open(page);
    expect([offer, progress.importOffer()]).toEqual([null, null]);
    await progress.flush();
    expect((await progress.importOffer())?.summary[0]).toBe('2 story wins');
  });

  it('keeps wins for the account after a sign-out on the open page, until the player signs in again', async () => {
    const { hub, page, progress, link } = await signIn(save(), save(wins(0, 1)));
    await hub.plaza().rpc('account.sign_out');
    // The next report finds out.
    await link.onRoundEnd({ winner: 0, mode: 'cpu', storyWorld: null, storyRival: 'vela', stage: 'yacht', fighter: 'rivet' });
    expect(link.savesStopped).not.toBeNull();
    const next = STORY_ENCOUNTERS[1];
    progress.begin(next.index);
    next.opponents.forEach((_, wave) => progress.win(next.index, wave));
    await progress.flush();
    expect(cloud(hub).cleared).toEqual(wins(0, 1));
    link.signIn();
    const back = await open(page.reload(await hub.signIn(page.left()!)));
    expect(back.progress.snapshot().cleared).toEqual(wins(0, 2));
    await back.progress.flush();
    expect(cloud(hub).cleared).toEqual(wins(0, 2));
  });

  it('gives a page that loads after a sign-out the browser’s own progress, never the last player’s', async () => {
    const { hub, page } = await signIn(save(wins(4, 5)), save(wins(0, 2)));
    await hub.plaza().rpc('account.sign_out');
    const alone = await open(page.reload());
    expect([alone.link.connected, alone.progress.snapshot().owner, alone.progress.snapshot().cleared, alone.offer]).toEqual([false, 'device', wins(4, 5), null]);
  });

  it('adds up progress another device saved while the question was open', async () => {
    const { hub, offer } = await signIn(save(wins(0, 2)), save(wins(3, 4)));
    hub.player().save(GAME, save(wins(3, 6), [...STARTER_FIGHTERS]) as unknown as Record<string, unknown>);
    expect(await offer!.accept()).toBe('imported');
    expect(new Set(cloud(hub).cleared)).toEqual(new Set([...wins(0, 2), ...wins(3, 6)]));
  });
});
