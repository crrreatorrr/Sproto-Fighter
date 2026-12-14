// The boundary between the game and its sound (docs/audio/SOUND_ARCHITECTURE.md): audio is never authoritative,
// so nothing it does may stop a frame, an input handler or a network callback. Every call main.ts makes into the
// engine, the music director and the event trackers goes through `guardAudio` or an object wrapped by `guardMethods`.
// A failure is logged once per distinct error (a broken clip would otherwise log 60 times a second) and the game
// carries on without that sound. Gameplay never awaits audio: every engine call is synchronous and fire-and-forget.

/** At most this many distinct errors are remembered (and logged); later new ones are counted but not logged. */
export const AUDIO_ERROR_LIMIT = 50;

const seen = new Set<string>();
let suppressed = 0;
let sink: (label: string, error: unknown) => void = (label, error) => console.error(`[audio] ${label} failed; the game continues without it.`, error);

function keyFor(label: string, error: unknown): string {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    return `${label}: ${message}`;
}

/** Note one audio failure: the first of each distinct label and message is logged, repeats are not. */
export function reportAudioError(label: string, error: unknown): void {
    const key = keyFor(label, error);
    if (seen.has(key)) return;
    if (seen.size >= AUDIO_ERROR_LIMIT) { suppressed++; return; }
    seen.add(key);
    try { sink(label, error); } catch { /* a broken console must not throw either */ }
}

/**
 * Run audio work so that it cannot throw into the caller. Returns the work's result, or `undefined` when it threw.
 * Use for per-frame audio (the director, the trackers) and for any audio call inside gameplay, input or network code.
 */
export function guardAudio<R>(work: () => R, label = 'audio'): R | undefined {
    try { return work(); }
    catch (error) { reportAudioError(label, error); return undefined; }
}

/**
 * A copy of `target` whose methods never throw: each is run through `guardAudio` under `label.method`, and a method
 * that throws returns `undefined`. Non-function members are copied as they are. Used for the engine object itself,
 * so every caller (main.ts, uiSounds, the retain callout) is guarded without wrapping each call site.
 */
export function guardMethods<T extends object>(target: T, label = 'audio'): T {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(target)) {
        const value = (target as Record<string, unknown>)[key];
        if (typeof value !== 'function') { out[key] = value; continue; }
        const name = `${label}.${key}`;
        out[key] = (...args: unknown[]) => {
            try { return (value as (...a: unknown[]) => unknown).apply(target, args); }
            catch (error) { reportAudioError(name, error); return undefined; }
        };
    }
    return out as T;
}

/** The distinct audio errors so far, for QA (`neonRelay.audioErrors()`) and the browser smoke check. */
export function audioErrors(): { errors: string[]; suppressed: number } {
    return { errors: [...seen], suppressed };
}

/** Tests only: forget earlier errors and, optionally, send reports somewhere other than the console. */
export function resetAudioGuard(nextSink?: (label: string, error: unknown) => void): void {
    seen.clear(); suppressed = 0;
    sink = nextSink ?? ((label, error) => console.error(`[audio] ${label} failed; the game continues without it.`, error));
}

/** Audio context states that mean "sound was on, and the browser has stopped it". iOS Safari reports `interrupted`. */
const STOPPED = new Set(['suspended', 'interrupted']);

export interface SoundOffNoticeOptions {
    /** The engine's context state (`audio.status().context`): 'none' before the first unlock. */
    context: () => string;
    /** Show the notice (main's toast). */
    show: () => void;
    /** Whether the page is hidden right now; nothing is shown into a hidden tab. */
    isHidden: () => boolean;
    /** How long after returning to wait for the engine's own resume before judging. */
    delayMs?: number;
    schedule?: (work: () => void, ms: number) => unknown;
    cancel?: (handle: unknown) => void;
}

/** Wait this long after the page is shown before deciding the browser kept sound off (the engine's resume is async). */
export const SOUND_OFF_DELAY_MS = 800;

/**
 * "Sound is off" after returning from the background. iOS (and some Android browsers) leave the audio context
 * suspended or interrupted when the page comes back and allow a resume only inside a tap or key press. The engine
 * already tries to resume on show (setHidden(false)); if sound was playing when the page was hidden and the context
 * is still stopped shortly after it returns, the player is told once for that return. The next tap or key unlocks it.
 */
export function createSoundOffNotice(options: SoundOffNoticeOptions) {
    const delay = options.delayMs ?? SOUND_OFF_DELAY_MS;
    const schedule = options.schedule ?? ((work: () => void, ms: number) => setTimeout(work, ms));
    const cancel = options.cancel ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
    let wasPlaying = false, pending: unknown = null, shown = false;
    const context = () => guardAudio(options.context, 'soundOffNotice') ?? 'none';
    return {
        /** The page went to the background. Call before the engine suspends its context. */
        hidden(): void {
            if (pending !== null) { cancel(pending); pending = null; }
            wasPlaying = context() === 'running';
            shown = false;
        },
        /** The page is visible again (visibilitychange, or a back/forward-cache restore). */
        returned(): void {
            if (!wasPlaying || shown || pending !== null) return;
            pending = schedule(() => {
                pending = null;
                if (shown || options.isHidden()) return;
                if (!STOPPED.has(context())) return;
                shown = true;
                guardAudio(options.show, 'soundOffNotice.show');
            }, delay);
        },
        /** For tests and QA. */
        get shown() { return shown; },
    };
}
