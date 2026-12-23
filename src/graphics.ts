import { deviceClass, lowMemory, readDeviceHints, type DeviceHints } from './deviceProfile';

/**
 * How sharp the fight picture is, and whether its costly extras are drawn the cheap way. Presentation only: the simulation
 * never reads any of this. High is the picture the game has always had and what every desktop gets by default;
 * a phone shows the same 1280 x 720 scene on a smaller canvas, because its screen cannot show the difference
 * and its graphics chip has to fill every pixel 60 times a second.
 */
export type GraphicsLevel = 'auto' | 'high' | 'balanced' | 'low';
/** A level that can be drawn: what Automatic turns into. */
export type GraphicsQuality = Exclude<GraphicsLevel, 'auto'>;
export const GRAPHICS_LEVELS: readonly GraphicsLevel[] = ['auto', 'high', 'balanced', 'low'];
export const GRAPHICS_KEY = 'sproto-arena-graphics';

/** The size every drawing call is written for, whatever the canvas behind it measures. */
export const VIEW_WIDTH = 1280, VIEW_HEIGHT = 720;
/** Canvas pixels per level. All three are 16:9, and low is exactly half of high. */
export const GRAPHICS_SIZES: Readonly<Record<GraphicsQuality, readonly [number, number]>> = { high: [1280, 720], balanced: [960, 540], low: [640, 360] };
const ORDER: readonly GraphicsQuality[] = ['high', 'balanced', 'low'];
/** At or under these a touch device starts on low. */
const WEAK_MEMORY_GB = 2, WEAK_CORES = 2;

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const isLevel = (value: unknown): value is GraphicsLevel => GRAPHICS_LEVELS.includes(value as GraphicsLevel);

/** The saved setting, or Automatic when there is none or it cannot be read. Never throws. */
export function loadGraphics(storage: Pick<Store, 'getItem'> | null): GraphicsLevel {
    try { const saved = storage?.getItem(GRAPHICS_KEY); return isLevel(saved) ? saved : 'auto'; }
    catch { return 'auto'; }
}
/** False when the browser will not store it; the choice still holds for this visit. */
export function saveGraphics(storage: Pick<Store, 'setItem'> | null, level: GraphicsLevel): boolean {
    try { storage?.setItem(GRAPHICS_KEY, level); return !!storage; }
    catch { return false; }
}

/** What a setting means on this device. Only Automatic looks at the device; every desktop gets high. */
export function resolveGraphics(setting: GraphicsLevel, hints: DeviceHints = readDeviceHints()): GraphicsQuality {
    if (setting !== 'auto') return setting;
    if (deviceClass(hints) === 'desktop') return 'high';
    const weak = (hints.memory !== null && hints.memory <= WEAK_MEMORY_GB) || (hints.cores !== null && hints.cores <= WEAK_CORES);
    return weak || (hints.saveData && lowMemory(hints)) ? 'low' : 'balanced';
}

let current: GraphicsQuality = 'high';
/** The level being drawn now. */
export const graphicsLevel = (): GraphicsQuality => current;
/** True on low: draw what costs a lot the cheap way (the hit flash). Never drop what the player reads: health, meter, projectiles, hits. */
export const effectsReduced = (): boolean => current === 'low';

/** Put the 1280 x 720 drawing coordinates back on the canvas. A browser that drops a background tab's canvas also drops its transform, so main sets it before each frame. */
export function applyViewTransform(canvas: { readonly width: number; readonly height: number }, ctx: Pick<CanvasRenderingContext2D, 'setTransform'>): void {
    ctx.setTransform(canvas.width / VIEW_WIDTH, 0, 0, canvas.height / VIEW_HEIGHT, 0, 0);
}
/** Size the canvas for a level. Setting a size clears the canvas and its state, so it is only set when it changes; call it just before a frame is drawn. */
export function applyGraphics(canvas: { width: number; height: number }, ctx: Pick<CanvasRenderingContext2D, 'setTransform'>, quality: GraphicsQuality): void {
    const [width, height] = GRAPHICS_SIZES[quality];
    current = quality;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    applyViewTransform(canvas, ctx);
}

const median = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
/** A fight is slow when its typical frame takes longer than this (ms); 60 a second is 16.7. */
export const SLOW_FRAME_MS = 24;
const FIGHT_FRAMES = 120, MENU_FRAMES = 60, SUSTAINED_MS = 3000, WARMUP_MS = 1000, GAP_MS = 250;

/**
 * Notices a fight that stays slow. It is fed one frame time per drawn frame, and forgives the first second (art is
 * still being decoded) and any gap (a hidden tab, a dialog). A phone saving battery draws every page at 30 frames
 * a second, where a smaller canvas would help nothing, so the menu's own rate is the yardstick when it is slower.
 */
export class SlowFightWatch {
    private times: number[] = [];
    private menu: number[] = [];
    private slowFor = 0;
    private warmup = WARMUP_MS;
    /** A frame of the fighter select, where next to nothing is drawn. Also ends the fight before it. */
    menuFrame(ms: number): void {
        this.restart();
        if (!(ms > 0 && ms <= GAP_MS)) return;
        this.menu.push(ms);
        if (this.menu.length > MENU_FRAMES) this.menu.shift();
    }
    /** A frame of a running fight. True once, when the fight has been slow long enough to step down. */
    fightFrame(ms: number): boolean {
        if (!(ms > 0 && ms <= GAP_MS)) return false;
        if (this.warmup > 0) { this.warmup -= ms; return false; }
        this.times.push(ms);
        if (this.times.length > FIGHT_FRAMES) this.times.shift();
        if (this.times.length < FIGHT_FRAMES) return false;
        this.slowFor = median(this.times) > this.limit ? this.slowFor + ms : 0;
        if (this.slowFor < SUSTAINED_MS) return false;
        this.restart();
        return true;
    }
    /** Start over: a new fight, or a canvas that has just changed size. */
    restart(): void { this.times = []; this.slowFor = 0; this.warmup = WARMUP_MS; }
    private get limit(): number {
        return Math.max(SLOW_FRAME_MS, this.menu.length === MENU_FRAMES ? median(this.menu) * 1.4 : 0);
    }
}

export const GRAPHICS_NAMES: Readonly<Record<GraphicsLevel, string>> = { auto: 'Automatic', high: 'High', balanced: 'Balanced', low: 'Low' };
/** The line under the setting: what is drawn, and why when Automatic chose it. */
export function graphicsNote(setting: GraphicsLevel, quality: GraphicsQuality, steppedDown = false): string {
    const [width, height] = GRAPHICS_SIZES[quality], size = `${width} × ${height}`;
    if (setting !== 'auto') return `Drawn at ${size}` + (quality === 'high' ? ', the full picture.' : quality === 'balanced' ? '. Easier on a phone.' : '. For the slowest devices.');
    return steppedDown ? `Automatic lowered this to ${GRAPHICS_NAMES[quality]} (${size}) because a fight ran slowly.` : `Automatic picked ${GRAPHICS_NAMES[quality]} (${size}) for this device.`;
}

export interface GraphicsControl {
    /** The saved choice, `auto` until the player makes one. */
    readonly setting: GraphicsLevel;
    readonly quality: GraphicsQuality;
    /** One plain sentence for Settings. */
    readonly note: string;
    /** The player's choice from Settings: applied at once and saved. */
    choose(level: string): void;
    /** Once per animation frame, before anything is drawn. `now` is the frame's timestamp. `where` is null while a fight is paused, loading or over. */
    frame(now: number, where: 'menu' | 'fight' | null): void;
}
/** The game canvas's graphics level: loads the setting, applies it and, in Automatic on a touch device, steps down when a fight stays slow. */
export function createGraphics(canvas: { width: number; height: number }, ctx: Pick<CanvasRenderingContext2D, 'setTransform'>, storage: Store | null, hints: DeviceHints = readDeviceHints(), onChange: () => void = () => undefined): GraphicsControl {
    const watch = new SlowFightWatch(), touch = deviceClass(hints) !== 'desktop';
    let setting = loadGraphics(storage), last: number | null = null;
    /** The lowest level a slow fight has asked for on this visit. It is never raised again, and never saved. */
    let floor: GraphicsQuality = 'high';
    const picked = (): GraphicsQuality => {
        const quality = resolveGraphics(setting, hints);
        return setting === 'auto' ? ORDER[Math.max(ORDER.indexOf(quality), ORDER.indexOf(floor))] : quality;
    };
    applyGraphics(canvas, ctx, picked());
    return {
        get setting() { return setting; },
        get quality() { return picked(); },
        get note() { return graphicsNote(setting, picked(), picked() !== resolveGraphics(setting, hints)); },
        choose(level) {
            if (!isLevel(level)) return;
            setting = level;
            saveGraphics(storage, level);
            watch.restart();
            applyGraphics(canvas, ctx, picked());
            onChange();
        },
        frame(now, where) {
            const ms = last === null || where === null ? 0 : now - last;
            last = where === null ? null : now;
            if (where === 'menu') watch.menuFrame(ms);
            else if (where === 'fight' && touch && setting === 'auto' && watch.fightFrame(ms)) {
                const next = ORDER[ORDER.indexOf(picked()) + 1];
                if (next) { floor = next; applyGraphics(canvas, ctx, next); onChange(); }
            }
            applyViewTransform(canvas, ctx);
        },
    };
}
