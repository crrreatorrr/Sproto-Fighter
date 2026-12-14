import { describe, expect, it } from 'vitest';
import { fightBedForZone, fightMusicCue, type FightBed, type MusicCueInput, type RecordedBed } from '../src/audio';
import { SOUND_IDS, type AudioSnapshot, type BedClock, type SoundEvent } from '../src/audioTypes';
import {
    BED_BPM, KO_TIMELINE, LAST_HIT_AT, LAST_HIT_DUCK_DB, LAST_HIT_EXIT, LAST_HIT_HEARTBEAT, MusicDirector, RISER_DUCK, STINGER_DUCK, STINGER_DUCKS,
    TRANSFORM_DUCK, barPosition, bossFormScopes, hpShare, koDecides, nextLayerStart, stingerSeconds, weatherFor,
    zoneAmbience, zoneCrowd, zoneLayer, zoneScope, zoneVictory, type DirectorDirective, type DuckSpec, type StingerId,
} from '../src/musicDirector';
import { STAGES } from '../src/stage';
import { stageZone } from '../src/stageGroups';
import { STORY_LOCATIONS } from '../src/stageVariants';
import type { BossForm } from '../src/storyBoss';

const FRAME = 1 / 60;
const FULL = 1000;

function snapshot(patch: Partial<AudioSnapshot> = {}): AudioSnapshot {
    return {
        now: 0,
        cue: { feedbackHold: false, selectionOpen: false, storyOpen: false, fightOver: false, bed: 'city' },
        started: true, paused: false, versusOpen: false, countdown: null, phase: 'intro',
        mode: 'cpu', listener: 0, zone: 'city', weather: null,
        match: null, hp: [FULL, FULL], maxHp: [FULL, FULL], ko: null, boss: null,
        ...patch,
    };
}

type Patch = Partial<Omit<AudioSnapshot, 'cue'>> & { cue?: Partial<MusicCueInput> };

/** A director driven frame by frame with a fake clock. */
class Run {
    readonly director = new MusicDirector();
    s: AudioSnapshot;
    t = 0;
    last!: DirectorDirective;
    /** Every frame's time and directive, for the duck checks. */
    readonly frames: { t: number; d: DirectorDirective }[] = [];
    constructor(patch: Patch = {}) { this.s = snapshot(); this.apply(patch); }
    private apply(patch: Patch) {
        const { cue, ...rest } = patch;
        this.s = { ...this.s, ...rest, cue: { ...this.s.cue, ...cue } };
    }
    /** One frame with the patch applied; returns that frame's directive. */
    step(patch: Patch = {}, dt = FRAME): DirectorDirective {
        this.t += dt;
        this.apply(patch);
        this.s = { ...this.s, now: this.t };
        this.last = this.director.update(this.s);
        this.frames.push({ t: this.t, d: this.last });
        expect(this.last.track).toBe(fightMusicCue(this.s.cue).track);
        expect(this.last.bed).toBe(fightMusicCue(this.s.cue).bed);
        return this.last;
    }
    /** Frames for `seconds` with the patch applied on the first; returns every cue fired. */
    run(seconds: number, patch: Patch = {}): SoundEvent[] {
        const out = [...this.step(patch).cues];
        for (let t = FRAME; t < seconds - 1e-9; t += FRAME) out.push(...this.step().cues);
        return out;
    }
    /** Menu → versus card → countdown → FIGHT!. Returns the cues of the whole lead-in. */
    toFight(patch: Patch = {}): SoundEvent[] {
        const cues = this.run(0.5, { versusOpen: true, phase: 'intro', ...patch });
        cues.push(...this.run(3, {}));
        cues.push(...this.run(0.5, { versusOpen: false, countdown: '3' }));
        cues.push(...this.run(0.5, { countdown: null, phase: 'fight' }));
        return cues;
    }
}
const ids = (cues: readonly SoundEvent[]) => cues.map(c => c.id);

describe('track and bed', () => {
    it('always equal fightMusicCue over every combination of its inputs, whatever the director state', () => {
        const beds: FightBed[] = ['synth', 'trenches', 'yacht', 'city', 'castle', 'verse', 'bar', 'ranch', 'hatchery'];
        const contexts: Patch[] = [
            { started: false, versusOpen: false, phase: null, ko: null },
            { started: true, versusOpen: true, phase: 'intro' },
            { versusOpen: false, countdown: '1', phase: 'intro' },
            { countdown: null, phase: 'fight', hp: [100, 900] },
            { phase: 'outro', ko: { winner: 0, byTime: false, confirmed: true } },
            { phase: 'result', paused: true },
            { boss: { id: 'b', kind: 'chain', form: 'giant', formStartedAt: 0, transforming: true } },
            { boss: null, ko: null, phase: 'fight', paused: false },
        ];
        const run = new Run();
        let checked = 0;
        for (const feedbackHold of [false, true]) for (const selectionOpen of [false, true]) for (const storyOpen of [false, true])
            for (const fightOver of [false, true]) for (const bed of beds) for (const carryFight of [undefined, false, true]) {
                const cue: MusicCueInput = { feedbackHold, selectionOpen, storyOpen, fightOver, bed, carryFight };
                for (const context of contexts) {
                    const d = run.step({ ...context, cue });
                    expect({ track: d.track, bed: d.bed }).toEqual(fightMusicCue(cue));
                    checked++;
                }
            }
        expect(checked).toBe(2 * 2 * 2 * 2 * 9 * 3 * contexts.length);
    });
});

describe('bar clock', () => {
    const clock = (bpm: number, len: number, startedAt = 10): BedClock => ({ startedAt, loopStart: 0.023, loopEnd: 0.023 + len, bpm, beatsPerBar: 4 });

    it('uses 128 BPM for Trenches and 125 for every other bed', () => {
        expect(BED_BPM.trenches).toBe(128);
        for (const bed of ['city', 'yacht', 'castle', 'verse', 'bar', 'ranch', 'hatchery'] as const) expect(BED_BPM[bed]).toBe(125);
    });

    it('finds the bar mid-bar at 125 BPM and starts the layer on the next one', () => {
        const c = clock(125, 368.64), bar = 1.92;
        const now = 10 + 3 * bar + 0.5;
        const p = barPosition(c, now);
        expect(p.bar).toBeCloseTo(bar, 9);
        expect(p.index).toBe(3);
        expect(p.pos).toBeCloseTo(3 * bar + 0.5, 9);
        const next = nextLayerStart(c, now);
        expect(next.at).toBeCloseTo(10 + 4 * bar, 9);
        expect(next.offset).toBeCloseTo(4 * bar, 9);
    });

    it('works at 128 BPM and wraps the layer offset every 8 bars', () => {
        const c = clock(128, 360), bar = 1.875;
        const now = 10 + 9 * bar + 1;
        expect(barPosition(c, now).index).toBe(9);
        const next = nextLayerStart(c, now);
        expect(next.at).toBeCloseTo(10 + 10 * bar, 9);
        expect(next.offset).toBeCloseTo(2 * bar, 9);   // bar 10 → (10 mod 8) bars into the layer
    });

    it('skips to the following bar inside the lookahead', () => {
        const c = clock(125, 368.64), bar = 1.92;
        const now = 10 + 5 * bar - 0.02;
        const next = nextLayerStart(c, now);
        expect(next.at).toBeCloseTo(10 + 6 * bar, 9);
        expect(next.offset).toBeCloseTo(6 * bar, 9);
        // Outside the lookahead the next bar is used.
        expect(nextLayerStart(c, 10 + 5 * bar - 0.2).at).toBeCloseTo(10 + 5 * bar, 9);
    });

    it('measures from the loop downbeat after the bed wraps, and lands the last bar on offset 0', () => {
        const c = clock(128, 360), bar = 1.875;
        const now = 10 + 2 * 360 + 2 * bar + 0.3;
        const p = barPosition(c, now);
        expect(p.index).toBe(2);
        expect(p.pos).toBeCloseTo(2 * bar + 0.3, 6);
        const next = nextLayerStart(c, now);
        expect(next.at).toBeCloseTo(now + (3 * bar - p.pos), 6);
        expect(next.offset).toBeCloseTo(3 * bar, 9);
        // Half a second before the wrap: the next bar is the loop's downbeat (bar 192 ≡ 0 mod 8).
        const end = nextLayerStart(clock(125, 368.64), 10 + 368.64 - 0.5);
        expect(end.at).toBeCloseTo(10 + 368.64, 6);
        expect(end.offset).toBeCloseTo(0, 6);
        // Before the bed started the position is still inside the loop.
        expect(barPosition(c, 9).pos).toBeCloseTo(359, 6);
    });
});

describe('zone helpers and weather', () => {
    it('names the zone ids and scopes', () => {
        expect(zoneLayer('city')).toBe('mus_layer_city');
        expect(zoneAmbience('castle')).toBe('amb_castle');
        expect(zoneCrowd('yacht')).toBe('amb_crowd_yacht');
        expect(zoneVictory('ranch')).toBe('mus_stinger_victory_ranch');
        expect(zoneScope('city')).toBe('zone:circuit');
        expect(zoneScope('castle')).toBe('zone:throne');
        expect(zoneScope('hatchery')).toBe('zone:hatchery');
        expect(bossFormScopes('giant')).toEqual(['boss:giant', 'boss:mecha']);
        expect(bossFormScopes('juicy')).toEqual(['boss:juicy', 'boss:mecha']);
        expect(bossFormScopes(null)).toEqual([]);
    });

    it('matches the weather keywords, limited by zone', () => {
        expect(weatherFor('Upper deck in a storm', 'yacht')).toBe('storm');
        expect(weatherFor('Sapphire Squall', 'yacht')).toBe('storm');
        expect(weatherFor('Frostglass Bastion', 'castle')).toBe('snow_wind');
        expect(weatherFor('Snowy Egg Lab', 'hatchery')).toBeNull();
        expect(weatherFor('Winter Nebula', 'verse')).toBeNull();
        expect(weatherFor('Moonlit Dry Dock', 'yacht')).toBe('night_insects');
        expect(weatherFor('Moonkeep Castle', 'castle')).toBeNull();
        expect(weatherFor('Mint Starlit Nursery', 'hatchery')).toBeNull();
        expect(weatherFor('Lantern-lit barn', null)).toBeNull();
        expect(weatherFor('Jade Rain District', 'city')).toBe('rain');
        expect(weatherFor('Rainworks Spillway', 'trenches')).toBe('rain');
        expect(weatherFor('Rainbow Road', 'city')).toBeNull();
        expect(weatherFor('Violet Monsoon', 'trenches')).toBe('rain');
        expect(weatherFor('The Trenches', 'trenches')).toBeNull();
    });

    it('gives the overlays of the SOUND_MAP table to the shipped story locations and stages', () => {
        const titles = new Map<string, string | null>();
        const zone = (stage: string) => fightBedForZone(stageZone(stage as never)) as RecordedBed;
        for (const l of STORY_LOCATIONS) titles.set(l.title, weatherFor(l.title, zone(l.stage)));
        for (const s of STAGES) titles.set(s.name, weatherFor(s.name, zone(s.id)));
        const by: Record<string, string[]> = {};
        for (const [title, weather] of titles) if (weather) (by[weather] ??= []).push(title);
        for (const list of Object.values(by)) list.sort();
        expect(by).toEqual({
            storm: ['Upper deck in a storm', 'Stormlit Arcade', 'Stormwind Mill', 'Sapphire Squall'].sort(),
            snow_wind: ['Snow-swept battlements', 'Frostglass Bastion', 'Winter Floodwall', 'Frostblue Homestead', 'Azure Snow Court'].sort(),
            night_insects: ['Lantern-lit barn', 'Moonlit Dry Dock', 'Moonlit Creek Crossing', 'Silver Moon Berth', 'Moonflower Stable', 'Indigo Lantern Balcony'].sort(),
            rain: ['Rainworks Spillway', 'Violet Monsoon', 'Jade Rain District', 'Emerald Rain Paddock'].sort(),
        });
    });
});

describe('menu, story map, versus and fight', () => {
    it('is silent under the feedback hold and resumes without replaying edges', () => {
        const run = new Run();
        run.toFight();
        const held = run.step({ cue: { feedbackHold: true }, hp: [100, FULL] });
        expect(held).toMatchObject({ state: 'silent', track: null, layer: null, ambience: null, heartbeat: 0, cues: [] });
        expect(held.scopes).toContain('zone:circuit');   // nothing is evicted while the fight is frozen
        expect(run.step({ cue: { feedbackHold: false } }).state).toBe('final_round');
    });

    it('plays the menu with no layer, ambience or heartbeat', () => {
        const run = new Run();
        run.toFight();
        run.step({ hp: [100, FULL] });
        const d = run.step({ cue: { selectionOpen: true } });
        expect(d).toMatchObject({ state: 'menu', track: 'menu', layer: null, ambience: null, heartbeat: 0, lowpassHz: null });
    });

    it('plays the recorded story loop on the story map and loads the story scope', () => {
        const d = new Run().step({ mode: 'story', cue: { storyOpen: true } });
        expect(d.state).toBe('story_map');
        expect(d.track).toBe('story');
        expect(d.scopes).toContain('story');
        expect(d.ambience).toBeNull();
    });

    it('fires the versus stinger once over a −8 dB dip, with the zone ambience and no crowd', () => {
        const run = new Run();
        expect(run.step({ started: false, versusOpen: true }).cues).toEqual([]);
        const first = run.step({ started: true });
        expect(first.state).toBe('versus');
        expect(ids(first.cues)).toEqual(['mus_stinger_versus']);
        // STINGER_DUCK (AUDIO_SPEC §9): −8 dB, 50 ms attack, held for the 4 s stinger, 500 ms release.
        expect(first.ducks).toEqual([{ node: 'scene', db: -8, attack: 0.05, hold: 3.95, release: 0.5 }]);
        expect(first.sceneDuckDb).toBe(0);
        expect(first.ambience).toEqual({ bed: 'amb_city', crowd: null, weather: null });
        expect(first.scopes).toEqual(expect.arrayContaining(['boot', 'zone:circuit']));
        expect(run.run(3.9)).toEqual([]);
        expect(run.last.ducks).toEqual([]);
    });

    it('opens a story encounter with its own stinger', () => {
        const run = new Run({ mode: 'story' });
        run.step({ cue: { storyOpen: true } });
        expect(ids(run.step({ cue: { storyOpen: false }, versusOpen: true }).cues)).toEqual(['mus_stinger_story_encounter']);
    });

    it('starts the fight at the countdown and the crowd at FIGHT!', () => {
        const run = new Run({ weather: 'rain', zone: 'trenches', cue: { bed: 'trenches' } });
        run.run(1, { versusOpen: true });
        const count = run.step({ versusOpen: false, countdown: '3' });
        expect(count.state).toBe('fight');
        expect(count.ambience).toEqual({ bed: 'amb_trenches', crowd: null, weather: 'rain' });
        expect(count.scopes).toEqual(expect.arrayContaining(['zone:trenches', 'weather']));
        const fight = run.step({ countdown: null, phase: 'fight' });
        expect(fight.ambience).toEqual({ bed: 'amb_trenches', crowd: 'amb_crowd_trenches', weather: 'rain' });
        expect(fight.layer).toBeNull();
    });

    it('starts a fight with no versus card (tutorial, a skipped card)', () => {
        const run = new Run();
        expect(run.step({ phase: 'fight' }).state).toBe('fight');
    });
});

describe('final round', () => {
    it('turns a single-round fight intense below 35% health, latched until the KO', () => {
        const run = new Run();
        expect(ids(run.toFight())).toEqual(['mus_stinger_versus']);
        expect(run.step({ hp: [FULL, 360] }).state).toBe('fight');
        const d = run.step({ hp: [FULL, 340] });
        expect(d.state).toBe('final_round');
        expect(ids(d.cues)).toEqual(['mus_stinger_final_round']);
        expect(d.layer).toBe('mus_layer_city');
        expect(run.run(2, { hp: [FULL, 900] })).toEqual([]);
        expect(run.last.layer).toBe('mus_layer_city');
    });

    it('turns intense under 15 seconds on the clock', () => {
        const run = new Run({ match: { rounds: false, round: 1, wins: [0, 0], draws: 0, complete: false, remaining: 60 } });
        run.toFight();
        expect(run.step({ match: { rounds: false, round: 1, wins: [0, 0], draws: 0, complete: false, remaining: 15 } }).state).toBe('fight');
        expect(run.step({ match: { rounds: false, round: 1, wins: [0, 0], draws: 0, complete: false, remaining: 14.9 } }).state).toBe('final_round');
    });

    it('uses best-of-3 rounds: only 1–1 is a final round; match point and drawn rounds are not', () => {
        const bo3 = (round: number, wins: [number, number], draws = 0) => ({ rounds: true, round, wins, draws, complete: false, remaining: 99 });
        const one = new Run({ match: bo3(1, [0, 0]) });
        one.toFight();
        expect(one.step({ hp: [100, 100], match: { ...bo3(1, [0, 0]), remaining: 5 } }).state).toBe('fight');   // health and clock do not count
        for (const [round, wins, draws] of [[2, [1, 0], 0], [2, [0, 1], 0], [2, [0, 0], 1], [3, [1, 0], 1], [3, [0, 1], 1]] as const) {
            const run = new Run({ match: bo3(round, [...wins], draws) });
            const cues = run.toFight();
            expect(run.last).toMatchObject({ state: 'fight', layer: null });
            expect(ids(cues)).not.toContain('mus_stinger_final_round');
        }
        const final = new Run({ match: bo3(3, [1, 1]) });
        const cues = final.toFight();
        expect(final.last).toMatchObject({ state: 'final_round', layer: 'mus_layer_city' });
        expect(ids(cues).filter(id => id === 'mus_stinger_final_round')).toHaveLength(1);
        // The versus stinger is still playing at the countdown: the final-round stinger waits for it.
        const at = cues.find(c => c.id === 'mus_stinger_final_round')!;
        expect(at.delay ?? 0).toBeGreaterThan(0);
    });

    it('layers the playing bed, not the stage zone, and none over the synth bed', () => {
        const run = new Run({ zone: 'hatchery', cue: { bed: 'trenches' } });
        run.toFight();
        const d = run.step({ hp: [FULL, 100] });
        expect(d.layer).toBe('mus_layer_trenches');
        expect(d.ambience?.bed).toBe('amb_hatchery');
        expect(d.scopes).toEqual(expect.arrayContaining(['zone:hatchery', 'zone:trenches']));
        const synth = new Run({ cue: { bed: 'synth' } });
        synth.toFight();
        expect(synth.step({ hp: [FULL, 100] })).toMatchObject({ state: 'final_round', layer: null });
    });
});

describe('KO, rounds and results', () => {
    const KO = (winner: 0 | 1 | 2, byTime = false, confirmed = true) => ({ winner, byTime, confirmed });

    it('runs the KO timeline: near-silence, boom, crowd swell and roar', () => {
        const run = new Run();
        run.toFight();
        run.step({ hp: [100, FULL] });
        expect(run.last.heartbeat).toBeGreaterThan(1);
        const d = run.step({ ko: KO(1), phase: 'outro', hp: [0, FULL] });
        expect(d.state).toBe('ko');
        expect(d.cues).toEqual([{ id: 'sfx_ko_slowmo_boom', delay: 0.22 }, { id: 'sfx_crowd_roar_ko', delay: 0.9 }]);
        // AUDIO_SPEC §9 final-blow near-silence: music and ambience −30 dB, 10 ms attack, 220 ms hold, 300 ms release.
        expect(d.ducks).toEqual([
            { node: 'scene', db: -30, attack: 0.01, hold: 0.22, release: 0.3 },
            { node: 'ambience', db: -30, attack: 0.01, hold: 0.22, release: 0.3 },
        ]);
        expect(d).toMatchObject({ layer: null, heartbeat: 0, lowpassHz: null, sceneDuckDb: KO_TIMELINE.outroDuckDb, tension: null });
        expect(d.ambience?.crowd).toBe('amb_crowd_city');
        // The crowd swells once the ambience near-silence is released (KO + 0.01 + 0.22 + 0.3 s), once.
        const swells: { t: number; ducks: readonly unknown[] }[] = [];
        const koAt = run.t;
        for (let n = 0; n < 60; n++) { const f = run.step(); if (f.ducks.length) swells.push({ t: run.t - koAt, ducks: f.ducks }); expect(f.cues).toEqual([]); }
        expect(swells).toHaveLength(1);
        expect(swells[0].t).toBeGreaterThanOrEqual(0.53 - 1e-9);
        expect(swells[0].t).toBeLessThan(0.53 + FRAME + 1e-9);
        expect(swells[0].ducks).toEqual([{ node: 'ambience', db: 4, attack: 0.15, hold: 2, release: 1 }]);
    });

    it('plays the time-up stinger instead of the boom on a time-out', () => {
        const run = new Run();
        run.toFight();
        const d = run.step({ ko: KO(0, true), phase: 'outro', hp: [500, 400] });
        expect(d.cues).toEqual([{ id: 'mus_stinger_time_up' }]);
        // At full health the perfect stinger waits for the time-up stinger to end.
        const full = new Run();
        full.toFight();
        expect(full.step({ ko: KO(0, true), phase: 'outro' }).cues).toEqual([{ id: 'mus_stinger_time_up' }, { id: 'mus_stinger_perfect', delay: 3 }]);
    });

    it('plays the round-win stinger 1.3 s after a won round, nothing after a lost one', () => {
        const bo3 = (wins: [number, number]) => ({ rounds: true, round: 1, wins, draws: 0, complete: false, remaining: 99 });
        const won = new Run({ match: bo3([0, 0]) });
        won.toFight();
        won.step({ ko: KO(0), phase: 'outro', match: bo3([1, 0]), hp: [600, 0] });
        expect(won.run(1.2)).toEqual([]);
        expect(won.last.state).toBe('ko');
        const cues = won.run(0.2);
        expect(ids(cues)).toEqual(['mus_stinger_round_win']);
        expect(won.last.state).toBe('round_end');
        // The next round's versus card waits for the round-win stinger; match point is a plain fight.
        const next = won.toFight({ ko: null, phase: 'intro', match: { ...bo3([1, 0]), round: 2 }, hp: [FULL, FULL] });
        expect(ids(next)).toEqual(['mus_stinger_versus']);
        expect(next[0].delay).toBeGreaterThan(2);
        expect(won.last.state).toBe('fight');

        // A perfect round: the perfect stinger at KO + 1.3 s stands in for the round-win stinger.
        const perfect = new Run({ match: bo3([0, 0]) });
        perfect.toFight();
        expect(perfect.step({ ko: KO(0), phase: 'outro', match: bo3([1, 0]) }).cues).toContainEqual({ id: 'mus_stinger_perfect', delay: 1.3 });
        expect(ids(perfect.run(2))).toEqual([]);
        expect(perfect.last.state).toBe('round_end');

        const lost = new Run({ match: bo3([0, 0]) });
        lost.toFight();
        lost.step({ ko: KO(1), phase: 'outro', match: bo3([0, 1]) });   // the rival's perfect gets no stinger
        expect(ids(lost.run(2))).toEqual([]);
        expect(lost.last.state).toBe('round_end');

        const local = new Run({ mode: 'versus', listener: null, match: bo3([0, 0]) });
        local.toFight();
        local.step({ ko: KO(1), phase: 'outro', match: bo3([0, 1]), hp: [0, 700] });
        expect(ids(local.run(2))).toEqual(['mus_stinger_round_win']);
    });

    it('plays the zone victory, defeat, or nothing on a draw at the result', () => {
        const result = (patch: Patch, winner: 0 | 1 | 2) => {
            const run = new Run(patch);
            run.toFight();
            run.step({ ko: KO(winner), phase: 'outro', hp: winner === 0 ? [500, 0] : [0, 500] });
            run.run(1.5);
            const d = run.step({ phase: 'result', cue: { fightOver: true } });
            expect(run.run(3)).toEqual([]);
            return d;
        };
        const win = result({}, 0);
        expect(win).toMatchObject({ state: 'victory', track: null, ambience: null });
        expect(ids(win.cues)).toEqual(['mus_stinger_victory_city']);
        expect(ids(result({ zone: null }, 0).cues)).toEqual(['mus_stinger_victory']);
        expect(ids(result({}, 1).cues)).toEqual(['mus_stinger_defeat']);
        expect(result({}, 1).state).toBe('defeat');
        const draw = result({}, 2);
        expect(draw.state).toBe('draw_end');
        expect(draw.cues).toEqual([]);
        expect(ids(result({ mode: 'versus', listener: null }, 1).cues)).toEqual(['mus_stinger_victory_city']);
    });

    it('plays the perfect stinger at KO + 1.3 s and starts the result stinger after it ends', () => {
        const run = new Run({ zone: 'bar', cue: { bed: 'bar' } });
        run.toFight();
        const ko = run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0] });
        expect(ko.cues).toContainEqual({ id: 'mus_stinger_perfect', delay: 1.3 });
        const koAt = run.t;
        run.run(1.5);
        const result = run.step({ phase: 'result', cue: { fightOver: true } });
        expect(ids(result.cues)).toEqual(['mus_stinger_victory_bar']);
        expect(run.t + result.cues[0].delay!).toBeCloseTo(koAt + 1.3 + 3, 2);
        // The rival's perfect gets no stinger.
        const lost = new Run();
        lost.toFight();
        expect(ids(lost.step({ ko: KO(1), phase: 'outro', hp: [0, FULL] }).cues)).not.toContain('mus_stinger_perfect');
    });

    it('ducks the ambience while paused', () => {
        const run = new Run();
        run.toFight();
        expect(run.step().ambienceDuckDb).toBe(0);
        expect(run.step({ paused: true }).ambienceDuckDb).toBe(-10);
        expect(run.step({ paused: false }).ambienceDuckDb).toBe(0);
    });

    it('takes the match winner from the round wins in best-of-3', () => {
        const run = new Run({ match: { rounds: true, round: 3, wins: [1, 1], draws: 0, complete: false, remaining: 99 } });
        run.toFight();
        run.step({ ko: KO(1), phase: 'outro', match: { rounds: true, round: 3, wins: [1, 2], draws: 0, complete: true, remaining: 0 } });
        expect(run.run(2)).toEqual([]);   // complete: no round-win stinger
        expect(ids(run.step({ phase: 'result' }).cues)).toEqual(['mus_stinger_defeat']);
    });

    it('keeps the bed and ambience under carry, dipped for the stinger, then goes to carry', () => {
        const run = new Run({ mode: 'story' });
        run.toFight();
        run.step({ ko: KO(0), phase: 'outro', hp: [500, 0] });
        run.run(1.5);
        const d = run.step({ phase: 'result', cue: { fightOver: true, storyOpen: true, carryFight: true } });
        expect(d).toMatchObject({ state: 'victory', track: 'fight', sceneDuckDb: 0, layer: null });
        expect(d.ducks).toEqual([{ node: 'scene', db: -8, attack: 0.05, hold: 4.95, release: 0.5 }]);
        expect(d.ambience).toEqual({ bed: 'amb_city', crowd: null, weather: null });
        run.run(5);
        expect(run.last).toMatchObject({ state: 'carry', track: 'fight', sceneDuckDb: 0 });
        expect(run.last.ambience?.bed).toBe('amb_city');
    });
});

describe('online', () => {
    it('stays silent on an unconfirmed KO and plays the KO and result from the confirmed one', () => {
        const run = new Run({ mode: 'online', listener: 1 });
        run.toFight();
        const predicted = run.step({ ko: { winner: 1, byTime: false, confirmed: false }, phase: 'outro' });
        expect(predicted.state).toBe('fight');
        expect(predicted.cues).toEqual([]);
        expect(predicted.ducks).toEqual([]);
        expect(run.run(1, { phase: 'result', cue: { fightOver: true } })).toEqual([]);
        expect(run.last.state).toBe('fight');
        const confirmed = run.step({ ko: { winner: 1, byTime: false, confirmed: true }, hp: [0, 800] });
        expect(confirmed.state).toBe('ko');
        expect(ids(confirmed.cues)).toEqual(['sfx_ko_slowmo_boom', 'sfx_crowd_roar_ko']);
        // The result screen is already up: its stinger waits for the near-silence to pass.
        expect(ids(run.run(0.45))).toEqual([]);
        expect(ids(run.run(0.1))).toEqual(['mus_stinger_victory_city']);
    });

    it('drops a predicted KO that is corrected away', () => {
        const run = new Run({ mode: 'online', listener: 0 });
        run.toFight();
        run.step({ ko: { winner: 1, byTime: false, confirmed: false } });
        expect(run.run(1, { ko: null })).toEqual([]);
        expect(run.last.state).toBe('fight');
    });
});

describe('low health and pause', () => {
    it('filters the bed and plays the heartbeat below 25%, with hysteresis up to 30%', () => {
        const run = new Run();
        run.toFight();
        expect(run.step({ hp: [260, FULL] })).toMatchObject({ lowpassHz: null, heartbeat: 0 });
        const low = run.step({ hp: [240, FULL] });
        expect(low.lowpassHz).toBe(1200);
        expect(low.heartbeat).toBeCloseTo(1 + 0.25 * (1 - 0.24 / 0.25), 9);
        expect(run.step({ hp: [270, FULL] })).toMatchObject({ lowpassHz: 1200, heartbeat: 1 });
        // AUDIO_SPEC §9: exit *above* 30 %.
        expect(run.step({ hp: [300, FULL] })).toMatchObject({ lowpassHz: 1200, heartbeat: 1 });
        expect(run.step({ hp: [301, FULL] })).toMatchObject({ lowpassHz: null, heartbeat: 0 });
        expect(run.step({ hp: [0, FULL] }).heartbeat).toBe(1.25);
        // Only the listener's fighter counts (20 % is above the last-hit threshold); local versus has no listener.
        expect(run.step({ hp: [FULL, 200] })).toMatchObject({ lowpassHz: null, heartbeat: 0 });
        const local = new Run({ mode: 'versus', listener: null });
        local.toFight();
        expect(local.step({ hp: [200, 200] })).toMatchObject({ lowpassHz: null, heartbeat: 0 });
    });

    it('filters and dips the bed while paused, keeping the lower low-pass with low health', () => {
        const run = new Run();
        run.toFight();
        // AUDIO_SPEC §9 pause: music −8 dB under a 900 Hz low-pass, ambience −10 dB.
        expect(run.step({ paused: true })).toMatchObject({ lowpassHz: 900, sceneDuckDb: -8, ambienceDuckDb: -10 });
        expect(run.step({ hp: [200, FULL] })).toMatchObject({ lowpassHz: 900, sceneDuckDb: -8 });
        expect(run.step({ paused: false })).toMatchObject({ lowpassHz: 1200, sceneDuckDb: 0 });
    });
});

describe('story bosses', () => {
    const guardian = { id: 'enc-83', kind: 'guardian' as const, form: null, formStartedAt: null, transforming: false };
    const chain = (id: string, form: BossForm | null = null, transforming = false) =>
        ({ id, kind: 'chain' as const, form, formStartedAt: form ? 0 : null, transforming });
    const KO = (winner: 0 | 1 | 2) => ({ winner, byTime: false, confirmed: true });

    it('announces a boss card opened from the story map while an earlier card was still open', () => {
        const run = new Run({ mode: 'story', zone: 'yacht', cue: { bed: 'yacht' } });
        expect(run.step({ versusOpen: true }).state).toBe('versus');
        run.step({ paused: true, cue: { storyOpen: true } });          // the map opens over the paused card
        expect(run.last.state).toBe('story_map');
        const intro = run.step({ paused: false, cue: { storyOpen: false }, boss: guardian, versusOpen: true });
        expect(intro.state).toBe('boss_intro');
        expect(ids(intro.cues)).toContain('mus_stinger_boss_intro');
    });

    it("guardian: boss intro at the versus card, zone layer from FIGHT!, boss layer below 40% rival health", () => {
        const run = new Run({ mode: 'story', zone: 'yacht', cue: { bed: 'yacht' }, boss: guardian });
        const intro = run.step({ versusOpen: true });
        expect(intro.state).toBe('boss_intro');
        expect(ids(intro.cues)).toEqual(['mus_stinger_boss_intro', 'sfx_boss_intro_roar']);
        expect(intro.sceneDuckDb).toBe(-18);
        expect(intro.scopes).toEqual(expect.arrayContaining(['boss', 'zone:yacht']));
        run.run(1, { versusOpen: false, countdown: '3' });
        expect(run.last.state).toBe('boss_intro');   // the sting has not ended
        const p1 = run.run(1.5);
        expect(p1).toEqual([]);
        expect(run.last).toMatchObject({ state: 'boss_p1', layer: 'mus_layer_yacht', sceneDuckDb: 0 });
        run.run(1, { countdown: null, phase: 'fight', hp: [FULL, 410] });
        expect(run.last.state).toBe('boss_p1');
        const p2 = run.step({ hp: [FULL, 390] });
        expect(p2.state).toBe('boss_p2');
        expect(p2.cues).toEqual([{ id: 'sfx_boss_phase_riser' }, { id: 'sfx_boss_transform_hit', delay: 2.4 }]);
        expect(p2.layer).toBe('mus_layer_boss');
        expect(run.run(1, { hp: [FULL, 500] })).toEqual([]);
        expect(run.last.state).toBe('boss_p2');
        run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0] });
        expect(run.last.state).toBe('ko');
        run.run(1.5);
        // A guardian beaten in front of the yacht crowd gets a cheer with the victory stinger (§5).
        // (The perfect stinger from KO + 1.3 s is still playing, so both wait for it.)
        const won = run.step({ phase: 'result', cue: { fightOver: true } }).cues;
        expect(ids(won)).toEqual(['mus_stinger_victory_yacht', 'sfx_crowd_cheer']);
        expect(won[1].delay).toBeCloseTo(won[0].delay! + 0.2, 3);
    });

    it('releases the boss-intro dip on the bar when the fight starts', () => {
        const run = new Run({ boss: guardian });
        run.step({ versusOpen: true });
        run.run(3, {});
        const d = run.step({ versusOpen: false, countdown: '3' });
        expect(d.ducks).toEqual([{ node: 'scene', db: -18, attack: 0, hold: 0, release: 'bar' }]);
    });

    /** A fighter bout of a chain: versus (with or without intro), fight, KO with the reveal in the same frame. */
    function bout(run: Run, boss: ReturnType<typeof chain>) {
        const lead = run.toFight({ boss, ko: null, phase: 'intro', hp: [FULL, FULL] });
        expect(run.last).toMatchObject({ state: 'boss_p1', layer: zoneLayer(run.s.zone!) });
        const ko = run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0], boss: { ...boss, transforming: true } });
        return { lead, ko };
    }
    /** The transform clip ends and the form fight starts. */
    function form(run: Run, id: string, f: BossForm) {
        const during = run.run(2, {});
        expect(run.last.state).toBe('boss_p2');
        const end = run.step({ boss: chain(id, f), ko: null, phase: 'fight', hp: [FULL, FULL] });
        return { during, end };
    }

    it('art: Artdude and Artchick bouts on the zone layer, then MEGA ARTCHICK on the boss layer', () => {
        const run = new Run({ mode: 'story', zone: 'hatchery', cue: { bed: 'hatchery' } });
        run.step({ cue: { storyOpen: true } });
        run.step({ cue: { storyOpen: false } });
        // Artdude: intro, zone layer, won without a transform.
        const first = run.toFight({ boss: chain('enc-246') });
        expect(ids(first)).toEqual(['mus_stinger_boss_intro', 'sfx_boss_intro_roar']);
        expect(run.last.layer).toBe('mus_layer_hatchery');
        run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0] });
        run.run(1.5);
        expect(ids(run.step({ phase: 'result', cue: { fightOver: true, storyOpen: true, carryFight: true } }).cues)).toEqual(['mus_stinger_victory_hatchery']);   // no perfect stinger in a chain
        // Artchick: same chain, no second intro; the reveal follows her KO.
        const { lead, ko } = bout(run, chain('enc-246'));
        expect(ids(lead)).toEqual(['mus_stinger_versus']);
        expect(ko.state).toBe('boss_p2');
        expect(ko.cues).toEqual([{ id: 'sfx_ko_slowmo_boom', delay: 0.22 }, { id: 'sfx_crowd_roar_ko', delay: 0.9 }, { id: 'sfx_boss_phase_riser', delay: 0.6 }]);
        expect(ko).toMatchObject({ layer: 'mus_layer_boss', sceneDuckDb: -18 });
        const { during, end } = form(run, 'enc-246', 'art');
        expect(during).toEqual([]);
        expect(ids(end.cues)).toEqual(['sfx_boss_transform_hit']);
        expect(end.ducks).toEqual([{ node: 'scene', db: -18, attack: 0, hold: 0, release: 'bar' }]);
        expect(end).toMatchObject({ state: 'boss_p2', layer: 'mus_layer_boss', sceneDuckDb: 0 });
        expect(end.scopes).toEqual(expect.arrayContaining(['boss', 'boss:art', 'boss:giant']));
        // MEGA ARTCHICK defeated (after a real fight, so no earlier stinger is still queued): explosion and the boss stinger, no result stinger.
        expect(run.run(10)).toEqual([]);
        const down = run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0] });
        expect(down.state).toBe('boss_defeated');
        expect(down.cues).toEqual([{ id: 'sfx_boss_defeat_explosion', delay: 0.22 }, { id: 'sfx_crowd_roar_ko', delay: 0.9 }, { id: 'mus_stinger_boss_defeated', delay: 1.2 }]);
        expect(down.layer).toBeNull();
        run.run(1.5);
        expect(run.run(2, { phase: 'result', cue: { fightOver: true, storyOpen: false, carryFight: false } })).toEqual([]);
        expect(run.last).toMatchObject({ state: 'boss_defeated', track: null, ambience: null });
    });

    it('nick and juicy: dragon then juicy mecha, one intro for the gauntlet', () => {
        const run = new Run({ mode: 'story', zone: 'verse', cue: { bed: 'verse' } });
        const nick = bout(run, chain('enc-247'));
        expect(ids(nick.lead)).toEqual(['mus_stinger_boss_intro', 'sfx_boss_intro_roar']);
        expect(ids(form(run, 'enc-247', 'dragon').end.cues)).toEqual(['sfx_boss_transform_hit']);
        expect(run.last.scopes).toEqual(expect.arrayContaining(['boss:dragon']));
        expect(ids(run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0] }).cues)).toContain('mus_stinger_boss_defeated');
        run.run(1.5);
        run.run(1, { phase: 'result', cue: { fightOver: true, storyOpen: true, carryFight: true } });
        const juicy = bout(run, chain('enc-247'));
        expect(ids(juicy.lead)).toEqual(['mus_stinger_versus']);
        expect(ids(juicy.ko.cues)).toContain('sfx_boss_phase_riser');
        expect(juicy.ko.sceneDuckDb).toBe(-18);
        form(run, 'enc-247', 'juicy');
        expect(run.last.scopes).toEqual(expect.arrayContaining(['boss:juicy', 'boss:mecha']));
        const down = run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0] });
        expect(down.state).toBe('boss_defeated');
        expect(ids(down.cues)).toEqual(['sfx_boss_defeat_explosion', 'sfx_crowd_roar_ko', 'mus_stinger_boss_defeated']);
    });

    it('morelight: giant, a second transform into mecha, then the VMU blackout entry', () => {
        const run = new Run({ mode: 'story', zone: 'verse', cue: { bed: 'verse' } });
        bout(run, chain('enc-248'));
        form(run, 'enc-248', 'giant');
        expect(run.last.scopes).toEqual(expect.arrayContaining(['boss:giant', 'boss:mecha']));
        // Giant KO is a transform, not a defeat: boom, riser, a −12 dB dip, boss layer kept.
        const giantKo = run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0], boss: chain('enc-248', 'giant', true) });
        expect(giantKo.state).toBe('boss_p2');
        expect(ids(giantKo.cues)).toEqual(['sfx_ko_slowmo_boom', 'sfx_crowd_roar_ko', 'sfx_boss_phase_riser']);
        expect(giantKo).toMatchObject({ sceneDuckDb: -12, layer: 'mus_layer_boss' });
        const mecha = form(run, 'enc-248', 'mecha');
        expect(mecha.end.ducks).toEqual([{ node: 'scene', db: -12, attack: 0, hold: 0, release: 'bar' }]);
        // Mecha defeated, then the blackout into VMU.
        expect(run.step({ ko: KO(0), phase: 'outro', hp: [FULL, 0] }).state).toBe('boss_defeated');
        run.run(1.5);
        const blackout = run.step({ boss: chain('enc-248', 'mecha', true) });
        expect(blackout.state).toBe('boss_p2');
        expect(ids(blackout.cues)).toEqual(['mus_stinger_boss_intro', 'sfx_boss_intro_roar']);
        expect(blackout).toMatchObject({ sceneDuckDb: -18, ambience: null, layer: 'mus_layer_boss' });
        expect(run.run(1.4)).toEqual([]);
        const vmu = run.step({ boss: chain('enc-248', 'vmu'), ko: null, phase: 'fight', hp: [FULL, FULL] });
        expect(vmu.cues).toEqual([]);   // no transform hit after the blackout
        expect(vmu.ducks).toEqual([{ node: 'scene', db: -18, attack: 0, hold: 0, release: 'bar' }]);
        expect(vmu.ambience?.bed).toBe('amb_verse');
        expect(run.step({ hp: [100, FULL] })).toMatchObject({ lowpassHz: 1200, layer: 'mus_layer_boss' });
        const end = run.step({ ko: KO(0), phase: 'outro', hp: [100, 0] });
        expect(end.state).toBe('boss_defeated');
        expect(end.cues[0]).toEqual({ id: 'sfx_boss_defeat_explosion', delay: 0.30 });
    });

    it('a lost boss form is a normal KO and defeat', () => {
        const run = new Run({ mode: 'story', zone: 'verse', cue: { bed: 'verse' } });
        bout(run, chain('enc-247'));
        form(run, 'enc-247', 'dragon');
        const ko = run.step({ ko: KO(1), phase: 'outro', hp: [0, FULL] });
        expect(ko.state).toBe('ko');
        expect(ids(ko.cues)).toEqual(['sfx_ko_slowmo_boom', 'sfx_crowd_roar_ko']);
        run.run(1.5);
        expect(ids(run.step({ phase: 'result', cue: { fightOver: true } }).cues)).toEqual(['mus_stinger_defeat']);
    });
});

describe('reset', () => {
    it('forgets the fight and fires the edges again', () => {
        const run = new Run();
        run.toFight();
        run.director.reset();
        expect(ids(run.step({ versusOpen: true }).cues)).toEqual(['mus_stinger_versus']);
    });
});

// ---------------------------------------------------------------------------------------------------------------
// Intensity around the existing tracks: stinger and riser ducks, last-hit tension, robustness, steady-state reuse.

const KO_ = (winner: 0 | 1 | 2, byTime = false) => ({ winner, byTime, confirmed: true });
const bestOf3 = (round: number, wins: [number, number], complete = false) => ({ rounds: true, round, wins, draws: 0, complete, remaining: 99 });
const guardianBoss = { id: 'enc-83', kind: 'guardian' as const, form: null, formStartedAt: null, transforming: false };
const chainBoss = (id: string, form: BossForm | null = null, transforming = false) => ({ id, kind: 'chain' as const, form, formStartedAt: form ? 0 : null, transforming });

/**
 * Every music stinger the director fired had its duck: when it started over a playing bed, either the sustained
 * level already held the bed at or below the stinger's depth, or a scene one-shot at that depth landed within its
 * attack of the start and held to the stinger's end.
 */
function expectStingersDucked(run: Run): number {
    let checked = 0;
    for (const f of run.frames) for (const c of f.d.cues) {
        if (!c.id.startsWith('mus_stinger_')) continue;
        const spec = STINGER_DUCKS[c.id as StingerId];
        expect(spec, c.id).toBeDefined();
        const start = f.t + (c.delay ?? 0);
        const at = run.frames.find(g => g.t >= start - 1e-9);
        if (!at || at.d.track === null) continue;
        checked++;
        if (at.d.sceneDuckDb <= spec.db) continue;
        const shot = run.frames.some(g => g.t >= start - spec.attack - FRAME - 1e-9 && g.t <= start + FRAME + 1e-9 && g.d.ducks.some(d =>
            d.node === 'scene' && d.db <= spec.db && (spec.release === 'bar' || g.t + d.attack + d.hold >= start + spec.hold - 0.02)));
        expect(shot, `${c.id} at ${start.toFixed(2)} s`).toBe(true);
    }
    return checked;
}

describe('stinger and riser ducks', () => {
    it('gives every stinger in the catalog a duck: −8 dB, 50 ms, held for the stinger, 500 ms (AUDIO_SPEC §9)', () => {
        const stingers = SOUND_IDS.filter(id => id.startsWith('mus_stinger_'));
        expect(Object.keys(STINGER_DUCKS).sort()).toEqual([...stingers].sort());
        expect(STINGER_DUCK).toEqual({ db: -8, attack: 0.05, release: 0.5 });
        for (const id of stingers) {
            const spec: DuckSpec = STINGER_DUCKS[id as StingerId];
            expect(spec.db, id).toBeLessThan(0);
            expect(spec.attack, id).toBeGreaterThan(0);
            if (id === 'mus_stinger_boss_intro') expect(spec).toEqual({ db: -18, attack: 0.08, hold: 2.4, release: 'bar' });
            else {
                expect(spec.hold, id).toBe(stingerSeconds(id));
                expect(spec.release, id).toBe(0.5);
                expect(spec.db, id).toBe(id === 'mus_stinger_boss_defeated' ? KO_TIMELINE.outroDuckDb : -8);
            }
        }
        expect(RISER_DUCK).toEqual({ db: -12, attack: 0.08, hold: 2.4, release: 'bar' });
        expect(TRANSFORM_DUCK).toEqual({ first: -18, second: -12, vmuEntry: -18, release: 'bar' });
        expect(Object.isFrozen(STINGER_DUCKS) && Object.isFrozen(RISER_DUCK)).toBe(true);
    });

    it('ducks the bed under the final-round stinger in the middle of a fight', () => {
        const run = new Run();
        run.toFight();
        const d = run.step({ hp: [FULL, 340] });
        expect(ids(d.cues)).toEqual(['mus_stinger_final_round']);
        expect(d.ducks).toEqual([{ node: 'scene', db: -8, attack: 0.05, hold: 2.95, release: 0.5 }]);
        expect(d.sceneDuckDb).toBe(0);
        expect(expectStingersDucked(run)).toBe(2);
    });

    it('sends a delayed stinger\'s duck when it starts, not when it is queued', () => {
        const run = new Run({ match: bestOf3(3, [1, 1]) });
        const cues = run.toFight();
        const final = cues.find(c => c.id === 'mus_stinger_final_round')!;
        const queued = run.frames.find(f => f.d.cues.includes(final))!;
        const start = queued.t + final.delay!;
        expect(queued.d.ducks).toEqual([]);
        const ducked = run.frames.filter(f => f.d.ducks.length && f.t > queued.t);
        expect(ducked).toHaveLength(1);
        expect(ducked[0].t).toBeGreaterThanOrEqual(start - 0.05 - 1e-9);
        expect(ducked[0].t).toBeLessThan(start - 0.05 + FRAME);
        expect(ducked[0].d.ducks[0]).toMatchObject({ node: 'scene', db: -8, attack: 0.05, release: 0.5 });
        expect(expectStingersDucked(run)).toBe(2);
    });

    it('holds every stinger under its duck across versus, rounds, KO, perfect, time-up, results, carry and bosses', () => {
        let checked = 0;
        // Single round: versus, final round, perfect KO, result.
        const single = new Run({ zone: 'bar', cue: { bed: 'bar' } });
        single.toFight();
        single.run(0.5, { hp: [FULL, 300] });
        single.step({ ko: KO_(0), phase: 'outro', hp: [FULL, 0] });
        single.run(1.5);
        single.run(6, { phase: 'result', cue: { fightOver: true } });
        checked += expectStingersDucked(single);
        // Best of 3: round win, the next versus, a time-up, defeat.
        const bo3 = new Run({ match: bestOf3(1, [0, 0]) });
        bo3.toFight();
        bo3.step({ ko: KO_(0), phase: 'outro', match: bestOf3(1, [1, 0]), hp: [600, 0] });
        bo3.run(2);
        bo3.toFight({ ko: null, phase: 'intro', match: bestOf3(2, [1, 0]), hp: [FULL, FULL] });
        bo3.step({ ko: KO_(1, true), phase: 'outro', match: bestOf3(2, [1, 1]), hp: [400, 500] });
        bo3.run(2);
        bo3.toFight({ ko: null, phase: 'intro', match: bestOf3(3, [1, 1]), hp: [FULL, FULL] });
        bo3.step({ ko: KO_(1), phase: 'outro', match: bestOf3(3, [1, 2], true), hp: [0, 500] });
        bo3.run(1.5);
        bo3.run(6, { phase: 'result', cue: { fightOver: true } });
        checked += expectStingersDucked(bo3);
        // Story carry: the result stinger over the carried bed.
        const carry = new Run({ mode: 'story' });
        carry.toFight();
        carry.step({ ko: KO_(0), phase: 'outro', hp: [500, 0] });
        carry.run(1.5);
        carry.run(6, { phase: 'result', cue: { fightOver: true, storyOpen: true, carryFight: true } });
        checked += expectStingersDucked(carry);
        // Guardian (riser, phase 2) and a chain (transforms, boss defeated, VMU blackout entry).
        const guardian = new Run({ mode: 'story', zone: 'yacht', cue: { bed: 'yacht' }, boss: guardianBoss });
        guardian.toFight();
        guardian.run(1, { phase: 'fight', hp: [FULL, 300] });
        guardian.step({ ko: KO_(0), phase: 'outro', hp: [FULL, 0] });
        guardian.run(1.5);
        guardian.run(6, { phase: 'result', cue: { fightOver: true } });
        checked += expectStingersDucked(guardian);
        const chain = new Run({ mode: 'story', zone: 'verse', cue: { bed: 'verse' } });
        chain.toFight({ boss: chainBoss('enc-248') });
        chain.step({ ko: KO_(0), phase: 'outro', hp: [FULL, 0], boss: chainBoss('enc-248', null, true) });
        chain.run(2);
        chain.run(3, { boss: chainBoss('enc-248', 'mecha'), ko: null, phase: 'fight', hp: [FULL, FULL] });
        chain.step({ ko: KO_(0), phase: 'outro', hp: [FULL, 0] });
        chain.run(1.5);
        chain.run(1.5, { boss: chainBoss('enc-248', 'mecha', true) });
        chain.run(3, { boss: chainBoss('enc-248', 'vmu'), ko: null, phase: 'fight', hp: [FULL, FULL] });
        checked += expectStingersDucked(chain);
        expect(checked).toBeGreaterThanOrEqual(12);
    });

    it('ducks the bed under a guardian\'s phase riser until the transform hit, released on the bar', () => {
        const run = new Run({ mode: 'story', zone: 'yacht', cue: { bed: 'yacht' }, boss: guardianBoss });
        run.toFight();
        run.run(1, { phase: 'fight', hp: [FULL, 410] });
        const p2 = run.step({ hp: [FULL, 390] });
        expect(ids(p2.cues)).toEqual(['sfx_boss_phase_riser', 'sfx_boss_transform_hit']);
        expect(p2.ducks).toEqual([{ node: 'scene', db: -12, attack: 0.08, hold: 2.32, release: 'bar' }]);
        expect(p2.layer).toBe('mus_layer_boss');   // the engine starts it on the next bar
    });

    it('releases every chain transform on the bar', () => {
        const run = new Run({ mode: 'story', zone: 'verse', cue: { bed: 'verse' } });
        run.toFight({ boss: chainBoss('enc-247') });
        run.step({ ko: KO_(0), phase: 'outro', hp: [FULL, 0], boss: chainBoss('enc-247', null, true) });
        expect(run.last.sceneDuckDb).toBe(TRANSFORM_DUCK.first);
        run.run(2);
        const end = run.step({ boss: chainBoss('enc-247', 'dragon'), ko: null, phase: 'fight', hp: [FULL, FULL] });
        expect(end.ducks).toEqual([{ node: 'scene', db: -18, attack: 0, hold: 0, release: 'bar' }]);
    });
});

describe('last-hit tension', () => {
    it('dips the bed and runs the heartbeat when the deciding blow is one heavy hit away, with hysteresis', () => {
        expect([LAST_HIT_AT, LAST_HIT_EXIT, LAST_HIT_DUCK_DB, LAST_HIT_HEARTBEAT]).toEqual([0.12, 0.16, -4, 1.25]);
        const run = new Run();
        run.toFight();
        expect(run.step({ hp: [FULL, 130] })).toMatchObject({ tension: null, heartbeat: 0 });
        const tense = run.step({ hp: [FULL, 120] });
        // The listener is healthy: no low-pass, but the heartbeat and the dip are for everyone.
        expect(tense).toMatchObject({ tension: 'last_hit', sceneDuckDb: -4, heartbeat: 1.25, lowpassHz: null, layer: 'mus_layer_city' });
        expect(run.director.tension).toBe('last_hit');
        expect(run.step({ hp: [FULL, 150] }).tension).toBe('last_hit');
        expect(run.step({ hp: [FULL, 160] })).toMatchObject({ tension: null, sceneDuckDb: 0, heartbeat: 0 });
        // The listener in danger: low-pass and the heartbeat at its top rate.
        expect(run.step({ hp: [100, FULL] })).toMatchObject({ tension: 'last_hit', lowpassHz: 1200, heartbeat: 1.25, sceneDuckDb: -4 });
        // Paused: the deeper pause dip wins.
        expect(run.step({ paused: true }).sceneDuckDb).toBe(-8);
        run.step({ paused: false });
        // The K.O. frame: near-silence (−30 dB in 10 ms) before the boom; the tension ends.
        const ko = run.step({ ko: KO_(1), phase: 'outro', hp: [0, FULL] });
        expect(ko).toMatchObject({ tension: null, heartbeat: 0, sceneDuckDb: KO_TIMELINE.outroDuckDb });
        expect(ko.ducks[0]).toEqual({ node: 'scene', db: -30, attack: 0.01, hold: 0.22, release: 0.3 });
        expect(ko.cues[0]).toEqual({ id: 'sfx_ko_slowmo_boom', delay: 0.22 });
    });

    it('counts only a blow that decides the match in best-of-3', () => {
        expect(koDecides(snapshot({ match: bestOf3(1, [0, 0]) }), 1)).toBe(false);
        expect(koDecides(snapshot({ match: bestOf3(2, [1, 0]) }), 1)).toBe(true);
        expect(koDecides(snapshot({ match: bestOf3(2, [1, 0]) }), 0)).toBe(false);
        expect(koDecides(snapshot({ match: null }), 0)).toBe(true);
        const first = new Run({ match: bestOf3(1, [0, 0]) });
        first.toFight();
        expect(first.step({ hp: [50, 50] }).tension).toBeNull();
        const point = new Run({ match: bestOf3(2, [1, 0]) });
        point.toFight();
        expect(point.step({ hp: [50, FULL] }).tension).toBeNull();      // the listener's K.O. only levels the match
        expect(point.step({ hp: [FULL, 50] }).tension).toBe('last_hit'); // the rival's K.O. ends it
        const final = new Run({ match: bestOf3(3, [1, 1]) });
        final.toFight();
        expect(final.step({ hp: [50, FULL] }).tension).toBe('last_hit');
    });

    it('stays off in practice modes, between fights and during a boss transform', () => {
        for (const mode of ['dummy', 'guard', 'tutorial'] as const) {
            const run = new Run({ mode });
            run.toFight();
            expect(run.step({ hp: [FULL, 10] }).tension, mode).toBeNull();
        }
        const versus = new Run();
        expect(versus.step({ versusOpen: true, hp: [10, 10] }).tension).toBeNull();
        const chain = new Run({ mode: 'story', zone: 'verse', cue: { bed: 'verse' } });
        chain.toFight({ boss: chainBoss('enc-247') });
        expect(chain.step({ hp: [FULL, 100] }).tension).toBe('last_hit');
        const reveal = chain.step({ ko: KO_(0), phase: 'outro', hp: [FULL, 0], boss: chainBoss('enc-247', null, true) });
        expect(reveal).toMatchObject({ state: 'boss_p2', tension: null, heartbeat: 0, sceneDuckDb: -18 });
        expect(chain.run(1).length).toBeGreaterThanOrEqual(0);
        expect(chain.last.tension).toBeNull();
    });
});

describe('robustness', () => {
    it('reads health defensively', () => {
        expect(hpShare({ hp: [NaN, 500], maxHp: [1000, 1000] }, 0)).toBe(1);
        expect(hpShare({ hp: [500, 500], maxHp: [0, 1000] }, 0)).toBe(1);
        expect(hpShare({ hp: [-5, 500], maxHp: [1000, 1000] }, 0)).toBe(0);
        expect(hpShare({ hp: [2000, 500], maxHp: [1000, 1000] }, 0)).toBe(1);
        expect(hpShare({} as AudioSnapshot, 1)).toBe(1);
    });

    it('never throws on odd snapshots, and keeps the track and bed of any well-formed cue', () => {
        const odd: Patch[] = [
            { hp: [NaN, NaN] }, { maxHp: [0, 0] }, { hp: undefined as never, maxHp: undefined as never },
            { boss: null }, { boss: { id: 'x', kind: 'chain', form: 'moon' as BossForm, formStartedAt: null, transforming: true } },
            { boss: { id: undefined as never, kind: 'guardian', form: null, formStartedAt: null, transforming: false }, versusOpen: true },
            { ko: { winner: 7 as 0, byTime: false, confirmed: true } }, { ko: null, listener: 5 as 0 },
            { zone: 'moon' as never, weather: 'acid' as never }, { match: { rounds: true } as never }, { match: { wins: null } as never },
            { now: NaN }, { countdown: 'GO' as never, phase: 'warp' as never }, { mode: 'online', ko: { winner: 1, byTime: false, confirmed: false } },
        ];
        const director = new MusicDirector();
        let t = 0;
        for (let pass = 0; pass < 3; pass++) for (const patch of odd) {
            const { cue, ...rest } = patch;
            const s = { ...snapshot({ phase: 'fight' }), ...rest, cue: { ...snapshot().cue, ...cue } } as AudioSnapshot;
            if (!('now' in rest)) s.now = (t += pass === 1 ? -0.3 : 0.2);   // the second pass runs the clock backwards
            const d = director.update(s);
            expect({ track: d.track, bed: d.bed }).toEqual(fightMusicCue(s.cue));
            for (const value of [d.sceneDuckDb, d.heartbeat, d.ambienceDuckDb ?? 0]) expect(Number.isFinite(value)).toBe(true);
            for (const c of d.cues) expect(SOUND_IDS as readonly string[], c.id).toContain(c.id);
            for (const c of d.cues) expect(c.delay === undefined || (Number.isFinite(c.delay) && c.delay >= 0)).toBe(true);
            for (const k of d.ducks) expect(Number.isFinite(k.db) && Number.isFinite(k.attack) && Number.isFinite(k.hold)).toBe(true);
            expect(d.layer === null || (SOUND_IDS as readonly string[]).includes(d.layer)).toBe(true);
        }
        // A missing cue is silent rather than a throw.
        expect(director.update({ ...snapshot(), cue: undefined as never })).toMatchObject({ track: null });
        expect(bossFormScopes('moon' as BossForm)).toEqual([]);
    });

    it('rebases its timers when the clock runs backwards', () => {
        const run = new Run({ boss: guardianBoss });
        run.t = 1000;
        run.step({ versusOpen: true });
        run.t = 5;   // the clock jumps back (a new time origin)
        run.run(1, { versusOpen: false, countdown: '3' });
        expect(run.last.state).toBe('boss_intro');
        run.run(1.5);
        expect(run.last.state).toBe('boss_p1');   // the 2.4 s intro dip still ends on time
        const next = new Run();
        next.t = 50; next.toFight();
        next.t = 0;
        const d = next.step({ hp: [FULL, 300] });
        expect(ids(d.cues)).toEqual(['mus_stinger_final_round']);
        expect(d.cues[0].delay ?? 0).toBeLessThanOrEqual(4);   // not delayed by the old clock
    });
});

describe('steady state', () => {
    it('returns the same frozen directive while nothing changes, and keeps scopes and ambience by reference', () => {
        const run = new Run({ zone: 'trenches', cue: { bed: 'trenches' } });
        run.toFight();
        const a = run.step(), b = run.step(), c = run.step();
        expect(b).toBe(a);
        expect(c).toBe(a);
        expect(Object.isFrozen(a) && Object.isFrozen(a.cues) && Object.isFrozen(a.ducks) && Object.isFrozen(a.scopes)).toBe(true);
        expect(a.cues).toEqual([]);
        // A change makes a new directive, but unchanged fields keep their references.
        const low = run.step({ hp: [FULL, 340] });
        expect(low).not.toBe(a);
        expect(low.cues.length).toBe(1);
        expect(low.scopes).toBe(a.scopes);
        expect(low.ambience).toBe(a.ambience);
        // The frame after a cue is a new object with no cues; then it settles again.
        const after = run.step();
        expect(after.cues).toEqual([]);
        expect(run.step()).toBe(after);
        // The feedback hold is stable too.
        const held = run.step({ cue: { feedbackHold: true } });
        expect(run.step()).toBe(held);
        expect(held.scopes).toBe(after.scopes);
    });

    it('art form scopes include the paint-splat flavour and are shared arrays', () => {
        expect(bossFormScopes('art')).toEqual(['boss:art', 'boss:giant', 'projectile:splat']);
        expect(bossFormScopes('vmu')).toEqual(['boss:vmu', 'boss:mecha']);
        expect(bossFormScopes('art')).toBe(bossFormScopes('art'));
    });
});
