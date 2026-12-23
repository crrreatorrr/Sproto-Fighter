import { describe, expect, it, vi } from 'vitest';
import type { DeviceHints } from '../src/deviceProfile';
import {
  GRAPHICS_KEY, GRAPHICS_LEVELS, GRAPHICS_SIZES, SLOW_FRAME_MS, SlowFightWatch, VIEW_HEIGHT, VIEW_WIDTH,
  createGraphics, effectsReduced, graphicsLevel, graphicsNote, loadGraphics, resolveGraphics, saveGraphics, type GraphicsLevel,
} from '../src/graphics';

const desktop: DeviceHints = { touchFirst: false, shortSide: 900, memory: 8, cores: 8, saveData: false };
const phone: DeviceHints = { touchFirst: true, shortSide: 390, memory: null, cores: 6, saveData: false };
const store = (saved?: string) => {
  const data = new Map(saved === undefined ? [] : [[GRAPHICS_KEY, saved]]);
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
};
/** Like a real canvas: setting either side, even to the same value, throws the transform away. */
function fakeCanvas() {
  let width = 1280, height = 720, sized = 0;
  const ctx = { transform: [1, 0, 0, 1, 0, 0], setTransform(...m: number[]) { ctx.transform = m; } };
  const canvas = {
    get width() { return width; }, set width(v) { width = v; sized++; ctx.transform = [1, 0, 0, 1, 0, 0]; },
    get height() { return height; }, set height(v) { height = v; sized++; ctx.transform = [1, 0, 0, 1, 0, 0]; },
    get sized() { return sized; },
  };
  return { canvas, ctx: ctx as unknown as CanvasRenderingContext2D & { transform: number[] } };
}

describe('graphics setting', () => {
  it('loads only a level it knows and never throws', () => {
    for (const level of GRAPHICS_LEVELS) expect(loadGraphics(store(level))).toBe(level);
    for (const odd of [undefined, '', 'ultra', '{"level":"low"}', 'High']) expect(loadGraphics(store(odd))).toBe('auto');
    const denied = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(loadGraphics(denied)).toBe('auto');
    expect(loadGraphics(null)).toBe('auto');
    expect(saveGraphics(denied, 'low')).toBe(false);
    expect(saveGraphics(null, 'low')).toBe(false);
    const good = store();
    expect(saveGraphics(good, 'balanced')).toBe(true);
    expect(loadGraphics(good)).toBe('balanced');
  });

  it('gives every desktop the full picture and a phone or tablet the balanced one', () => {
    expect(resolveGraphics('auto', desktop)).toBe('high');
    expect(resolveGraphics('auto', { ...desktop, memory: 1, cores: 1, saveData: true })).toBe('high');
    expect(resolveGraphics('auto', phone)).toBe('balanced');
    expect(resolveGraphics('auto', { ...phone, shortSide: 768 })).toBe('balanced');
  });

  it('starts a weak touch device on low, and obeys a chosen level everywhere', () => {
    expect(resolveGraphics('auto', { ...phone, memory: 2 })).toBe('low');
    expect(resolveGraphics('auto', { ...phone, memory: 4 })).toBe('balanced');
    expect(resolveGraphics('auto', { ...phone, cores: 2 })).toBe('low');
    expect(resolveGraphics('auto', { ...phone, memory: 4, saveData: true })).toBe('low');
    expect(resolveGraphics('auto', { ...phone, memory: 8, saveData: true })).toBe('balanced');
    for (const level of ['high', 'balanced', 'low'] as const) for (const hints of [desktop, phone]) expect(resolveGraphics(level, hints)).toBe(level);
  });

  it('keeps every level in the 1280 x 720 drawing coordinates', () => {
    for (const [width, height] of Object.values(GRAPHICS_SIZES)) expect(width / height).toBeCloseTo(VIEW_WIDTH / VIEW_HEIGHT, 6);
    expect(GRAPHICS_SIZES.high).toEqual([VIEW_WIDTH, VIEW_HEIGHT]);
  });

  it('never touches a desktop canvas: no resize, no clear, identity transform', () => {
    const { canvas, ctx } = fakeCanvas();
    const graphics = createGraphics(canvas, ctx, store(), desktop);
    for (let now = 0; now < 60000; now += 50) graphics.frame(now, 'fight');
    expect(canvas.sized).toBe(0);
    expect(ctx.transform).toEqual([1, 0, 0, 1, 0, 0]);
    expect(graphicsLevel()).toBe('high');
    expect(effectsReduced()).toBe(false);
  });

  it('scales the context to the smaller canvas and puts the scale back after the browser dropped it', () => {
    const { canvas, ctx } = fakeCanvas();
    const graphics = createGraphics(canvas, ctx, store(), phone);
    expect([canvas.width, canvas.height]).toEqual([960, 540]);
    expect(ctx.transform).toEqual([.75, 0, 0, .75, 0, 0]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    graphics.frame(16, null);
    expect(ctx.transform).toEqual([.75, 0, 0, .75, 0, 0]);
  });

  it('applies and saves a choice at once, and ignores one it does not know', () => {
    const { canvas, ctx } = fakeCanvas(), storage = store(), changed = vi.fn();
    const graphics = createGraphics(canvas, ctx, storage, phone, changed);
    graphics.choose('low');
    expect([canvas.width, canvas.height, graphics.setting, effectsReduced()]).toEqual([640, 360, 'low', true]);
    expect(storage.data.get(GRAPHICS_KEY)).toBe('low');
    graphics.choose('silly');
    expect(graphics.setting).toBe('low');
    graphics.choose('high');
    expect([canvas.width, ctx.transform[0], effectsReduced()]).toEqual([1280, 1, false]);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('explains the choice in one plain line', () => {
    expect(graphicsNote('auto', 'balanced')).toBe('Automatic picked Balanced (960 × 540) for this device.');
    expect(graphicsNote('auto', 'low', true)).toContain('because a fight ran slowly');
    for (const level of GRAPHICS_LEVELS) for (const quality of ['high', 'balanced', 'low'] as const) expect(graphicsNote(level as GraphicsLevel, quality)).toMatch(/^[A-Z].*\.$/);
  });
});

/** Feed `seconds` of frames of `ms` each; how many times the watch asked to step down. */
const run = (watch: SlowFightWatch, ms: number, seconds: number) => { let asked = 0; for (let t = 0; t < seconds * 1000; t += ms) if (watch.fightFrame(ms)) asked++; return asked; };

describe('stepping down when a fight stays slow', () => {
  it('asks once a fight has been slow for a while, and not before', () => {
    const watch = new SlowFightWatch();
    expect(run(watch, 40, 4)).toBe(0);
    expect(run(watch, 40, 6)).toBe(1);
  });

  it('leaves a smooth fight alone, with stutters, long gaps and a slow first second', () => {
    const watch = new SlowFightWatch();
    expect(run(watch, 100, .9)).toBe(0);
    for (let i = 0; i < 4000; i++) expect(watch.fightFrame(i % 7 === 0 ? 60 : i % 301 === 0 ? 5000 : 16.7)).toBe(false);
    expect(run(new SlowFightWatch(), SLOW_FRAME_MS, 30)).toBe(0);
    for (const odd of [0, -5, NaN, Infinity]) expect(watch.fightFrame(odd)).toBe(false);
  });

  it('does not blame the picture when the whole page runs at 30 frames a second to save battery', () => {
    const watch = new SlowFightWatch();
    for (let i = 0; i < 90; i++) watch.menuFrame(33.3);
    expect(run(watch, 33.3, 30)).toBe(0);
    expect(run(watch, 60, 12)).toBeGreaterThan(0);
  });

  it('steps down one level at a time to low, never back up, and only in Automatic on a touch device', () => {
    const slow = (hints: DeviceHints, saved: string | undefined, seconds: number) => {
      const { canvas, ctx } = fakeCanvas(), storage = store(saved), graphics = createGraphics(canvas, ctx, storage, hints);
      const seen = [graphics.quality];
      let now = 0;
      for (; now < seconds * 1000; now += 40) { graphics.frame(now, 'fight'); if (graphics.quality !== seen.at(-1)) seen.push(graphics.quality); }
      for (const end = now + 30000; now < end; now += 16) graphics.frame(now, 'fight');
      return { seen, last: graphics.quality, width: canvas.width, saved: storage.data.get(GRAPHICS_KEY), note: graphics.note };
    };
    expect(slow(phone, undefined, 60)).toMatchObject({ seen: ['balanced', 'low'], last: 'low', width: 640, saved: undefined, note: expect.stringContaining('ran slowly') });
    expect(slow(phone, 'high', 60).seen).toEqual(['high']);
    expect(slow(desktop, undefined, 60).seen).toEqual(['high']);
  });

  it('does not count a pause as slow frames', () => {
    const { canvas, ctx } = fakeCanvas(), graphics = createGraphics(canvas, ctx, store(), phone);
    let now = 0;
    for (let round = 0; round < 40; round++) {
      for (let i = 0; i < 100; i++) graphics.frame(now += 16.7, 'fight');
      for (let i = 0; i < 100; i++) graphics.frame(now += 90, null);
    }
    expect(graphics.quality).toBe('balanced');
  });
});
