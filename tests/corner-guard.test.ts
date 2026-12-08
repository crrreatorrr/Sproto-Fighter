/**
 * Guarding in the corner, as a person holds it (the CPU does not guard this way, so the CPU
 * exploit tests could not see these). From the 2026-12-07 QA pass, qa-2026-12-07/sproto-fighter.
 */
import { describe, expect, it } from 'vitest';
import { A, FLOOR, PLAYABLE_FIGHTERS, WIDTH, createState, fighterWall, isPairedFighter, step, type PlayableFighterId } from '../src/core';

type Wall = 'left' | 'right';

/**
 * FIGHT-012. The attacker walks in, jumps every 40 frames and presses air Heavy late in the jump;
 * the defender stands in the corner holding Back (toward its own wall) the whole time.
 * Counts the hits that landed unguarded and the frames the defender spent facing its wall.
 */
function jumpIn(attacker: PlayableFighterId, defender: PlayableFighterId, wall: Wall, attackerSeat: 0 | 1) {
    const ai = attackerSeat, di = 1 - attackerSeat;
    const ids: [PlayableFighterId, PlayableFighterId] = attackerSeat === 0 ? [attacker, defender] : [defender, attacker];
    const s = createState(ids[0], 'versus', ids[1]);
    const d = s.fighters[di], a = s.fighters[ai];
    const out = wall === 'right' ? -1 : 1, back = wall === 'right' ? A.right : A.left;
    d.x = wall === 'right' ? WIDTH - fighterWall(d.id) : fighterWall(d.id);
    a.x = d.x + out * 120;
    d.facing = out; a.facing = -out;
    const attack = (t: number) => back | (t % 40 === 0 ? A.up : 0) | (t % 40 > 14 && t % 2 ? A.heavy : 0);
    let unguarded = 0, facedWall = 0, guarded = 0;
    for (let t = 0; t < 600 && s.winner === null; t++) {
        const hp = d.hp, inputs: [number, number] = [0, 0];
        inputs[ai] = attack(t); inputs[di] = back;
        step(s, inputs);
        if (d.hp < hp && d.stun > 0) unguarded++;
        if (d.hp < hp && d.blockstun > 0) guarded++;
        if (d.facing === -out) facedWall++;
    }
    return { unguarded, facedWall, guarded };
}

const PAIRED = PLAYABLE_FIGHTERS.filter(id => isPairedFighter(id));

describe('a held-Back guard against a corner jump-in (FIGHT-012)', () => {
    it('blocks every fighter\'s jump-in at either wall, from either seat', () => {
        const failures: string[] = [];
        for (const wall of ['left', 'right'] as const) for (const seat of [0, 1] as const) for (const id of PLAYABLE_FIGHTERS) {
            const r = jumpIn(id, 'bront', wall, seat);
            if (r.unguarded || r.facedWall) failures.push(`${id} -> bront, ${wall} wall, seat ${seat}: ${r.unguarded} unguarded, ${r.facedWall} frames facing the wall`);
        }
        expect(failures).toEqual([]);
    }, 60_000);

    it('guards for every defender, paired bodies included, at either wall, from either seat', () => {
        const failures: string[] = [];
        for (const wall of ['left', 'right'] as const) for (const seat of [0, 1] as const) for (const id of PLAYABLE_FIGHTERS) {
            const r = jumpIn('bront', id, wall, seat);
            if (r.unguarded || r.facedWall) failures.push(`bront -> ${id}, ${wall} wall, seat ${seat}: ${r.unguarded} unguarded, ${r.facedWall} frames facing the wall`);
        }
        expect(failures).toEqual([]);
    }, 60_000);

    it('gives the same result on both walls for paired and single attackers against paired and single defenders', () => {
        expect(PAIRED.length).toBeGreaterThan(5);
        const attackers: PlayableFighterId[] = ['highsproto', 'vela', 'rivet', PAIRED[0], PAIRED[PAIRED.length - 1]];
        const defenders: PlayableFighterId[] = ['rivet', 'vela', 'highsproto', 'zephyr', ...PAIRED.slice(0, 4)];
        for (const attacker of attackers) for (const defender of defenders) for (const seat of [0, 1] as const) {
            const left = jumpIn(attacker, defender, 'left', seat), right = jumpIn(attacker, defender, 'right', seat);
            const label = `${attacker} -> ${defender}, seat ${seat}`;
            expect(left.unguarded, label + ' left').toBe(0);
            expect(right.unguarded, label + ' right').toBe(0);
            expect(left.guarded, label + ' reached the guard').toBeGreaterThan(0);
            expect(right.guarded, label).toBe(left.guarded);
        }
    }, 60_000);

    it('turns a cornered fighter out of the corner when the rival lands level with it', () => {
        for (const wall of ['left', 'right'] as const) {
            const s = createState('rivet', 'versus', 'vela');
            const [p, q] = s.fighters, x = wall === 'right' ? WIDTH - fighterWall('rivet') : fighterWall('rivet');
            p.x = x; p.facing = wall === 'right' ? 1 : -1; // facing the wall, as the old tie rule left it on the right
            q.x = x; q.y = FLOOR - 40; q.vy = 0;
            step(s, [0, 0]);
            expect(s.fighters[0].facing, wall).toBe(wall === 'right' ? -1 : 1);
        }
    });

    it('keeps the facing it had on an exact tie in open space', () => {
        for (const facing of [1, -1]) {
            const s = createState('rivet', 'versus', 'vela');
            const [p, q] = s.fighters;
            p.x = 640; p.facing = facing; q.x = 640; q.y = FLOOR - 120; q.vy = -1;
            step(s, [0, 0]);
            expect(s.fighters[0].facing).toBe(facing);
        }
    });
});
