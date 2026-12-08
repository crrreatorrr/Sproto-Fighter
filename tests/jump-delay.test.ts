/**
 * FIGHT-010 (QA 2026-12-07): Up starts a two-frame delay before the jump, so Up + an attack pressed
 * together can still choose an up-aimed attack. A second press inside that delay used to start it
 * again, so Up pressed on every other frame (a turbo button, a bouncing switch, a chattering stick)
 * never left the ground.
 */
import { describe, expect, it } from 'vitest';
import { A, FLOOR, createState, step } from '../src/core';

/** The first frame the fighter is airborne under an input pattern, or -1 within the limit. */
function firstAirborne(pattern: (t: number) => number, frames = 120): number {
    const s = createState('rivet', 'versus', 'bront');
    for (let t = 0; t < frames; t++) {
        step(s, [pattern(t), 0]);
        if (s.fighters[0].y < FLOOR) return t;
    }
    return -1;
}

describe('jump delay (FIGHT-010)', () => {
    it('jumps on frame 2 when Up is held or tapped once', () => {
        expect(firstAirborne(() => A.up)).toBe(2);
        expect(firstAirborne(t => t === 0 ? A.up : 0)).toBe(2);
    });

    it('is not restarted by pressing Up again inside the delay', () => {
        // 30 presses a second: pressed on even frames.
        expect(firstAirborne(t => t % 2 === 0 ? A.up : 0)).toBe(2);
        // Kept up for two seconds it jumps again after each landing (a takeoff turns vy upward).
        const s = createState('rivet', 'versus', 'bront');
        let takeoffs = 0, vy = 0;
        for (let t = 0; t < 120; t++) {
            step(s, [t % 2 === 0 ? A.up : 0, 0]);
            if (s.fighters[0].vy < 0 && vy >= 0) takeoffs++;
            vy = s.fighters[0].vy;
        }
        expect(takeoffs).toBeGreaterThanOrEqual(3);
    });

    it('still jumps at slower tap rates', () => {
        for (const pattern of [(t: number) => t % 3 === 0 ? A.up : 0, (t: number) => t % 4 < 2 ? A.up : 0, (t: number) => t % 6 < 3 ? A.up : 0]) {
            expect(firstAirborne(pattern)).toBe(2);
        }
    });

    it('keeps the delay that lets Up + Light pressed a frame apart choose the up-aimed attack', () => {
        const s = createState('rivet', 'versus', 'bront');
        step(s, [A.up, 0]);
        step(s, [A.up | A.light, 0]);
        expect(s.fighters[0].y).toBe(FLOOR);
        expect(s.fighters[0].move?.id).toBe('launcher');
    });
});
