/**
 * Keyed ducks on one gain node (AUDIO_SPEC §9): the deepest active duck wins. Ducks never multiply and a new one
 * never overwrites a deeper one of another key. A KO near-silence at -30 dB with an announcer's -6 dB on top is
 * -30 dB, not -36.
 *
 * Each key holds one envelope in the gain domain: `from` until `start`, a linear ramp to `to` by `peak`, held to
 * `hold`, then a linear ramp back to unity by `end`. A sustained level (the director's scene duck, the pause duck
 * on ambience) is an envelope that never ends. Values above 1 are swells: they apply only while no key cuts.
 *
 * The combined curve is written to the AudioParam only when a duck changes, as linear ramps through every
 * envelope corner and the midpoints between them (the minimum of two ramps is not itself a ramp; the midpoints
 * keep the written curve within a fraction of a dB of it). Nothing runs per frame.
 */

export interface DuckEnvelope { from: number; to: number; start: number; peak: number; hold: number; end: number }

export function envelopeGain(e: DuckEnvelope, t: number): number {
    if (t <= e.start) return e.from;
    if (t < e.peak) return e.from + (e.to - e.from) * (t - e.start) / (e.peak - e.start);
    if (t <= e.hold) return e.to;
    if (t < e.end) return e.to + (1 - e.to) * (t - e.hold) / (e.end - e.hold);
    return 1;
}

export const gainToDuckDb = (gain: number) => gain > 1e-6 ? Math.round(20 * Math.log10(gain) * 100) / 100 : -120;

type Param = Pick<AudioParam, 'cancelScheduledValues' | 'setValueAtTime' | 'linearRampToValueAtTime'>;

export class DuckMixer {
    private readonly envs = new Map<string, DuckEnvelope>();
    private readonly times: number[] = [];
    constructor(private param: Param | null = null) {}

    attach(param: Param): void { this.param = param; }

    /** The combined gain at `t`: the deepest cut, else the largest swell, else 1. */
    gainAt(t: number): number {
        let lo = 1, hi = 1;
        for (const e of this.envs.values()) {
            const g = envelopeGain(e, t);
            if (g < lo) lo = g;
            if (g > hi) hi = g;
        }
        return lo < 1 ? lo : hi;
    }

    /** One key's own gain at `t` (1 when the key is idle). */
    keyGain(key: string, t: number): number {
        const e = this.envs.get(key);
        return e ? envelopeGain(e, t) : 1;
    }

    /**
     * A one-shot duck: ramp to `gain` over `attack` from `start`, hold until `holdUntil`, release over `release`.
     * A request for a key that is still active keeps the larger change for the longer time.
     */
    duck(key: string, gain: number, start: number, attack: number, holdUntil: number, release: number, now: number): void {
        const rise = Math.max(.001, attack), fall = Math.max(.005, release);
        let to = gain, hold = Math.max(start + rise, holdUntil), releaseFor = fall;
        const previous = this.envs.get(key);
        let from = 1;
        if (previous && previous.end > now) {
            from = envelopeGain(previous, start);
            if (Math.abs(Math.log(previous.to)) > Math.abs(Math.log(to))) to = previous.to;
            hold = Math.max(hold, previous.hold);
            releaseFor = Math.max(releaseFor, previous.end - previous.hold);
        }
        this.envs.set(key, { from, to, start, peak: start + rise, hold, end: hold + releaseFor });
        this.write(now);
    }

    /** A sustained level for `key`, reached by a linear ramp of `ramp` seconds from where that key is now. */
    level(key: string, gain: number, ramp: number, now: number): void {
        const from = this.keyGain(key, now);
        this.envs.set(key, { from, to: gain, start: now, peak: now + Math.max(.001, ramp), hold: Infinity, end: Infinity });
        this.write(now);
    }

    /** Write the combined curve from `now` on. */
    private write(now: number): void {
        for (const [key, e] of this.envs) if (e.end <= now) this.envs.delete(key);
        if (!this.param) return;
        const times = this.times;
        times.length = 0;
        for (const e of this.envs.values()) for (const t of [e.start, e.peak, e.hold, e.end]) if (t > now && Number.isFinite(t)) times.push(t);
        times.sort((a, b) => a - b);
        const param = this.param;
        param.cancelScheduledValues(now);
        param.setValueAtTime(this.gainAt(now), now);
        let previous = now;
        for (const t of times) {
            if (t - previous < 1e-6) continue;
            const mid = (previous + t) / 2;
            param.linearRampToValueAtTime(this.gainAt(mid), mid);
            param.linearRampToValueAtTime(this.gainAt(t), t);
            previous = t;
        }
    }
}
