/**
 * What kind of device the game runs on, for defaults only: which graphics level "Auto" means, how much
 * art and sound stays decoded, and whether the touch controls start visible. Nothing here reaches the
 * combat simulation, and every answer is a guess the player can override in Settings.
 *
 * Browsers say little on purpose. Safari never reports memory, so an iPhone is treated as short of it:
 * Safari reloads a page that decodes too much, and the player would lose the fight.
 */
export type DeviceClass = 'phone' | 'tablet' | 'desktop';

export interface DeviceHints {
    /** The main pointer is a finger. A laptop with a touch screen reports its trackpad, so this is false there. */
    readonly touchFirst: boolean;
    /** Shorter side of the screen in CSS pixels; it does not change with rotation. */
    readonly shortSide: number;
    /** navigator.deviceMemory in GB, or null where the browser hides it (Safari, Firefox). */
    readonly memory: number | null;
    readonly cores: number | null;
    /** The player asked the browser to use less data; on a touch device a 2G / 3G connection counts too. */
    readonly saveData: boolean;
}

interface HintSource {
    matchMedia?: (query: string) => { readonly matches: boolean };
    screen?: { readonly width?: number; readonly height?: number };
    navigator?: unknown;
}

/** Largest short side of a phone. The smallest tablets start at 600. */
export const PHONE_SHORT_SIDE = 600;
/** At or under this much memory (GB) a device keeps less decoded. */
export const LOW_MEMORY_GB = 4;

const positive = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

/** Never throws; outside a browser (tests, checks) it describes a desktop. */
export function readDeviceHints(source: HintSource = globalThis as HintSource): DeviceHints {
    try {
        const nav = (source.navigator ?? {}) as { deviceMemory?: unknown; hardwareConcurrency?: unknown; connection?: { saveData?: unknown; effectiveType?: unknown } };
        const width = positive(source.screen?.width), height = positive(source.screen?.height);
        const touchFirst = !!source.matchMedia?.('(pointer: coarse)').matches;
        return {
            touchFirst,
            shortSide: width !== null && height !== null ? Math.min(width, height) : Infinity,
            memory: positive(nav.deviceMemory),
            cores: positive(nav.hardwareConcurrency),
            // A computer on a distant connection may be reported as 3G as well, and there it says little.
            saveData: nav.connection?.saveData === true || (touchFirst && /^(slow-2g|2g|3g)$/.test(String(nav.connection?.effectiveType ?? ''))),
        };
    } catch {
        return { touchFirst: false, shortSide: Infinity, memory: null, cores: null, saveData: false };
    }
}

export function deviceClass(hints: DeviceHints = readDeviceHints()): DeviceClass {
    if (!hints.touchFirst) return 'desktop';
    return hints.shortSide < PHONE_SHORT_SIDE ? 'phone' : 'tablet';
}

/** Whether to keep less decoded: a device that says it has little memory, or a touch device that will not say. */
export function lowMemory(hints: DeviceHints = readDeviceHints()): boolean {
    return hints.memory !== null ? hints.memory <= LOW_MEMORY_GB : hints.touchFirst;
}
