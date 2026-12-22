import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** An Image whose requests are answered by hand. */
class HandImage {
  static all: HandImage[] = [];
  onload: (() => void) | null = null; onerror: (() => void) | null = null;
  naturalWidth = 0; naturalHeight = 0; width = 0; height = 0;
  private url = '';
  constructor() { HandImage.all.push(this); }
  get src() { return this.url; }
  set src(url: string) { this.url = url; HandImage.asked?.(this); }
  static asked: ((image: HandImage) => void) | null = null;
}

beforeEach(() => { vi.resetModules(); HandImage.all = []; HandImage.asked = null; vi.stubGlobal('Image', HandImage); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('a stage image that never answers (E12)', () => {
  it('fails after the time-out like a broken image, and one that arrives late is ready for the retry', async () => {
    vi.useFakeTimers();
    const stage = await import('../src/stage');
    let done = false;
    const load = stage.loadStageArt(['castle']).then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(stage.STAGE_IMAGE_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await load;
    expect(stage.getStageArtStatus().errors.castle).toContain('timed out');
    HandImage.all[0].onload!();
    expect(stage.getStageArtStatus()).toEqual({ loaded: ['castle'], errors: {} });
    await stage.loadStageArt(['castle']);
    expect(HandImage.all).toHaveLength(1);
  });

  it('a slow image inside the limit loads normally and leaves no timer; a broken one still fails at once', async () => {
    vi.useFakeTimers();
    const stage = await import('../src/stage');
    const slow = stage.loadStageArt(['castle']);
    await vi.advanceTimersByTimeAsync(stage.STAGE_IMAGE_TIMEOUT_MS / 2);
    HandImage.all[0].onload!(); await slow;
    const broken = stage.loadStageArt(['verse']);
    HandImage.all[1].onerror!(); await broken;
    expect(stage.getStageArtStatus().loaded).toEqual(['castle']);
    expect(stage.getStageArtStatus().errors.verse).toContain('could not load');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the fighter cache in packed builds (E7)', () => {
  it('never puts back a body whose bitmap was released while its request waited for another body', async () => {
    const released = new Set<string>(), gates = new Map<string, Promise<void>>();
    HandImage.asked = image => {
      image.width = image.naturalWidth = image.height = image.naturalHeight = 2000;
      const id = /sheet-([\w-]+)\./.exec(image.src)?.[1] ?? '';
      void (gates.get(id) ?? Promise.resolve()).then(() => image.onload!());
    };
    vi.stubGlobal('createImageBitmap', async (image: HandImage) => {
      const id = /sheet-([\w-]+)\./.exec(image.src)![1];
      return { width: 2000, height: 2000, close() { released.add(id); } };
    });
    const { PLAYABLE_FIGHTERS, bodyAtlasIds, specialPartnerIds } = await import('../src/core');
    const frames = Array.from({ length: 32 }, (_, i) => ({ url: `${i}.png` }));
    const cells = Object.fromEntries(frames.map((frame, i) => [frame.url, [i % 10 * 100, Math.floor(i / 10) * 100]]));
    const bodies = new Set(PLAYABLE_FIGHTERS.flatMap(id => [...bodyAtlasIds(id), ...specialPartnerIds(id).flatMap(bodyAtlasIds)]));
    const fighters = Object.fromEntries([...bodies].map(id => [id, { frames, width: 100, height: 100, anchor: [50, 90], worldHeight: 160, sheet: { url: `/sheet-${id}.webp`, cells } }]));
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ version: 1, revision: 'r', fighters }) }));
    const { ensurePoseAtlases, getPoseAtlasLoadStatus } = await import('../src/poseAtlas');
    const held = PLAYABLE_FIGHTERS[20], slow = PLAYABLE_FIGHTERS[60], body = bodyAtlasIds(held)[0];
    let open!: () => void;
    await ensurePoseAtlases([held]);
    gates.set(bodyAtlasIds(slow)[0], new Promise(resolve => { open = resolve; }));
    const waiting = ensurePoseAtlases([held, slow]);
    for (const id of PLAYABLE_FIGHTERS.slice(0, 14)) await ensurePoseAtlases([id]);
    expect(released.size).toBeGreaterThan(0);
    expect(released.has(body)).toBe(false);
    open(); await waiting;
    expect(getPoseAtlasLoadStatus().ids).toContain(body);
    expect(released.has(body)).toBe(false);
    // Once nothing waits for it, it is released like any other old body.
    for (const id of PLAYABLE_FIGHTERS.slice(0, 14)) await ensurePoseAtlases([id]);
    expect(released.has(body)).toBe(true);
  });
});
