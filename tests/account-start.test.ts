import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockHub, type MockHub } from '@metaverse/hub-sdk/mock';
import { createHubSdk } from '@metaverse/hub-sdk';
import { hubPageUrl } from '../src/hub/link';

const GAME = 'sproto-fighter' as const;
/** The browser as `src/accountProgress.ts` finds it when the page loads. */
function page(address: string, session = new Map<string, string>(), referrer = 'https://play.example.test/hub/') {
  const at = new URL(address, 'https://play.example.test'), storage = (map: Map<string, string>) => ({ getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) });
  const location = { get href() { return at.href; }, get hash() { return at.hash; }, get search() { return at.search; }, get pathname() { return at.pathname; }, origin: at.origin, host: at.host, hostname: at.hostname, protocol: at.protocol, assign: vi.fn(), reload: vi.fn() };
  const heard: [string, (event: object) => void][] = [];
  const history = { state: null, replaceState: (_: unknown, __: string, next: string) => { const to = new URL(next, at); at.pathname = to.pathname; at.search = to.search; at.hash = to.hash; } };
  const window = { location, history, sessionStorage: storage(session), localStorage: storage(new Map()), addEventListener: (type: string, run: (event: object) => void) => void heard.push([type, run]) };
  for (const [name, value] of Object.entries({ window, location, history, document: { referrer, pointerLockElement: null }, sessionStorage: window.sessionStorage, localStorage: window.localStorage })) vi.stubGlobal(name, value);
  return { reload: location.reload, hears: (type: string, event: object) => heard.forEach(([name, run]) => { if (name === type) run(event); }), address: () => at.pathname + at.search + at.hash, session, left: () => location.assign.mock.calls.at(-1)?.[0] as string | undefined };
}

describe('the first thing the page does with its address', () => {
  let hub: MockHub;
  beforeEach(() => { vi.resetModules(); hub = createMockHub(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('puts back the address the player left before anything reads it, and holds progress until the account is known', async () => {
    const before = page('/sproto-fighter/?perf=1#x=1');
    createHubSdk({ client: hub.client, hubUrl: hubPageUrl() }).signIn!(GAME);
    // The hub comes back to the bare game page with a ticket.
    const back = page(`/sproto-fighter/${await hub.signIn(`https://play.example.test${before.left()}`)}`, before.session);
    const { storyProgress } = await import('../src/accountProgress');
    expect(back.address()).toMatch(/^\/sproto-fighter\/\?perf=1#/);
    expect(back.address()).toMatch(/[#&]x=1(&|$)/);
    expect(storyProgress.snapshot().owner).toBe('pending');
  });

  it('takes a ticket from the hub the build names, also on another host', async () => {
    vi.stubEnv('VITE_HUB_URL', 'https://hub.example.test/hub');
    const arrived = page('/sproto-fighter/#t=ticket', new Map(), 'https://hub.example.test/hub');
    const { storyProgress } = await import('../src/accountProgress');
    expect([arrived.address(), storyProgress.snapshot().owner]).toEqual(['/sproto-fighter/#t=ticket', 'pending']);
  });

  it('plays on its own at once without a visit', async () => {
    const alone = page('/sproto-fighter/?perf=1');
    const { storyProgress } = await import('../src/accountProgress');
    expect([alone.address(), storyProgress.snapshot().owner]).toEqual(['/sproto-fighter/?perf=1', 'device']);
  });

  it('starts again when the browser’s Back shows the page as it was: another account may play by now', async () => {
    const shown = page('/sproto-fighter/');
    await import('../src/accountProgress');
    shown.hears('pageshow', { persisted: false });
    expect(shown.reload, 'the page has only just loaded').not.toHaveBeenCalled();
    shown.hears('pageshow', { persisted: true });
    expect(shown.reload).toHaveBeenCalledTimes(1);
  });
});
