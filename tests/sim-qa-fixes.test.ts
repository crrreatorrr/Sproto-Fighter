/** Regression tests for the combat findings of the December 2026 QA pass (SIM-01 to SIM-12). */
import { describe, expect, it } from 'vitest';
import { A, COMBAT_STYLES, FLOOR, PLAYABLE_FIGHTERS, WIDTH, bodySpread, createState, enableMatchDepth, fighterWall, grounded, hashState, loadState, nextMatchRound, saveState, step, type CombatState, type PlayableFighterId } from '../src/core';

const place = (attacker: PlayableFighterId, rival: PlayableFighterId, gap: number, facing: 1 | -1 = 1) => {
    const s = createState(attacker, 'versus', rival), [a, b] = s.fighters;
    a.x = WIDTH / 2 - facing * 240; a.facing = facing;
    b.x = a.x + facing * (gap + bodySpread(attacker) + bodySpread(rival)); b.facing = -facing;
    return s;
};
/** Steps `frames` frames; `script` gives player one's input per frame. */
const play = (s: CombatState, frames: number, script: (t: number) => number, rival: (t: number) => number = () => 0) => {
    for (let t = 0; t < frames && s.winner === null; t++) step(s, [script(t), rival(t)]);
};

describe('SIM-01: a corner route that restarts as soon as it drops', () => {
    /** Medium, Light 11 frames later, every 26 frames, on a rival at the right wall. */
    const corner = (rival: (t: number) => number, frames = 900) => {
        const s = createState('rivet', 'versus', 'rivet'), [a, b] = s.fighters;
        b.x = WIDTH - fighterWall('rivet'); a.x = b.x - 62;
        play(s, frames, t => t % 26 === 0 ? A.medium : t % 26 === 11 ? A.light : b.x - a.x > 58 ? A.right : 0, t => b.hp < 1000 ? rival(t) : 0);
        return s;
    };
    it.each([['mashing Light', A.light], ['mashing Grab', A.grab], ['jumping', A.up]])('keeps scaling its damage against a rival %s', (_, button) => {
        const s = corner(t => t % 2 ? button : 0);
        // It used to reach the KO after 9.7 s with every restart at full damage.
        expect(s.winner).toBeNull();
        expect(s.fighters[1].hp).toBeGreaterThan(100);
    });
    it('forgets the route once the rival has been free as long as a jab takes, and after a knockdown', () => {
        for (const [free, scaled] of [[2, true], [8, false]] as const) {
            const s = place('rivet', 'vela', 60), [a, b] = s.fighters;
            play(s, 1, () => A.light); while (!b.stun) step(s, [0, 0]);
            while (b.stun) step(s, [0, 0]);
            for (let i = 0; i < free; i++) step(s, [0, 0]);
            expect(a.routeHits > 0, `${free} frames free`).toBe(scaled);
        }
        const s = place('rivet', 'vela', 60), [a, b] = s.fighters;
        play(s, 12, t => t === 0 ? A.heavy : 0); while (b.stun) step(s, [0, 0]);
        expect(a.combo).toBe(0); expect(a.routeHits).toBe(0);
    });
    it('is part of the snapshot, and a snapshot without it still loads', () => {
        const s = corner(() => 0, 200), saved = saveState(s);
        play(s, 60, t => t % 20 ? 0 : A.medium); const after = hashState(s);
        loadState(s, saved); play(s, 60, t => t % 20 ? 0 : A.medium);
        expect(hashState(s)).toBe(after);
        const old = JSON.parse(saved.text);
        for (const f of old.fighters) { delete f.routeHits; delete f.routeLife; }
        for (const memory of old.cpu) delete memory.habits.dives;
        const t = createState('rivet', 'versus', 'rivet'); loadState(t, { frame: old.frame, text: JSON.stringify(old) });
        play(t, 120, i => i % 20 ? 0 : A.medium);
        expect(t.fighters.every(f => Number.isInteger(f.hp))).toBe(true);
    });
});

describe('SIM-03: the combo after a Team Special', () => {
    const combo = (s: CombatState) => {
        const [a, b] = s.fighters; b.x = a.x + 70; b.vx = 0;
        play(s, 150, t => t === 2 ? A.light : t === 8 ? A.medium : t === 18 ? A.heavy : 0);
        return a.pips;
    };
    it.each([['misses', 600, 0], ['is guarded', 80, A.block]] as const)('earns its pip when the Special %s', (_, gap, rival) => {
        const s = place('rivet', 'vela', gap); s.fighters[0].pips = 3;
        play(s, 140, t => t === 1 ? A.special : 0, () => rival);
        expect(s.fighters[0].pips).toBe(0);
        expect(combo(s)).toBe(1);
    });
    it('still earns none for the combo the Special hits in', () => {
        const s = place('rivet', 'vela', 80); s.fighters[0].pips = 3;
        play(s, 200, t => t === 1 ? A.special : 0);
        expect(s.fighters[1].hp).toBeLessThan(1000); expect(s.fighters[0].pips).toBe(0);
    });
});

describe('ranged moves', () => {
    const cast = (id: PlayableFighterId, gap: number, facing: 1 | -1, crouch: boolean) => {
        const s = place(id, 'rivet', gap, facing);
        play(s, 130, t => t === 2 ? A.bolt : 0, () => crouch ? A.down : 0);
        return s.fighters[1].hp < 1000;
    };
    it('SIM-04: every fighter hits a standing rival at body contact, from both sides', () => {
        const missed = PLAYABLE_FIGHTERS.filter(id => ![56, 80, 104].every(gap => cast(id, gap, 1, false) && cast(id, gap, -1, false)));
        expect(missed).toEqual([]);
    });
    it('SIM-05: a crouching rival is hit, or not, the same from both sides', () => {
        const uneven = PLAYABLE_FIGHTERS.filter(id => cast(id, 300, 1, true) !== cast(id, 300, -1, true));
        expect(uneven).toEqual([]);
        // The three pairs that differed now match every other pair.
        for (const id of ['zepump', 'peterpan', 'solanadelray'] as const) expect(cast(id, 300, -1, true), id).toBe(true);
    });
});

it('SIM-07: Drain heals no higher than the health the match started with', () => {
    for (const id of ['crapto', 'guest11'] as const) for (const button of [A.bolt, A.special]) {
        expect(COMBAT_STYLES[id].power).toBe('drain');
        const s = place(id, 'rivet', button === A.bolt ? 250 : 90); enableMatchDepth(s, { modifier: 'sudden-death' });
        s.fighters[0].pips = 3;
        play(s, 130, t => t === 2 ? button : 0);
        expect(s.fighters[1].hp).toBeLessThan(300); expect(s.fighters[0].hp, id).toBe(300);
        const hurt = place(id, 'rivet', button === A.bolt ? 250 : 90); hurt.fighters[0].pips = 3; hurt.fighters[0].hp = 500;
        play(hurt, 130, t => t === 2 ? button : 0);
        if (button === A.special) expect(hurt.fighters[0].hp).toBeGreaterThan(500);
    }
});

it('SIM-08: a same-frame air trade gives both fighters the same heights from either seat', () => {
    const trade = (vys: [number, number]) => {
        const s = createState('rivet', 'versus', 'rivet');
        s.fighters.forEach((f, i) => { f.y = 470; f.vy = vys[i]; f.x = i ? 680 : 600; });
        for (let t = 0; t < 34; t++) step(s, t < 1 ? [A.medium, A.medium] : [0, 0]);
        expect(s.fighters.every(f => f.hp < 1000)).toBe(true);
        return s.fighters.map(f => f.y);
    };
    for (const vys of [[-15, -2], [-12, -14], [-2, -15]] as [number, number][]) expect(trade(vys)).toEqual(trade([vys[1], vys[0]]).reverse());
});

describe('SIM-09: a button that cannot act does not swallow the attack pressed with it', () => {
    it('Light with an unearned Team Special', () => {
        const s = place('rivet', 'vela', 300); play(s, 3, t => t === 1 ? A.light | A.special : 0);
        expect(s.fighters[0].move?.id).toBe('light');
        const ready = place('rivet', 'vela', 300); ready.fighters[0].pips = 3; play(ready, 3, t => t === 1 ? A.light | A.special : 0);
        expect(ready.fighters[0].move?.id).toBe('special');
    });
    it('Light with Grab in the air', () => {
        const s = place('rivet', 'vela', 300); play(s, 14, t => t < 3 ? A.up : t === 12 ? A.light | A.grab : 0);
        expect(s.fighters[0].move?.id).toBe('airLight');
        const ground = place('rivet', 'vela', 300); play(ground, 3, t => t === 1 ? A.light | A.grab : 0);
        expect(ground.fighters[0].move?.id).toBe('grab');
    });
});

it('SIM-10: a single body never lands behind a cornered pair', () => {
    for (const wall of [-1, 1] as const) for (const seat of [0, 1] as const) for (let gap = 80; gap <= 420; gap += 10) {
        const s = seat ? createState('sproto3181', 'versus', 'erik') : createState('erik', 'versus', 'sproto3181');
        const a = s.fighters[seat], d = s.fighters[1 - seat], w = fighterWall('sproto3181');
        d.x = wall === 1 ? WIDTH - w : w; a.x = d.x - wall * (gap + bodySpread('sproto3181')); a.facing = wall; d.facing = -wall;
        const into = wall === 1 ? A.right : A.left;
        for (let t = 0; t < 110; t++) {
            const jump = t <= 32 ? into | (t >= 2 && t < 5 ? A.up : 0) : 0;
            step(s, seat ? [into, jump] : [jump, into]);
            if (grounded(a)) expect((d.x - a.x) * wall, `wall ${wall} seat ${seat} gap ${gap}`).toBeGreaterThan(0);
        }
    }
});

it('SIM-11: a KO still falling when the clock ends is not called a time-out', () => {
    const s = place('rivet', 'vela', 62); enableMatchDepth(s);
    s.fighters[0].hp = 5; s.fighters[1].hp = 10; s.matchDepth!.remaining = 20;
    play(s, 60, t => t === 2 ? A.heavy : 0);
    expect(s.matchDepth!.remaining).toBe(0); expect(s.fighters[1].y).toBeLessThan(FLOOR);
    expect(s.winner).toBe(0); expect(s.notice).not.toBe('TIME');
});

it('SIM-12: the best combo of a match carries across its rounds', () => {
    const s = place('rivet', 'vela', 62); enableMatchDepth(s);
    s.fighters[1].hp = 90;
    play(s, 200, t => t === 2 ? A.light : t === 8 ? A.medium : 0);
    const best = s.fighters[0].best; expect(best).toBeGreaterThanOrEqual(2);
    expect(nextMatchRound(s)).toBe(true);
    expect(s.fighters.map(f => f.best)).toEqual([best, 0]);
});
