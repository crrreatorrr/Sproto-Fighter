/**
 * Audio is presentation only: nothing it does may throw into gameplay. `guardApi` wraps every method of the
 * engine's public object so an unexpected error is caught, reported once per method, and answered with a
 * safe default (false, null, the last good value, or nothing).
 */

type AnyFunction = (...args: never[]) => unknown;
export type GuardFallbacks<T> = { [K in keyof T]?: T[K] extends AnyFunction ? () => ReturnType<T[K]> : never };

export function guardApi<T extends object>(api: T, fallbacks: GuardFallbacks<T>, report: (method: string, error: unknown) => void): T {
    const reported = new Set<string>();
    const guarded = {} as Record<string, unknown>;
    for (const [name, value] of Object.entries(api)) {
        if (typeof value !== 'function') { guarded[name] = value; continue; }
        const method = value as (...args: unknown[]) => unknown;
        const fallback = (fallbacks as Record<string, (() => unknown) | undefined>)[name];
        guarded[name] = (...args: unknown[]) => {
            try { return method(...args); }
            catch (error) {
                if (!reported.has(name)) {
                    reported.add(name);
                    try { report(name, error); } catch { /* the reporter must not throw either */ }
                }
                try { return fallback?.(); } catch { return undefined; }
            }
        };
    }
    return guarded as T;
}

/** Run `fn`, swallowing (and reporting once per label) anything it throws. For timers and promise callbacks. */
export function createSafely(report: (label: string, error: unknown) => void): <R>(label: string, fn: () => R) => R | undefined {
    const reported = new Set<string>();
    return <R>(label: string, fn: () => R): R | undefined => {
        try { return fn(); }
        catch (error) {
            if (!reported.has(label)) { reported.add(label); try { report(label, error); } catch { /* ignore */ } }
            return undefined;
        }
    };
}
