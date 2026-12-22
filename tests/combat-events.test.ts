import { describe, expect, it } from 'vitest';
import { A, COMBAT_STYLES, createState, cpuInput, enableMatchDepth, hashText, loadState, saveState, step, type CombatState, type Effect, type PlayableFighterId } from '../src/core';
import { EVENT_EFFECT_KINDS, IGNORED_TRIGGERS, MOVE_AGE_LIMIT, SoundTracker, THROW_SLAM_COVER_FRAMES, assistTimes } from '../src/audioEvents';
import { SOUND_IDS, type SoundEvent } from '../src/audioTypes';
import { projectileFireId, projectileImpactId, specialActivateId, specialImpactId } from '../src/specialFamily';

type Heard = SoundEvent & { frame: number };
const ids = new Set<string>(SOUND_IDS);

function run(drive: (s: CombatState, n: number) => [number, number], frames: number, s = createState('rivet', 'versus', 'vela'), listener: number | null = 0) {
    const tracker = new SoundTracker(), heard: Heard[] = [];
    tracker.reset(s);
    for (let n = 0; n < frames && s.winner === null; n++) {
        step(s, drive(s, n));
        for (const event of tracker.collectEvents(s, listener)) heard.push({ ...event, frame: s.frame });
    }
    return { heard, names: heard.map(e => e.id as string), s, tracker };
}
const close = (gap = 70, a: PlayableFighterId = 'rivet', b: PlayableFighterId = 'vela') => {
    const s = createState(a, 'versus', b); s.fighters[1].x = s.fighters[0].x + gap; return s;
};
const isImpact = (id: string) => id.startsWith('sfx_impact_');

describe('combat events: swings, hits and blocks', () => {
    it('a whiff is only its swing', () => {
        expect(run(s => [s.frame === 5 ? A.light : 0, 0], 40).names).toEqual(['sfx_whoosh_light']);
        expect(run(s => [s.frame === 5 ? A.medium : 0, 0], 50).names).toEqual(['sfx_whoosh_medium']);
        expect(run(s => [s.frame === 5 ? A.heavy : 0, 0], 60).names).toEqual(['sfx_whoosh_heavy']);
    });
    it('a landed heavy is the swing then the heavy impact, each once', () => {
        const { heard, names } = run(s => [s.frame === 5 ? A.heavy : 0, 0], 60, close());
        expect(names.filter(n => n === 'sfx_whoosh_heavy')).toHaveLength(1);
        expect(names.filter(n => n === 'sfx_impact_heavy')).toHaveLength(1);
        expect(names.indexOf('sfx_whoosh_heavy')).toBeLessThan(names.indexOf('sfx_impact_heavy'));
        expect(heard.find(e => e.id === 'sfx_whoosh_heavy')!.legacy).toBe('whooshHeavy');
        expect(heard.find(e => e.id === 'sfx_impact_heavy')!.legacy).toBe('hitHeavy');
        expect(names).not.toContain('atk_block');
    });
    it('a blocked heavy is the swing and the block, with no impact', () => {
        const { names } = run(s => [s.frame === 5 ? A.heavy : 0, s.frame >= 14 ? A.right : 0], 60, close());
        expect(names).toContain('sfx_whoosh_heavy');
        expect(names.filter(n => n === 'atk_block')).toHaveLength(1);
        expect(names.some(isImpact)).toBe(false);
    });
    it('a guarded hit that takes health adds chip', () => {
        const s = close(); s.chipKO = false;
        const { names } = run(st => [st.frame === 5 ? A.heavy : 0, st.frame >= 14 ? A.right : 0], 60, s);
        expect(s.fighters[1].hp).toBeLessThan(1000);
        expect(names.filter(n => n === 'sfx_chip')).toHaveLength(1);
        expect(names.indexOf('atk_block')).toBeLessThan(names.indexOf('sfx_chip'));
        // A whiff takes no health, so it never chips.
        expect(run(st => [st.frame === 5 ? A.heavy : 0, 0], 60).names).not.toContain('sfx_chip');
    });
    it('a counter-hit layers its sting on the impact, and a filled meter rings', () => {
        const s = close(80);
        enableMatchDepth(s, { rounds: false });
        s.fighters[1].pips = 2; s.matchDepth!.meter[1] = 9999;
        const { heard, names } = run(st => [st.frame === 6 ? A.light : 0, st.frame === 4 ? A.heavy : 0], 50, s);
        expect(names).toContain('sfx_counter_hit');
        expect(names.findIndex(isImpact)).toBeLessThan(names.indexOf('sfx_counter_hit'));
        // The victim's meter filled; the listener is seat 0, so the rival's meter rings at half level.
        const full = heard.find(e => e.id === 'sfx_meter_full');
        expect(full?.volume).toBe(.5);
    });
});

describe('combat events: throws, bodies and movement', () => {
    it('a throw is catch then slam, and nothing else lands for 40 frames', () => {
        const { heard, names } = run(s => [s.frame === 5 ? A.grab : 0, 0], 120, close(60));
        const catchAt = heard.find(e => e.id === 'sfx_throw_catch'), slamAt = heard.find(e => e.id === 'sfx_throw_slam');
        expect(catchAt && slamAt).toBeTruthy();
        expect(names.filter(n => n === 'sfx_throw_catch')).toHaveLength(1);
        expect(names.filter(n => n === 'sfx_throw_slam')).toHaveLength(1);
        expect(catchAt!.frame).toBeLessThan(slamAt!.frame);
        const after = heard.filter(e => e.frame >= slamAt!.frame && e.frame <= slamAt!.frame + THROW_SLAM_COVER_FRAMES);
        expect(after.filter(e => e.id === 'sfx_bodyfall' || isImpact(e.id))).toEqual([]);
        // The grab swing is a quiet light whoosh, before the catch.
        expect(heard[0]).toMatchObject({ id: 'sfx_whoosh_light', volume: .5 });
    });
    it('a knockdown landing is a body fall, not the medium punch', () => {
        const s = createState('rivet', 'versus', 'vela');
        s.fighters[1].y = 400; s.fighters[1].vy = 8;
        s.fighters[1].reaction = { kind: 'knockdown', phase: 'flight', t: 2, direction: 1 };
        const { names } = run(() => [0, 0], 90, s);
        expect(names).toContain('sfx_bodyfall');
        expect(names.some(isImpact)).toBe(false);
        expect(names).toContain('sfx_wakeup');
    });
    it('jumps, lands, and steps once per 56 px walked', () => {
        const jump = run(s => [s.frame === 5 ? A.up : 0, 0], 90).names;
        expect(jump.filter(n => n === 'sfx_jump')).toHaveLength(1);
        expect(jump.filter(n => n === 'sfx_land')).toHaveLength(1);
        expect(jump.indexOf('sfx_jump')).toBeLessThan(jump.indexOf('sfx_land'));
        const s = createState('rivet', 'versus', 'vela'), start = s.fighters[0].x;
        const walk = run(st => [st.fighters[0].x - start < 120 ? A.right : 0, 0], 80, s);
        expect(s.fighters[0].x - start).toBeGreaterThanOrEqual(120);
        expect(s.fighters[0].x - start).toBeLessThan(168);
        expect(walk.names.filter(n => n === 'sfx_footstep')).toHaveLength(2);
        expect(walk.names.every(n => n === 'sfx_footstep')).toBe(true);
    });
});

describe('combat events: specials and projectiles', () => {
    it('a family special starts, hits per contact (the last one louder) and has its assist come and go', () => {
        const s = close(70, 'sprotopia', 'vela'); s.fighters[0].pips = 3;
        const { heard } = run(st => [st.frame === 5 ? A.special : 0, 0], 160, s);
        const activate = specialActivateId('sprotopia'), impact = specialImpactId('sprotopia')!;
        expect(activate).toMatch(/^sfx_special_[a-z]+_activate$/);
        expect(heard.filter(e => e.id === activate)).toHaveLength(1);
        expect(heard.find(e => e.id === activate)).toMatchObject({ legacy: 'teamSpecial', fighterId: 'sprotopia' });
        const contacts = heard.filter(e => e.id === impact);
        expect(contacts.length).toBe(COMBAT_STYLES.sprotopia.specialFrames.length);
        expect(contacts.at(-1)!.volume).toBe(1.25);
        expect(heard.filter(e => e.id === 'sfx_assist_enter')).toHaveLength(1);
        expect(heard.filter(e => e.id === 'sfx_assist_exit')).toHaveLength(1);
        expect(assistTimes(s.fighters[0]).exit).toBeGreaterThan(assistTimes(s.fighters[0]).enter);
    });
    it('a recorded special plays its own clip once, which covers its contacts', () => {
        const s = close(); s.fighters[0].pips = 3;
        const { heard } = run(st => [st.frame === 5 ? A.special : 0, 0], 160, s);
        expect(heard.filter(e => e.id === 'special_golden_sproto_crosscurrent')).toHaveLength(1);
        expect(heard.some(e => e.id.startsWith('sfx_special_'))).toBe(false);
    });
    it('a projectile fires once by family and lands with its family impact', () => {
        const shot = run(s => [s.frame === 5 ? A.bolt : 0, 0], 120);
        expect(shot.names.filter(n => n === projectileFireId('rivet'))).toHaveLength(1);
        expect(shot.heard.find(e => e.id === projectileFireId('rivet'))!.legacy).toBe('shot');
        expect(shot.names).toContain(projectileImpactId('rivet'));
        expect(shot.names.some(isImpact)).toBe(false);
    });
    it('two shots that meet clash', () => {
        const s = createState('rivet', 'versus', 'rivet');
        const { names } = run(st => [st.frame === 5 ? A.bolt : 0, st.frame === 5 ? A.bolt : 0], 120, s);
        expect(names.filter(n => n === projectileFireId('rivet'))).toHaveLength(2);
        expect(names).toContain('sfx_projectile_clash');
        expect(names).not.toContain(projectileImpactId('rivet'));
    });
    it('the K.O. hit and the K.O.d body landing; online they are left to the confirmed event', () => {
        const s = close(); s.fighters[1].hp = 10;
        const { names } = run(st => [st.frame === 5 ? A.heavy : 0, 0], 200, s);
        expect(names.filter(n => n === 'sfx_ko_impact')).toHaveLength(1);
        expect(names.filter(n => n === 'ko')).toHaveLength(1);
        expect(names.indexOf('sfx_ko_impact')).toBeLessThan(names.indexOf('ko'));
        const online = close(); online.fighters[1].hp = 10;
        const tracker = new SoundTracker(), heard: string[] = [];
        tracker.reset(online);
        for (let n = 0; n < 200 && online.winner === null; n++) {
            step(online, [online.frame === 5 ? A.heavy : 0, 0]);
            heard.push(...tracker.collectEvents(online, 1, { ko: false }).map(e => e.id));
        }
        expect(heard).not.toContain('sfx_ko_impact');
        expect(heard).not.toContain('ko');
        expect(heard).toContain('sfx_bodyfall');
    });
});

describe('combat events: legacy stream, rollback and coverage', () => {
    // The original collect() (HEAD 2800ad4e) over these four CPU matches gave 116 cues with hash 2496876616.
    // The CPU's jump-in answer and the SIM-01 to SIM-12 fixes changed those matches, not the event code: 118 cues since.
    const golden = (interleave: (t: SoundTracker, s: CombatState) => void) => {
        const lines: string[] = [];
        const scenarios: [PlayableFighterId, PlayableFighterId, boolean][] = [['rivet', 'vela', false], ['mox', 'guest10', true], ['captain', 'sproto1414', true], ['nick', 'crapto', false]];
        for (const [a, b, depth] of scenarios) {
            const s = createState(a, 'cpu', b);
            if (depth) enableMatchDepth(s, { rounds: true });
            s.fighters[0].pips = 3; s.fighters[1].pips = 3;
            const tracker = new SoundTracker(); tracker.reset(s);
            for (let n = 0; n < 600; n++) {
                step(s, [cpuInput(s, 0, 7), cpuInput(s, 1, 7)]);
                interleave(tracker, s);
                for (const cue of tracker.collect(s, n % 2)) lines.push(n + ' ' + JSON.stringify(cue));
            }
        }
        return { count: lines.length, hash: hashText(lines.join('\n')) };
    };
    it('leaves collect() byte-identical, with or without collectEvents on the same frame', () => {
        const expected = { count: 118, hash: 3421370862 };
        expect(golden(() => {})).toEqual(expected);
        expect(golden((t, s) => { t.collectEvents(s, 0); })).toEqual(expected);
    });
    it('hands each frame out once: a same-frame re-read is silent, and collect() then collectEvents() share the pass', () => {
        const s = close(), tracker = new SoundTracker();
        tracker.reset(s);
        for (let n = 0; n < 10; n++) step(s, [n === 4 ? A.heavy : 0, 0]);
        // Frames 1..9 unseen: the heavy began 5 frames ago, so it is a rebuild (silent), but legacy still plays it.
        expect(s.fighters[0].move!.t).toBeGreaterThan(MOVE_AGE_LIMIT);
        expect(tracker.collect(s).map(c => c.name)).toEqual(['whooshHeavy']);
        expect(tracker.collectEvents(s)).toEqual([]);
        expect(tracker.collectEvents(s)).toEqual([]);
        expect(tracker.collect(s)).toEqual([]);
        const fresh = close(), t2 = new SoundTracker();
        t2.reset(fresh);
        for (let n = 0; n < 3; n++) step(fresh, [n === 0 ? A.heavy : 0, 0]);
        expect(fresh.fighters[0].move!.t).toBeLessThanOrEqual(MOVE_AGE_LIMIT);
        expect(t2.collectEvents(fresh).map(e => e.id)).toEqual(['sfx_whoosh_heavy']);
        expect(t2.collect(fresh).map(c => c.name)).toEqual(['whooshHeavy']);
        expect(t2.collectEvents(fresh)).toEqual([]);
    });
    it('a rollback that reloads and re-simulates the same inputs adds no sound', () => {
        const straight = (): string[] => {
            const s = createState('nick', 'cpu', 'crapto'), tracker = new SoundTracker(), out: string[] = [];
            tracker.reset(s);
            for (let n = 0; n < 400 && s.winner === null; n++) {
                step(s, [cpuInput(s, 0, 7), cpuInput(s, 1, 7)]);
                for (const e of tracker.collectEvents(s)) out.push(`${s.frame} ${e.id}`);
            }
            return out;
        };
        const expected = straight();
        const s = createState('nick', 'cpu', 'crapto'), tracker = new SoundTracker(), out: string[] = [];
        tracker.reset(s);
        let saved: ReturnType<typeof saveState> | null = null;
        for (let n = 0; n < 400 && s.winner === null; n++) {
            if (n === 150) saved = saveState(s);
            if (n === 170) {
                // Ten frames back, as a correction does, and the renderer happens to see the rewound frame.
                loadState(s, saved!);
                expect(tracker.collectEvents(s)).toEqual([]);
                for (let k = 150; k < 170; k++) {
                    step(s, [cpuInput(s, 0, 7), cpuInput(s, 1, 7)]);
                    expect(tracker.collectEvents(s), `replayed frame ${s.frame}`).toEqual([]);
                }
            }
            step(s, [cpuInput(s, 0, 7), cpuInput(s, 1, 7)]);
            for (const e of tracker.collectEvents(s)) out.push(`${s.frame} ${e.id}`);
        }
        expect(expected.length).toBeGreaterThan(20);
        expect(out).toEqual(expected);
    });
    it('a correction that moves a voiced move by a frame or two does not voice it again', () => {
        const s = close(), tracker = new SoundTracker();
        tracker.reset(s);
        step(s, [A.heavy, 0]); step(s, [0, 0]);
        const before = saveState(s);
        expect(tracker.collectEvents(s).map(e => e.id)).toEqual(['sfx_whoosh_heavy']);
        // The corrected history: the same heavy, one frame later.
        const corrected = JSON.parse(before.text) as CombatState;
        corrected.fighters[0].move!.t -= 1;
        loadState(s, { frame: s.frame, text: JSON.stringify(corrected) });
        step(s, [0, 0]);
        expect(tracker.collectEvents(s).map(e => e.id)).not.toContain('sfx_whoosh_heavy');
    });
    it('emits only catalog ids and accounts for every effect kind', () => {
        const kinds: Effect['kind'][] = ['hit', 'block', 'charge', 'dash', 'special', 'pumpkin', 'catScratch'];
        expect(Object.keys(EVENT_EFFECT_KINDS).sort()).toEqual([...kinds].sort());
        expect(IGNORED_TRIGGERS.some(t => t.startsWith('catScratch'))).toBe(true);
        const heard = new Set<string>();
        const pairs: [PlayableFighterId, PlayableFighterId][] = [['rivet', 'vela'], ['mox', 'guest10'], ['captain', 'sproto1414'], ['sprotopia', 'lestrange'], ['vamp', 'crapto'], ['d86', 'razz']];
        for (const [a, b] of pairs) {
            const s = createState(a, 'cpu', b);
            enableMatchDepth(s, { rounds: true });
            const tracker = new SoundTracker(); tracker.reset(s);
            for (let n = 0; n < 1500 && !s.matchDepth!.complete; n++) {
                if (n % 300 === 0) { s.fighters[0].pips = 3; s.fighters[1].pips = 3; }
                step(s, [cpuInput(s, 0, 7), cpuInput(s, 1, 7)]);
                for (const e of tracker.collectEvents(s, 0)) {
                    heard.add(e.id);
                    expect(ids.has(e.id), e.id).toBe(true);
                    expect(e.pan === undefined || Math.abs(e.pan) <= .8).toBe(true);
                }
            }
        }
        for (const id of ['sfx_impact_light', 'sfx_impact_heavy', 'atk_block', 'sfx_footstep', 'sfx_bodyfall', 'sfx_throw_catch', 'sfx_ko_impact', 'sfx_assist_enter']) expect(heard, id).toContain(id);
    }, 60_000);
});

describe('combat events: allocation-free refactor and odd input', () => {
    // collectEvents() at HEAD e35a5484 over these seven CPU matches (both K.O. options, three listeners) gave 2224
    // events with hash 3546017263; the same matches after the SIM-01 to SIM-12 fixes, with the event code unchanged, give 2234. The allocation work in CombatEventTracker must not change a single event.
    it('leaves collectEvents() output identical', () => {
        const lines: string[] = [];
        const scenarios: [PlayableFighterId, PlayableFighterId, boolean][] = [['rivet', 'vela', false], ['mox', 'guest10', true], ['captain', 'sproto1414', true], ['nick', 'crapto', false], ['sprotopia', 'lestrange', true], ['vamp', 'crapto', true], ['d86', 'razz', false]];
        for (const [a, b, depth] of scenarios) for (const ko of [true, false]) {
            const s = createState(a, 'cpu', b);
            if (depth) enableMatchDepth(s, { rounds: true });
            s.fighters[0].pips = 3; s.fighters[1].pips = 3;
            const tracker = new SoundTracker(); tracker.reset(s);
            for (let n = 0; n < 1500 && !(s.matchDepth?.complete ?? s.winner !== null); n++) {
                if (n % 300 === 0) { s.fighters[0].pips = 3; s.fighters[1].pips = 3; }
                step(s, [cpuInput(s, 0, 7), cpuInput(s, 1, 7)]);
                for (const e of tracker.collectEvents(s, n % 3 === 2 ? null : n % 2, { ko })) lines.push(n + ' ' + JSON.stringify(e));
            }
        }
        expect({ count: lines.length, hash: hashText(lines.join('\n')) }).toEqual({ count: 2234, hash: 17925156 });
    }, 60_000);
    it('returns one shared frozen empty array on quiet frames', () => {
        const s = createState('rivet', 'versus', 'vela'), tracker = new SoundTracker();
        tracker.reset(s);
        step(s, [0, 0]);
        const a = tracker.collectEvents(s);
        step(s, [0, 0]);
        const b = tracker.collectEvents(s);
        expect(a).toEqual([]);
        expect(b).toBe(a);
        expect(Object.isFrozen(a)).toBe(true);
        expect(tracker.collectEvents(s, 0, { ko: false })).toBe(a);
    });
    it('tolerates missing fighters, NaN health and position, a NaN or backwards frame, and missing arrays', () => {
        const tracker = new SoundTracker();
        const s = createState('rivet', 'versus', 'vela');
        tracker.reset(s);
        for (let n = 0; n < 5; n++) step(s, [n === 1 ? A.heavy : 0, 0]);
        const broken: CombatState[] = [
            { ...s, fighters: [] as never },
            { ...s, fighters: [s.fighters[0]] as never },
            { ...s, fighters: undefined as never },
            { ...s, frame: NaN },
            { ...s, frame: s.frame + 1, effects: undefined as never },
            { ...s, frame: s.frame + 2, projectiles: null as never },
            { ...s, frame: s.frame + 3, fighters: s.fighters.map(f => ({ ...f, hp: NaN, x: NaN, move: null })) as never },
            { ...s, frame: 2 },
            null as never,
        ];
        for (const b of broken) {
            expect(() => tracker.collectEvents(b)).not.toThrow();
            expect(() => tracker.collect(b)).not.toThrow();
            for (const e of tracker.collectEvents(b)) expect(ids.has(e.id), e.id).toBe(true);
        }
        // It still works on the next real frames.
        const fresh = close(), t2 = tracker;
        t2.reset(fresh);
        for (let n = 0; n < 3; n++) step(fresh, [n === 0 ? A.heavy : 0, 0]);
        expect(t2.collectEvents(fresh).map(e => e.id)).toEqual(['sfx_whoosh_heavy']);
    });
});
