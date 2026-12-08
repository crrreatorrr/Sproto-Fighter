/**
 * Guarding in the corner, as a person holds it (the CPU does not guard this way, so the CPU
 * exploit tests could not see these). From the 2026-12-07 QA pass, qa-2026-12-07/sproto-fighter.
 */
import { describe, expect, it } from 'vitest';
import { A, BALANCE_KITS, FLOOR, PLAYABLE_FIGHTERS, WIDTH, bodySpread, createState, fighterWall, isPairedFighter, step, type CombatState, type PlayableFighterId } from '../src/core';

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

/** One fighter of each balance archetype (the last in roster order). */
const BY_ARCHETYPE: PlayableFighterId[] = [...new Map(PLAYABLE_FIGHTERS.map(id => [BALANCE_KITS[id].archetype, id] as const)).values()];

/**
 * FIGHT-005. The attacker stands at Light range of a rival cornered at a wall and presses Light on
 * every other frame; the rival guards. Returns the longest run of frames the rival spent unable to
 * act (blockstun, hitstun or hitstop), whether it ever left the ground, and how often it was hit.
 */
function lightString(attacker: PlayableFighterId, wall: Wall, guard: (t: number, s: CombatState) => number, attack = (t: number) => t % 2 ? A.light : 0) {
    const s = createState(attacker, 'versus', 'bront');
    const [a, d] = s.fighters, out = wall === 'right' ? -1 : 1;
    d.x = wall === 'right' ? WIDTH - fighterWall('bront') : fighterWall('bront');
    a.x = d.x + out * (62 + bodySpread(attacker));
    a.facing = -out; d.facing = out;
    let streak = 0, longest = 0, jumped = false, hits = 0, guarded = 0;
    for (let t = 0; t < 660; t++) {
        const hp = d.hp;
        // The first second is plain guarding, so the string is under way before any escape is tried.
        step(s, [attack(t), t < 60 ? A.block : guard(t, s)]);
        if (d.blockstun > 0 || d.stun > 0 || s.freeze > 0) longest = Math.max(longest, ++streak); else streak = 0;
        if (t >= 60 && d.y < FLOOR) jumped = true;
        if (d.hp < hp && d.stun > 0) hits++;
        if (d.blockstun > 0 && streak === 1) guarded++;
    }
    return { longest, jumped, hits, guarded };
}

describe('a blocked Light chain ends (FIGHT-005)', () => {
    it('frees a cornered guard within two blocked Lights, for each archetype at either wall', () => {
        expect(BY_ARCHETYPE.length).toBe(8);
        for (const id of BY_ARCHETYPE) for (const wall of ['left', 'right'] as const) {
            const back = wall === 'right' ? A.right : A.left;
            for (const [name, guard] of [['Block', () => A.block], ['Back', () => back]] as const) {
                const r = lightString(id, wall, guard);
                // Light blockstun is 11; two Lights linked on block, with hitstop, stay well under 30.
                expect(r.longest, `${id} ${wall} ${name}`).toBeLessThanOrEqual(30);
                expect(r.hits, `${id} ${wall} ${name}`).toBe(0);
                expect(r.guarded, `${id} ${wall} ${name}`).toBeGreaterThan(5);
            }
        }
    });

    it('lets the cornered guard jump out', () => {
        for (const id of BY_ARCHETYPE) for (const wall of ['left', 'right'] as const) {
            const r = lightString(id, wall, t => A.block | (t % 12 < 4 ? A.up : 0));
            expect(r.jumped, `${id} ${wall}`).toBe(true);
        }
    });

    it('links Light into Light once on block, as on hit, and still cancels into a higher rank', () => {
        /** Each attack the attacker starts, marked "linked" when it starts with the rival still in blockstun or hitstun. */
        const run = (guard: number, presses: (t: number) => number) => {
            const s = createState('rivet', 'versus', 'bront');
            const [a, d] = s.fighters;
            d.x = WIDTH - fighterWall('bront'); a.x = d.x - 62; a.facing = 1; d.facing = -1;
            const starts: string[] = [];
            let last: unknown = null;
            for (let t = 0; t < 120; t++) {
                step(s, [presses(t), guard]);
                if (a.move && a.move !== last) starts.push(a.move.id + (d.blockstun || d.stun ? ' (linked)' : ''));
                last = a.move;
            }
            return starts;
        };
        const mash = (t: number) => t % 2 ? A.light : 0;
        // On block: Light, one linked Light, then the rival is free before the next one.
        const blocked = run(A.block, mash);
        expect(blocked.slice(0, 3)).toEqual(['light', 'light (linked)', 'light']);
        expect(blocked.filter(x => x.endsWith('(linked)')).length * 2).toBeLessThanOrEqual(blocked.length);
        // On hit the route already allowed two Lights; it still does.
        expect(run(0, mash).slice(0, 2)).toEqual(['light', 'light (linked)']);
        // Light, Light, Medium still cancels on block (a higher rank, inside the route).
        const toMedium = (t: number) => t % 2 ? (t > 14 && t < 40 ? A.medium : t < 40 ? A.light : 0) : 0;
        expect(run(A.block, toMedium).slice(0, 3)).toEqual(['light', 'light (linked)', 'medium (linked)']);
    });
});
