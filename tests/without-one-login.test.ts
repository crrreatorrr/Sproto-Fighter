import { afterEach, describe, expect, it, vi } from 'vitest';
import * as hubSdk from '@metaverse/hub-sdk';
import { HubSdkError, createHubSdk, createProgressStore, memoryKeyValue, type HubSdk } from '@metaverse/hub-sdk';
import { createAccountPrompts } from '../src/hub/accountPrompts';
import { connectHub, HubLink, NO_HUB_TEXT } from '../src/hub/link';
import { ONE_LOGIN } from '../src/hub/nextSdk';
import { announceOnlineWin, onlineTitleNote } from '../src/hub/onlineTitle';
import { createSharedItems } from '../src/hub/sharedItems';
import { OnlineMatch } from '../src/net/onlineMatch';
import { STORY_ENCOUNTERS, STORY_SAVE_KEY, createStoryProgress, type SaveStorage } from '../src/storyProgress';

const GAME = 'sproto-fighter' as const;
/** The page in a visit of a hub that already has everything 0.17.0 asks for, and a browser with progress of its own. */
async function visit(newItems: string[] = []) {
  const session = memoryKeyValue(), local = memoryKeyValue(), asked: string[] = [];
  session.setItem(`hub:${GAME}:session`, JSON.stringify({ game: GAME, playerId: 'p1', ranked: false, sid: 's1', token: 't', effects: {}, relics: [], ticketsCapLeft: 200 }));
  local.setItem(STORY_SAVE_KEY, JSON.stringify({ version: 3, cleared: STORY_ENCOUNTERS.slice(0, 3).map(e => e.id), unlocked: ['vela'], godModeUnlocked: false }));
  const rpc = async (id: string) => {
    asked.push(id);
    if (id === 'profile.get') return { playerId: 'p1', relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 1, items: ['pb_gavel', ...newItems], features: ['items.v1', 'import.v1'], account: { name: 'kenji', guest: false, matureOk: true }, worn: { nameplate: 'pb_gavel', title: 'fighter_duelist_title' } };
    if (id.startsWith('save.')) return { data: null, updatedAt: 0 };
    throw new HubSdkError('unknown_rpc', id);
  };
  vi.stubGlobal('sessionStorage', session);
  const link = await connectHub(createHubSdk({ client: { rpc, authenticateDevice: vi.fn() } as never, session, local, now: () => Date.now(), hubUrl: '/hub/', readHash: () => '', writeHash() {}, assign() {}, releasePointer() {}, clearBeforeUnload() {} }));
  const progress = createStoryProgress(local as unknown as SaveStorage, undefined, undefined, createProgressStore);
  await progress.attach(link.sdk, link.playerId!);
  return { link, progress, asked };
}

// Goes away with src/hub/nextSdk.ts once SDK 0.17.0 is vendored. scripts/phone-menus-browser.mjs and
// scripts/online-locked-browser.mjs look at the real page for the same.
describe.skipIf(ONE_LOGIN)('with the vendored SDK 0.16.1 a player notices nothing of what 0.17.0 brings', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('a visit is the visit it was: no name, no items, no question, no title', async () => {
    const { link, progress, asked } = await visit();
    expect([link.connected, link.account, link.endedText, link.savesStopped]).toEqual([true, null, null, null]);
    const items = createSharedItems(() => {});
    items.attach(link);
    expect([items.available, items.nameplate(), items.rows()]).toEqual([false, null, []]);
    expect(progress.snapshot().cloud, 'the account’s own progress is in: with 0.17.0 the question would come now').toBe('synced');
    const prompts = createAccountPrompts({ signIn: vi.fn(), notify: vi.fn() });
    prompts.importFrom(() => progress.importOffer());
    for (let frame = 0; frame < 5; frame++) { expect(prompts.take('select')).toBeNull(); await Promise.resolve(); }
    expect(onlineTitleNote(link)).toBe('');
    const said = vi.fn();
    await announceOnlineWin(link, { status: 'settled', winnerSeat: 0, reason: 'verified', wager: false } as never, 0, said);
    expect(said).not.toHaveBeenCalled();
    expect(asked.filter(id => !/^(profile|save)\./.test(id)), 'and the hub is asked nothing new').toEqual([]);
  });

  /** The game's own SDK, as the page makes it, with the hub at an address without a slash at its end. */
  async function open(storage: object, hash = '') {
    const assign = vi.fn(), location = { protocol: 'https:', hostname: 'fighter.test', host: 'fighter.test', origin: 'https://fighter.test', pathname: '/', search: '', hash, assign };
    vi.stubEnv('VITE_HUB_URL', 'https://hub.test/hub');
    vi.stubEnv('VITE_NAKAMA_SERVER_KEY', 'test-key');
    vi.stubGlobal('sessionStorage', storage);
    vi.stubGlobal('window', { location, sessionStorage: storage, localStorage: memoryKeyValue(), history: { replaceState() {} } });
    vi.stubGlobal('document', { pointerLockElement: null });
    const token = `e30.${btoa(JSON.stringify({ uid: 'p1', exp: 4102444800, vrs: { game: GAME, sid: 's1' } }))}.sig`;
    const answer = { playerId: 'p1', sid: 's1', token, refresh_token: 'r', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 1 };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } })));
    return { link: await connectHub(), assign };
  }

  it('knows a visit by the session kept for this tab, and goes back to the address the build names', async () => {
    const stored = memoryKeyValue(), blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
    stored.setItem(`hub:${GAME}:session`, JSON.stringify({ game: GAME, playerId: 'p1', ranked: false, sid: 's1', token: 't', effects: {}, relics: [], ticketsCapLeft: 200 }));
    for (const [name, storage, hash, connected] of [['in a visit', stored, '', true], ['without one', memoryKeyValue(), '', false], ['with a ticket and no storage', blocked, '#t=ticket', false]] as const) {
      const { link, assign } = await open(storage, hash);
      expect([link.connected, link.error], name).toEqual([connected, null]);
      link.exitHub();
      expect([...new Set(assign.mock.calls.map(([url]) => url))], name).toEqual([`https://hub.test/hub#from=${GAME}`]);
    }
  });

  it('says about a report what it said before', async () => {
    const reported = async (error: unknown, round: object) => {
      const link = new HubLink({ reportEvent: vi.fn(async () => { throw error; }), getTicketBalance: vi.fn(async () => ({ balance: 40 })) } as unknown as HubSdk), notes: string[] = [];
      link.attach({ playerId: 'p', ranked: false, relics: [], effects: {}, ticketsCapLeft: 200, serverTime: 0 });
      await link.onRoundEnd({ winner: 0, mode: 'cpu', stage: 'yacht', fighter: 'rivet', ...round } as never, (title, sub) => notes.push(`${title} | ${sub}`));
      return notes;
    };
    const kept = 'Boss defeated | Tickets not confirmed yet: the report is kept and sent again when the hub is reachable';
    const refused = (code: string) => `Boss defeated | No Tickets credited: the hub refused the report (${code})`;
    const error = (code: string, status?: number) => new HubSdkError(code, `text of ${code}`, status);
    const cases: [unknown, string][] = [
      [new TypeError('Failed to fetch'), kept],
      ...['session_closed', 'unauthorized', 'not_game_session', 'missing_ticket_key', 'missing_recovery_pepper', 'rpc_failed', 'timeout', 'maintenance', 'too_soon', 'rate_limited'].map(code => [error(code), kept] as [unknown, string]),
      [error('bad_event', 404), kept], [error('bad_event', 500), kept], [error('bad_event'), refused('bad_event')], [error('realm_mismatch'), refused('realm_mismatch')],
      [error('daily_ticket_cap'), 'Boss defeated | No Tickets credited: today\'s Ticket limit is reached'], [error('daily_ticket_cap', 429), 'Boss defeated | No Tickets credited: today\'s Ticket limit is reached'],
      [error('session_ticket_cap'), 'Boss defeated | No Tickets credited: this visit\'s Ticket limit is reached'], [error('session_ticket_cap', 429), 'Boss defeated | No Tickets credited: this visit\'s Ticket limit is reached'],
    ];
    for (const [why, text] of cases) {
      expect(await reported(why, { storyWorld: null, storyRival: 'vela' }), String(why)).toEqual([text]);
      expect(await reported(why, { storyWorld: 1 }), 'the Belt').toEqual([`Hub | ${(why as Error).message}`]);
    }
  });

  it('sends an online player without a visit to the cabinet, not to a Sign in that is not there', async () => {
    vi.stubGlobal('window', { sessionStorage: memoryKeyValue() });
    const phases: unknown[][] = [];
    await new OnlineMatch({ noHubText: NO_HUB_TEXT, onPhase: (...phase: unknown[]) => phases.push(phase), onStart() {}, onEvent() {}, onOutcome() {} } as never).queue({ wager: false, fighter: 'rivet', stage: 'yacht' });
    expect(phases).toEqual([['failed', 'Online play needs the hub: open Sproto Fighter from the arcade cabinet.']]);
  });
});

it('src/hub/nextSdk.ts finds one login exactly in an SDK that has it', () => {
  expect(ONE_LOGIN).toBe('beginHubVisit' in hubSdk);
});
