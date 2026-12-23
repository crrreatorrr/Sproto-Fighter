import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** An Image whose requests are answered by hand. */
class HandImage {
  static all: HandImage[] = [];
  onload: (() => void) | null = null; onerror: (() => void) | null = null;
  naturalWidth = 0; naturalHeight = 0; width = 0; height = 0; complete = true;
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

/** Every body packed: one 100x100 cell per frame on a sheet the test's createImageBitmap makes 2000x2000 (16 MB). `gates` holds a body's sheet back. */
async function packedBodies(gates = new Map<string, Promise<void>>()) {
  const released = new Set<string>();
  HandImage.asked = image => {
    const id = /sheet-([\w-]+)\./.exec(image.src)?.[1] ?? '';
    image.width = image.naturalWidth = image.height = image.naturalHeight = id ? 2000 : 100;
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
  const fighters = Object.fromEntries([...bodies].map(id => [id, { frames: frames.map((frame, i) => i ? frame : { url: frame.url }), width: 100, height: 100, anchor: [50, 90], worldHeight: 160, sheet: { url: `/sheet-${id}.webp`, cells } }]));
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ version: 1, revision: 'r', fighters }) }));
  const atlas = await import('../src/poseAtlas');
  const expand = (ids: readonly (typeof PLAYABLE_FIGHTERS)[number][]) => new Set(ids.flatMap(id => [...bodyAtlasIds(id), ...specialPartnerIds(id).flatMap(bodyAtlasIds)]));
  return { released, PLAYABLE_FIGHTERS, bodyAtlasIds, specialPartnerIds, expand, ...atlas };
}

describe('the fighter cache in packed builds (E7)', () => {
  it('never puts back a body whose bitmap was released while its request waited for another body', async () => {
    const gates = new Map<string, Promise<void>>();
    const { released, PLAYABLE_FIGHTERS, bodyAtlasIds, ensurePoseAtlases, getPoseAtlasLoadStatus } = await packedBodies(gates);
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

  it('keeps fewer bodies on a device short of memory, and never releases the match being played', async () => {
    const { released, PLAYABLE_FIGHTERS, expand, ensurePoseAtlases, getPoseAtlasLoadStatus, setPoseAtlasCache, POSE_ATLAS_CACHE, POSE_ATLAS_CACHE_SMALL } = await packedBodies();
    expect(POSE_ATLAS_CACHE).toEqual({ bodies: 16, bytes: 160 * 2 ** 20 });
    const match = PLAYABLE_FIGHTERS.slice(30, 34), pinned = expand(match);
    await ensurePoseAtlases(match, { pin: true });
    for (const id of PLAYABLE_FIGHTERS.slice(0, 5)) await ensurePoseAtlases([id]);
    const before = getPoseAtlasLoadStatus().ids.length, last = expand([PLAYABLE_FIGHTERS[4]]);
    // Only what the match and the latest pick need is left, though that alone is past the limit.
    setPoseAtlasCache(POSE_ATLAS_CACHE_SMALL);
    const kept = new Set(getPoseAtlasLoadStatus().ids);
    expect(kept.size).toBeLessThan(before);
    expect(getPoseAtlasLoadStatus().decodedBytes).toBeGreaterThan(POSE_ATLAS_CACHE_SMALL.bytes);
    expect(kept).toEqual(new Set([...pinned, ...last]));
    for (const id of pinned) expect(released.has(id)).toBe(false);
  });

  it('keeps the finished match in the picture until the next one is drawn, then releases it', async () => {
    const { released, PLAYABLE_FIGHTERS, bodyAtlasIds, expand, ensurePoseAtlases, getPoseAtlasLoadStatus, setPoseAtlasCache, setPoseAtlasPresentation, drawPoseAtlas, POSE_ATLAS_CACHE_SMALL } = await packedBodies();
    const { createState } = await import('../src/core');
    const ctx = new Proxy({}, { get: () => () => undefined, set: () => true }) as unknown as CanvasRenderingContext2D;
    // As render.ts draws a frame. True when both fighters could be drawn.
    const draw = (state: ReturnType<typeof createState>) => { setPoseAtlasPresentation(null, state.fighters); return state.fighters.every(f => drawPoseAtlas(ctx, f, state.frame)); };
    setPoseAtlasCache(POSE_ATLAS_CACHE_SMALL);
    const [me, beaten, ...next] = PLAYABLE_FIGHTERS.slice(40, 45), finished = createState(me, 'cpu', beaten);
    await ensurePoseAtlases([me, beaten], { pin: true });
    expect(draw(finished)).toBe(true);
    // The next bouts' bodies are in and pinned, but their scenery is not: the finished fight is still what the player sees.
    await ensurePoseAtlases([me, ...next], { pin: true });
    expect(getPoseAtlasLoadStatus().ids.length).toBeGreaterThan(expand([me, ...next]).size);
    expect(draw(finished)).toBe(true);
    // Its partners are not in the picture, so only the fighters are held on to.
    expect(new Set(getPoseAtlasLoadStatus().ids)).toEqual(new Set([...expand([me, ...next]), ...bodyAtlasIds(beaten)]));
    expect(draw(createState(me, 'cpu', next[0]))).toBe(true);
    expect(new Set(getPoseAtlasLoadStatus().ids)).toEqual(expand([me, ...next]));
    for (const id of bodyAtlasIds(beaten)) expect(released.has(id)).toBe(true);
  });

  it('loads a standing pose for the picks only, and the Team Special partner with the full bodies', async () => {
    const { PLAYABLE_FIGHTERS, bodyAtlasIds, expand, ensurePoseAtlases, ensurePosePreviews, getPoseAtlasLoadStatus } = await packedBodies();
    const pick = PLAYABLE_FIGHTERS.find(id => expand([id]).size > bodyAtlasIds(id).length)!;
    await ensurePosePreviews([pick]);
    expect(HandImage.all).toHaveLength(bodyAtlasIds(pick).length);
    await ensurePoseAtlases([pick]);
    expect(new Set(getPoseAtlasLoadStatus().ids)).toEqual(expand([pick]));
  });
});

describe('backgrounds on a device short of memory', () => {
  const answer = (width: number, height: number) => { HandImage.asked = image => { image.width = image.naturalWidth = width; image.height = image.naturalHeight = height; queueMicrotask(() => image.onload!()); }; };

  it('keeps fewer arenas, and always the one being fought in', async () => {
    answer(1280, 720);
    const stage = await import('../src/stage'), order = ['castle', 'verse', 'bar', 'yacht', 'throne', 'retro', 'trenches'] as const;
    stage.setStage('castle');
    await stage.loadStageArt(['castle']);
    for (const id of order.slice(1)) await stage.loadStageArt([id]);
    expect(stage.getStageArtStatus().loaded).toEqual(['castle', ...order.slice(2)]);
    stage.setStageImageCache(stage.STAGE_IMAGE_CACHE_SMALL);
    expect(stage.getStageArtStatus().loaded).toEqual(['castle', 'trenches']);
    await stage.loadStageArt(['verse']);
    expect(stage.getStageArtStatus().loaded).toEqual(['castle', 'verse']);
  });

  it('keeps a large story scenery at the size the arena draws it, with the same draw', async () => {
    answer(2688, 1520);
    const canvases: { width: number; height: number; draws: unknown[][] }[] = [];
    vi.stubGlobal('document', { createElement: () => {
      const canvas = { width: 0, height: 0, draws: [] as unknown[][], getContext: () => ({ set imageSmoothingEnabled(on: boolean) { canvas.draws.push(['smooth', on]); }, drawImage: (...args: unknown[]) => canvas.draws.push(args) }) };
      canvases.push(canvas); return canvas;
    } });
    const variants = await import('../src/stageVariants'), [first, second, third] = variants.STORY_LOCATIONS;
    const drawn = (location: typeof first) => { let source: unknown = null; variants.drawStoryLocation({ save() {}, restore() {}, drawImage: (image: unknown) => { source = image; } } as unknown as CanvasRenderingContext2D, location); return source; };
    await variants.loadStoryLocation(first);
    expect(drawn(first)).toBe(HandImage.all[0]);
    variants.setStoryImageCache(variants.STORY_IMAGE_CACHE_SMALL, true);
    await variants.loadStoryLocation(second);
    expect(canvases).toHaveLength(1);
    expect(canvases[0]).toMatchObject({ width: 1280, height: 720, draws: [['smooth', false], [HandImage.all[1], 0, 0, 1280, 720]] });
    expect(drawn(second)).toBe(canvases[0]);
    await variants.loadStoryLocation(third);
    expect([first, second, third].map(location => !!drawn(location))).toEqual([false, true, true]);
    // The scenery being fought in stays, however many are loaded for the fights after it.
    variants.setActiveStoryLocation(second);
    for (const next of variants.STORY_LOCATIONS.slice(3, 6)) await variants.loadStoryLocation(next);
    expect([second, third].map(location => !!drawn(location))).toEqual([true, false]);
  });
});

describe('projectile sprites', () => {
  const files = () => HandImage.all.map(image => image.src.split('/').at(-1));
  beforeEach(() => { HandImage.asked = image => { image.naturalWidth = image.naturalHeight = 1024; queueMicrotask(() => image.onload!()); }; });

  it('loads what the match can draw: the Team Special effects and the sprites of its fighters\' shots', async () => {
    const { ensurePowerArt } = await import('../src/powerArt'), { COMBAT_STYLES } = await import('../src/core');
    const match = (...ids: (keyof typeof COMBAT_STYLES)[]) => ensurePowerArt(ids.map(id => COMBAT_STYLES[id].projectile.shape));
    await match('highsproto', 'vela');
    expect(files()).toEqual(['team-special-effects.webp', 'highsproto-weed-leaf.webp']);
    await match('sproto3106', 'highsproto', 'guest12');
    expect(files().slice(2)).toEqual(['sproto3106-reference-b.webp', 'shared-ranged-atlas.webp']);
    await ensurePowerArt();
    expect(new Set(files()).size).toBe(8);
    expect(files()).toHaveLength(8);
  });

  it('covers whatever any fighter draws in a fight: shots, Team Specials with a chosen partner, and the KO', async () => {
    const { PLAYABLE_FIGHTERS, COMBAT_STYLES, A, createState, step } = await import('../src/core');
    // What a launch loads for each shape, from a fresh module every time.
    const loadedFor = new Map<string, string[]>();
    for (const shape of new Set(PLAYABLE_FIGHTERS.map(id => COMBAT_STYLES[id].projectile.shape))) {
      vi.resetModules(); HandImage.all = [];
      await (await import('../src/powerArt')).ensurePowerArt([shape]);
      loadedFor.set(shape, files() as string[]);
    }
    // The fights themselves run with every sprite in, noting which ones are drawn.
    const { ensurePoseAtlases } = await packedBodies();
    await (await import('../src/powerArt')).ensurePowerArt();
    const { render } = await import('../src/render');
    const drawn = new Set<string>(), nothing = () => undefined;
    const context: CanvasRenderingContext2D = new Proxy({} as Record<string | symbol, unknown>, {
      get: (kept, key) => key === 'drawImage' ? (image: HandImage) => { if (image.src?.includes('/fighters/powers/')) drawn.add(image.src.split('/').at(-1)!); }
        : key === 'measureText' ? () => ({ width: 10 }) : /^create/.test(String(key)) ? () => ({ addColorStop: nothing }) : kept[key] ?? nothing,
      set: (kept, key, value) => { kept[key] = value; return true; },
    }) as unknown as CanvasRenderingContext2D;
    // The arena behind them is painted on a canvas of its own.
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    const everything = new Set<string>();
    for (const [i, id] of PLAYABLE_FIGHTERS.entries()) {
      const at = (n: number) => PLAYABLE_FIGHTERS[(i + n) % PLAYABLE_FIGHTERS.length], rival = at(1);
      await ensurePoseAtlases([id, rival, at(7)]);
      drawn.clear();
      const play = (setUp: (state: ReturnType<typeof createState>) => void, inputs: [number, number], frames: number) => {
        const state = createState(id, 'versus', rival), [p1, p2] = state.fighters;
        p1.x = 460; p2.x = 760; setUp(state);
        for (let frame = 0; frame < frames; frame++) { step(state, frame ? [0, 0] : inputs); render(context, state); }
      };
      play(() => undefined, [A.bolt, 0], 60);
      play(() => undefined, [0, A.bolt], 60);
      play(state => { state.fighters[0].pips = 3; state.fighters[0].partner = at(7); state.fighters[1].hp = 1; }, [A.special, 0], 150);
      play(state => { state.fighters[1].pips = 3; state.fighters[0].hp = 1; }, [0, A.special], 150);
      const loaded = new Set([id, rival].flatMap(fighter => loadedFor.get(COMBAT_STYLES[fighter].projectile.shape)!));
      expect([...drawn].filter(file => !loaded.has(file)), `${id} against ${rival}`).toEqual([]);
      for (const file of drawn) everything.add(file);
    }
    // Every sprite was really drawn by some fight, so the check above saw them all.
    expect(everything.size).toBe(8);
  }, 120000);

  it('gives every shape that render.ts draws from the shared atlas that atlas', async () => {
    const generic = [.../genericRanged=new Set\(\[([^\]]+)\]/.exec(readFileSync('src/render.ts', 'utf8'))![1].matchAll(/'(\w+)'/g)].map(match => match[1]);
    expect(generic.length).toBeGreaterThan(3);
    for (const shape of generic) {
      vi.resetModules(); HandImage.all = [];
      await (await import('../src/powerArt')).ensurePowerArt([shape]);
      expect(files()).toEqual(['team-special-effects.webp', 'shared-ranged-atlas.webp']);
    }
  });

  it('asks once for a sprite that is drawn before it was loaded, also when it fails, and a match can retry it', async () => {
    let fail = true;
    HandImage.asked = image => { image.naturalWidth = image.naturalHeight = 1024; queueMicrotask(() => fail ? image.onerror!() : image.onload!()); };
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { drawSharedRanged, ensurePowerArt } = await import('../src/powerArt');
    const ctx = { save() {}, restore() {}, drawImage() {} } as unknown as CanvasRenderingContext2D;
    for (let frame = 0; frame < 5; frame++) { expect(drawSharedRanged(ctx, 0)).toBe(false); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }
    expect(files()).toEqual(['shared-ranged-atlas.webp']);
    expect(errors).toHaveBeenCalledTimes(1);
    fail = false;
    await ensurePowerArt(['orb']);
    expect(drawSharedRanged(ctx, 0)).toBe(true);
  });
});

describe('the additive hit flash', () => {
  it('is off unless a page asks for it, and then draws the body a second time instead of filtering it', async () => {
    const { PLAYABLE_FIGHTERS, ensurePoseAtlases, drawPoseAtlas, setAdditiveHitFlash } = await packedBodies();
    const { createState, isPairedFighter } = await import('../src/core');
    const id = PLAYABLE_FIGHTERS.find(fighter => !isPairedFighter(fighter))!, fighter = createState(id, 'dummy').fighters[0];
    await ensurePoseAtlases([id]);
    const paint = (flash: number) => {
      const calls: string[] = [];
      const ctx = { globalAlpha: 1, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() { calls.push(`draw ${this.globalAlpha}`); }, set filter(value: string) { calls.push(value); }, set globalCompositeOperation(value: string) { calls.push(value); } };
      drawPoseAtlas(ctx as unknown as CanvasRenderingContext2D, { ...fighter, flash }, 0);
      return calls;
    };
    expect(paint(0)).toEqual(['draw 1']);
    expect(paint(5)).toEqual(['brightness(1.8)', 'draw 1']);
    setAdditiveHitFlash(true);
    expect(paint(5)).toEqual(['draw 1', 'lighter', 'draw 0.8']);
    expect(paint(6)).toEqual(['draw 1']);
  });
});
