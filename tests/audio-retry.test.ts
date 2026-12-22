import { afterEach, describe, expect, it, vi } from 'vitest';
import { MENU_MUSIC_PATH, RETRY_FIRST_MS, RETRY_LIMIT_MS, createAudio } from '../src/audio';
import { FakeContext, fetched, installFakes, removeFakes, serve } from './audio-engine-fake';

afterEach(() => { vi.useRealTimers(); removeFakes(); });

/** An engine whose every request fails on the network until `net.up`. */
async function offline() {
  vi.useFakeTimers();
  installFakes(); serve(() => true);
  const net = { up: false }, answer = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string) => net.up ? answer(url) : (fetched.push(url.replace(/^\/+/, '')), Promise.reject(new Error('offline'))));
  const audio = createAudio(null, { streamBeds: false });
  audio.unlock();
  await vi.advanceTimersByTimeAsync(0);
  return { audio, net, asked: () => fetched.filter(path => path === MENU_MUSIC_PATH).length };
}

describe('sounds lost to a dropped connection (E9)', () => {
  it('come back without a reload: the menu theme replaces the synthesised song, and the shared combat clips decode', async () => {
    const { audio, net } = await offline();
    audio.music('menu');
    await vi.advanceTimersByTimeAsync(200);
    expect(audio.status()).toMatchObject({ menuStarts: 0, combatShared: 0 });
    expect(FakeContext.last!.oscillators).toBeGreaterThan(0);
    net.up = true;
    await vi.advanceTimersByTimeAsync(RETRY_FIRST_MS);
    audio.music('menu');
    const status = audio.status();
    expect(status.menuStarts).toBe(1);
    expect(status.combatShared).toBe(status.combatSharedClips);
    expect(status.clipsFailed).toBe(0);
    const notes = FakeContext.last!.oscillators;
    await vi.advanceTimersByTimeAsync(RETRY_LIMIT_MS);
    expect(FakeContext.last!.oscillators).toBe(notes);
  });

  it('waits longer after every failure, and asks for a file the server does not have only once', async () => {
    const { net, asked } = await offline();
    expect(asked()).toBe(1);
    await vi.advanceTimersByTimeAsync(RETRY_FIRST_MS - 1); expect(asked()).toBe(1);
    await vi.advanceTimersByTimeAsync(1); expect(asked()).toBe(2);
    await vi.advanceTimersByTimeAsync(RETRY_FIRST_MS * 2); expect(asked()).toBe(3);
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(asked()).toBeLessThanOrEqual(3 + 3_600_000 / RETRY_LIMIT_MS + 4);
    net.up = true; serve(() => false);
    const before = asked();
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(asked()).toBe(before + 1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
