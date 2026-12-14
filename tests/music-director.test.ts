import { describe, expect, it } from 'vitest';
import { fightBedForZone, fightMusicCue, type FightBed, type MusicCueInput, type RecordedBed } from '../src/audio';
import type { AudioSnapshot, BedClock, MusicDirective, SoundEvent } from '../src/audioTypes';
import {
    BED_BPM, KO_TIMELINE, MusicDirector, barPosition, bossFormScopes, nextLayerStart, weatherFor,
    zoneAmbience, zoneCrowd, zoneLayer, zoneScope, zoneVictory,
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
    last!: MusicDirective;
    constructor(patch: Patch = {}) { this.s = snapshot(); this.apply(patch); }
    private apply(patch: Patch) {
        const { cue, ...rest } = patch;
        this.s = { ...this.s, ...rest, cue: { ...this.s.cue, ...cue } };
    }
    /** One frame with the patch applied; returns that frame's directive. */
    step(patch: Patch = {}, dt = FRAME): MusicDirective {
        this.t += dt;
        this.apply(patch);
        this.s = { ...this.s, now: this.t };
        this.last = this.director.update(this.s);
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
        expect(first.sceneDuckDb).toBe(-8);
        expect(first.ambience).toEqual({ bed: 'amb_city', crowd: null, weather: null });
        expect(first.scopes).toEqual(expect.arrayContaining(['boot', 'zone:circuit']));
        expect(run.run(3.9)).toEqual([]);
        expect(run.last.sceneDuckDb).toBe(-8);
        expect(run.run(0.2)).toEqual([]);
        expect(run.last.sceneDuckDb).toBe(0);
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
        expect(d.ducks).toEqual([
            { node: 'scene', db: -30, attack: 0.025, hold: 0.30, release: 0.4 },
            { node: 'ambience', db: 4, attack: 0.15, hold: 2, release: 1 },
        ]);
        expect(d).toMatchObject({ layer: null, heartbeat: 0, lowpassHz: null, sceneDuckDb: KO_TIMELINE.outroDuckDb });
        expect(d.ambience?.crowd).toBe('amb_crowd_city');
        expect(run.run(1)).toEqual([]);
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
        expect(d).toMatchObject({ state: 'victory', track: 'fight', sceneDuckDb: -8, layer: null });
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
        expect(run.step({ hp: [300, FULL] })).toMatchObject({ lowpassHz: null, heartbeat: 0 });
        expect(run.step({ hp: [0, FULL] }).heartbeat).toBe(1.25);
        // Only the listener's fighter counts; local versus has no listener.
        expect(run.step({ hp: [FULL, 10] }).heartbeat).toBe(0);
        const local = new Run({ mode: 'versus', listener: null });
        local.toFight();
        expect(local.step({ hp: [10, 10] })).toMatchObject({ lowpassHz: null, heartbeat: 0 });
    });

    it('filters and dips the bed while paused, keeping the lower low-pass with low health', () => {
        const run = new Run();
        run.toFight();
        expect(run.step({ paused: true })).toMatchObject({ lowpassHz: 1800, sceneDuckDb: -6 });
        expect(run.step({ hp: [100, FULL] })).toMatchObject({ lowpassHz: 1200, sceneDuckDb: -6 });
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
        expect(ids(run.step({ phase: 'result', cue: { fightOver: true } }).cues)).toEqual(['mus_stinger_victory_yacht']);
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
