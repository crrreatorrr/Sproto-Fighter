// The engine with a fake Web Audio context: the mixer graph, keyed ducks, voice limits and stealing, the K.O. gate,
// variation, node pooling, unlock and iOS interruptions, hidden tabs, failed files, the API guard, mute, scopes,
// the directive early-out, streamed beds and the audio log. Every file is served and every entry delivered, so the
// results do not depend on which generated files have landed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    BUS_LIMITS, FIGHT_BED_SPECS, GLOBAL_VOICE_LIMIT, HIDE_FADE_SECONDS, KO_GATE, MUTE_RAMP_SECONDS, OUTPUT_LIMIT, REPEAT_GAP_SECONDS, SFX_LIMIT,
    SHOW_FADE_SECONDS, STEAL_FADE_SECONDS, STINGER_DUCK, STREAM_DRIFT_SECONDS, VOICE_DUCK, createAudio, dbToGain, holdsSoundFiles, prefersStreamedBeds, readVolume,
    AUDIO_SETTINGS_KEY, MENU_MUSIC_PATH,
} from '../src/audio';
import type { MusicDirective, SoundId } from '../src/audioTypes';
import type { DeviceHints } from '../src/deviceProfile';
import { SOUND_CATALOG, type SoundCatalogEntry } from '../src/soundCatalog';
import { FakeContext, FakeMediaElement, type FakeCompressor, type FakeGain, type FakeNode, type FakeSource, fetched, flush, installFakes, removeFakes, serve } from './audio-engine-fake';

afterEach(() => { removeFakes(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Every entry delivered, with no fallback, so a dropped sound is silent and a played one is its own clip. */
const DELIVERED = Object.fromEntries(Object.entries(SOUND_CATALOG).map(([id, entry]) => {
    const { planned: _planned, ...rest } = entry;
    return [id, rest];
})) as Record<SoundId, SoundCatalogEntry>;
function catalogWith(over: Partial<Record<SoundId, Partial<SoundCatalogEntry>>>): Record<SoundId, SoundCatalogEntry> {
    const copy = { ...DELIVERED };
    for (const [id, change] of Object.entries(over) as [SoundId, Partial<SoundCatalogEntry>][]) {
        copy[id] = { ...copy[id], legacy: undefined, fallback: undefined, synth: undefined, duck: undefined, ...change };
    }
    return copy;
}
async function engine(options: { catalog?: Record<SoundId, SoundCatalogEntry>; saved?: Record<string, string>; random?: () => number; streamBeds?: boolean; frugal?: boolean } = {}) {
    installFakes();
    serve(() => true);
    const saved = options.saved ?? {};
    const audio = createAudio({ getItem: key => saved[key] ?? null, setItem: (key, value) => { saved[key] = value; } },
        { catalog: options.catalog ?? DELIVERED, random: options.random ?? (() => .5), log: true, streamBeds: options.streamBeds ?? false, frugal: options.frugal ?? false });
    audio.unlock();
    await flush();
    const ctx = FakeContext.last!;
    expect(ctx.state).toBe('running');
    return { audio, ctx, saved };
}
const directive = (over: Partial<MusicDirective>): MusicDirective => ({
    state: 'fight', track: 'fight', bed: 'synth', layer: null, ambience: null, lowpassHz: null, heartbeat: 0, sceneDuckDb: 0, cues: [], ducks: [], scopes: [], ...over,
});
const db = (gain: number) => 20 * Math.log10(Math.max(gain, 1e-9));
const compressor = (ctx: FakeContext, threshold: number) => ctx.nodes.find(node => node.kind === 'compressor' && (node as FakeCompressor).threshold.base === threshold)!;
/** The graph's named nodes, found by shape. */
function graph(ctx: FakeContext) {
    const ceiling = compressor(ctx, OUTPUT_LIMIT.threshold), limiter = compressor(ctx, SFX_LIMIT.threshold);
    const focus = ctx.gains.find(node => node.outputs.includes(ceiling))!;
    const master = ctx.gains.find(node => node.outputs.includes(focus))!;
    const filter = ctx.nodes.find(node => node.kind === 'filter')!;
    const bedDuck = ctx.gains.find(node => node.outputs.includes(filter))!;
    const musicMix = filter.outputs[0] as FakeGain;
    const stingerDuck = ctx.gains.find(node => node !== filter && node.outputs.includes(musicMix) && node !== bedDuck)!;
    return { ceiling, limiter, focus, master, bedDuck, stingerDuck };
}
/** Every route from `node` to the destination. */
function routes(node: FakeNode, path: FakeNode[] = []): FakeNode[][] {
    if (node.kind === 'destination') return [[...path, node]];
    if (path.includes(node)) return [];
    return node.outputs.flatMap(next => routes(next, [...path, node]));
}
const started = (ctx: FakeContext, from: number) => ctx.sources.slice(from).filter(source => source.started && source.buffer?.tag !== 'noise');
const gainOf = (source: FakeSource) => (source.outputs[0] as FakeGain).gain;

describe('mixer graph', () => {
    it('sends every sound, the synth fallbacks included, through the master and the output ceiling, and nothing else to the destination', async () => {
        const { audio, ctx } = await engine({ catalog: catalogWith({ vo_fight: {}, sfx_chip: {} }) });
        const { ceiling, limiter, master } = graph(ctx);
        expect(ctx.nodes.filter(node => node.outputs.includes(ctx.destination))).toEqual([ceiling]);
        ctx.currentTime = 2;
        audio.playId('sfx_chip', { pan: .5 });
        audio.playId('vo_fight');
        audio.playId('ui_cursor');
        audio.play('menuConfirm');
        // Synth fallbacks: a name with no recorded clip.
        audio.play('tech');
        await flush();
        const ends = [...ctx.sources.filter(source => source.started), ...ctx.nodes.filter(node => node.kind === 'osc')];
        expect(ends.length).toBeGreaterThan(4);
        for (const node of ends) {
            const all = routes(node);
            expect(all.length, node.kind).toBeGreaterThan(0);
            for (const route of all) { expect(route).toContain(master); expect(route).toContain(ceiling); }
        }
        // Effects, UI and synth voices also pass the effects limiter.
        for (const node of ctx.nodes.filter(n => n.kind === 'osc')) for (const route of routes(node)) expect(route).toContain(limiter);
    });
});

describe('keyed ducks: the deepest wins', () => {
    it('holds a K.O. near-silence at -30 dB under an announcer line instead of multiplying to -36', async () => {
        const { audio, ctx } = await engine({ catalog: catalogWith({ vo_ko: {} }) });
        const { bedDuck, stingerDuck } = graph(ctx);
        ctx.currentTime = 10;
        audio.direct(directive({ state: 'ko', ducks: [{ node: 'scene', db: -30, attack: .01, hold: 1, release: .3 }] }));
        ctx.currentTime = 10.1;
        audio.playId('vo_ko');
        ctx.currentTime = 10.2;
        expect(db(bedDuck.gain.value)).toBeCloseTo(-30, 1);
        expect(audio.status().duckDb).toMatchObject({ bed: -30, voice: -6, stingerPath: -6 });
        // Stingers skip the scene duck but take the voice duck.
        expect(db(stingerDuck.gain.value)).toBeCloseTo(VOICE_DUCK.db, 1);
        ctx.currentTime = 10.55;
        expect(db(bedDuck.gain.value)).toBeCloseTo(-30, 1);
        // The scene duck released (11.31): the line has ended too (10.6 + 0.3 release).
        ctx.currentTime = 11.5;
        expect(db(bedDuck.gain.value)).toBeCloseTo(0, 2);
        // A shallower request never lifts a deeper one; the deeper one is not overwritten.
        ctx.currentTime = 20;
        audio.direct(directive({ state: 'ko', ducks: [{ node: 'scene', db: -30, attack: .01, hold: 1, release: .3 }] }));
        audio.direct(directive({ state: 'fight', ducks: [{ node: 'scene', db: -6, attack: .01, hold: .1, release: .1 }] }));
        ctx.currentTime = 20.5;
        expect(db(bedDuck.gain.value)).toBeCloseTo(-30, 1);
    });

    it('ducks the beds under a stinger played with playId, outside the director, and never lifts a deeper sustained duck', async () => {
        const { audio, ctx } = await engine();
        const { bedDuck, stingerDuck } = graph(ctx);
        ctx.currentTime = 4;
        expect(audio.playId('mus_stinger_victory')).toBe(true);
        await flush();
        ctx.currentTime = 4.2;
        expect(db(bedDuck.gain.value)).toBeCloseTo(STINGER_DUCK.db, 1);
        expect(db(stingerDuck.gain.value)).toBeCloseTo(0, 2);
        // The fake stinger is 3 s long; it releases over 0.5 s.
        ctx.currentTime = 4 + 3 + STINGER_DUCK.release + .1;
        expect(db(bedDuck.gain.value)).toBeCloseTo(0, 2);
        // A boss intro holds the beds at -18 dB: its stinger leaves them there.
        ctx.currentTime = 20;
        audio.direct(directive({ state: 'boss_intro', sceneDuckDb: -18 }));
        ctx.currentTime = 21;
        audio.playId('mus_stinger_boss_intro');
        await flush();
        ctx.currentTime = 21.5;
        expect(db(bedDuck.gain.value)).toBeCloseTo(-18, 1);
    });
});

describe('voice limits and stealing', () => {
    it('steals its own oldest instance with a 15 ms fade', async () => {
        const { audio, ctx } = await engine({ catalog: catalogWith({ sfx_counter_hit: { maxInstances: 1 } }) });
        ctx.currentTime = 1;
        const from = ctx.sources.length;
        audio.playId('sfx_counter_hit');
        ctx.currentTime = 1.2;
        audio.playId('sfx_counter_hit');
        const [first, second] = started(ctx, from);
        expect(first.stopped).toBeCloseTo(1.2 + STEAL_FADE_SECONDS + .005, 6);
        expect(gainOf(first).at(1.2 + STEAL_FADE_SECONDS)).toBeCloseTo(0, 6);
        expect(gainOf(first).at(1.2)).toBeGreaterThan(.5);
        expect(second.stopped).toBeNull();
    });

    it('fills a bus, then steals the lowest priority (oldest among equals), and drops a sound with nothing to steal without stopping anything', async () => {
        const vo = (priority: number) => ({ priority, maxInstances: 1 });
        const { audio, ctx } = await engine({ catalog: catalogWith({ vo_round_2: vo(60), vo_round_1: vo(50), vo_final_round: vo(50), vo_fight: vo(100), vo_ko: vo(40) }) });
        expect(BUS_LIMITS.voice).toBe(2);
        const from = ctx.sources.length;
        ctx.currentTime = 1; audio.playId('vo_round_2');
        ctx.currentTime = 1.05; audio.playId('vo_round_1');
        ctx.currentTime = 1.1; audio.playId('vo_fight');
        let [round2, round1, fight] = started(ctx, from);
        // The weakest (50) goes, not the oldest (60).
        expect(round1.stopped).not.toBeNull();
        expect(round2.stopped).toBeNull();
        expect(fight.buffer!.tag).toContain('vo_fight');
        // Nothing at or under 40 is playing: the new line is dropped and nothing stops.
        ctx.currentTime = 1.15;
        audio.playId('vo_ko');
        expect(started(ctx, from)).toHaveLength(3);
        expect(round2.stopped).toBeNull();
        expect(fight.stopped).toBeNull();
        // Among equals the oldest goes.
        ctx.currentTime = 3;
        const next = ctx.sources.length;
        audio.playId('vo_round_1'); ctx.currentTime = 3.05; audio.playId('vo_final_round'); ctx.currentTime = 3.1; audio.playId('vo_fight');
        [round1] = started(ctx, next);
        const final = started(ctx, next)[1];
        expect(round1.stopped).not.toBeNull();
        expect(final.stopped).toBeNull();
    });

    it(`keeps ${GLOBAL_VOICE_LIMIT} voices over every bus and steals the weakest anywhere`, async () => {
        const { audio, ctx } = await engine({ catalog: catalogWith({
            sfx_chip: { priority: 10, maxInstances: 40 }, ui_cursor: { priority: 30, maxInstances: 10 },
            vo_round_1: { priority: 100, maxInstances: 1 }, vo_round_2: { priority: 100, maxInstances: 1 },
            ui_back: { priority: 5, maxInstances: 1 }, sfx_combo_tick: { priority: 50, maxInstances: 1 },
        }) });
        ctx.currentTime = 1;
        const from = ctx.sources.length;
        for (let i = 0; i < BUS_LIMITS.sfx; i++) audio.playId('sfx_chip', { delay: .001 * (i + 1) });
        for (let i = 0; i < BUS_LIMITS.ui; i++) audio.playId('ui_cursor', { delay: .001 * (i + 1) });
        audio.playId('vo_round_1'); audio.playId('vo_round_2');
        expect(BUS_LIMITS.sfx + BUS_LIMITS.ui + 2).toBe(GLOBAL_VOICE_LIMIT);
        expect(audio.status().voices).toBe(GLOBAL_VOICE_LIMIT);
        const chips = started(ctx, from).filter(source => source.buffer!.tag.includes('sfx_chip'));
        // A full sfx bus: a combo tick (50) steals the oldest chip (10).
        audio.playId('sfx_combo_tick');
        expect(chips[0].stopped).not.toBeNull();
        expect(audio.status().voices).toBe(GLOBAL_VOICE_LIMIT);
        // The ui bus is full too, and a ui sound under every playing priority is dropped: nothing more stops.
        const stoppedBefore = ctx.sources.filter(source => source.stopped !== null).length;
        audio.playId('ui_back');
        expect(ctx.sources.filter(source => source.stopped !== null).length).toBe(stoppedBefore);
        expect(audio.status().voices).toBe(GLOBAL_VOICE_LIMIT);
        // A stinger on the empty music bus still meets the global cap: the weakest anywhere (a chip) gives way.
        audio.playId('mus_stinger_versus');
        await flush();
        expect(chips[1].stopped).not.toBeNull();
        expect(audio.status().voices).toBe(GLOBAL_VOICE_LIMIT);
    });

    it(`drops effects under priority ${KO_GATE.priority} for ${KO_GATE.seconds * 1000} ms after the K.O. impact, and after a near-silence duck`, async () => {
        const { audio, ctx } = await engine();
        ctx.currentTime = 5;
        expect(audio.playId('sfx_ko_impact')).toBe(true);
        ctx.currentTime = 5.1;
        expect(audio.playId('sfx_meter_pip')).toBe(false);           // 45
        expect(audio.playId('sfx_assist_enter')).toBe(true);         // 60
        ctx.currentTime = 5 + KO_GATE.seconds + .01;
        expect(audio.playId('sfx_meter_pip')).toBe(true);
        // The director's -30 dB near-silence opens the same gate.
        ctx.currentTime = 9;
        audio.direct(directive({ state: 'ko', ducks: [{ node: 'scene', db: -30, attack: .025, hold: .275, release: .4 }] }));
        ctx.currentTime = 9.2;
        expect(audio.playId('sfx_chip')).toBe(false);                // 55
        ctx.currentTime = 9.4;
        expect(audio.playId('sfx_chip')).toBe(true);
    });

    it(`treats the same sound twice inside ${REPEAT_GAP_SECONDS * 1000} ms as one`, async () => {
        const { audio, ctx } = await engine();
        ctx.currentTime = 2;
        expect(audio.playId('sfx_chip')).toBe(true);
        ctx.currentTime += REPEAT_GAP_SECONDS - .005;
        expect(audio.playId('sfx_chip')).toBe(false);
        ctx.currentTime += .01;
        expect(audio.playId('sfx_chip')).toBe(true);
    });
});

describe('variation', () => {
    it('round-robins variants with no immediate repeat and applies the catalog pitch and gain jitter', async () => {
        let n = 0;
        const sequence = [0, .99, .3, .7, .1, .9, .5, .2];
        const { audio, ctx } = await engine({ random: () => sequence[n++ % sequence.length] });
        const tags: string[] = [];
        const entry = DELIVERED.sfx_impact_light;
        for (let i = 0; i < 40; i++) {
            ctx.currentTime += .1;
            const from = ctx.sources.length;
            audio.playId('sfx_impact_light');
            const [source] = started(ctx, from);
            tags.push(source.buffer!.tag);
            expect(Math.abs(source.playbackRate.value - 1)).toBeLessThanOrEqual(entry.pitchJitter + 1e-9);
            const level = db(gainOf(source).value) - entry.gainDb;
            expect(Math.abs(level)).toBeLessThanOrEqual(1.5 + 1e-6);
        }
        for (let i = 1; i < tags.length; i++) expect(tags[i]).not.toBe(tags[i - 1]);
        expect(new Set(tags).size).toBe(entry.files.length);
    });
});

describe('node pooling', () => {
    it('reuses gains and panners: hundreds of plays build only a handful', async () => {
        const { audio, ctx } = await engine();
        const gains = ctx.gains.length, panners = ctx.panners.length;
        for (let i = 0; i < 300; i++) {
            ctx.currentTime += .1;
            audio.playId('sfx_impact_light', { pan: i % 2 ? .5 : -.5 });
            audio.playId('sfx_chip');
            audio.play('hitLight', { pan: .3 });
        }
        expect(ctx.sources.filter(source => source.started).length).toBeGreaterThan(600);
        expect(ctx.gains.length - gains).toBeLessThanOrEqual(24);
        expect(ctx.panners.length - panners).toBeLessThanOrEqual(12);
        expect(audio.status().chainsCreated).toBeLessThanOrEqual(36);
    });
});

describe('unlock and context state', () => {
    it('is idempotent and cheap once running, and resumes from iOS \'interrupted\' on its own or on the next gesture', async () => {
        const { audio, ctx } = await engine();
        const calls = ctx.resumeCalls;
        for (let i = 0; i < 100; i++) expect(audio.unlock()).toBe(true);
        expect(ctx.resumeCalls).toBe(calls);
        // An interruption while visible: the engine tries at once.
        ctx.setState('interrupted');
        expect(ctx.resumeCalls).toBe(calls + 1);
        expect(ctx.state).toBe('running');
        // Still interrupted (the call goes on): the next gesture resumes from 'interrupted', not only 'suspended'.
        ctx.resume = () => { ctx.resumeCalls++; return new Promise(() => undefined); };
        ctx.setState('interrupted');
        expect(audio.unlock()).toBe(false);
        expect(ctx.resumeCalls).toBe(calls + 3);
    });

    it('runs silent, without throwing, when the context cannot be created, and tries again on the next gesture', async () => {
        installFakes();
        serve(() => true);
        FakeContext.last = null;
        // Both constructions fail: with the 48 kHz option and without it.
        FakeContext.failNext = 2;
        const audio = createAudio(null, { catalog: DELIVERED, streamBeds: false });
        expect(audio.unlock()).toBe(false);
        expect(audio.playId('sfx_chip')).toBe(false);
        expect(() => { audio.play('hitHeavy'); audio.direct(directive({})); audio.setHidden(true); audio.setHidden(false); }).not.toThrow();
        expect(audio.status().context).toBe('none');
        expect(audio.unlock()).toBe(true);
        expect(FakeContext.last!.state).toBe('running');
    });

    it('fades out for 50 ms before suspending a hidden tab, and fades in for 150 ms on return', async () => {
        const { audio, ctx } = await engine();
        const { focus } = graph(ctx);
        ctx.currentTime = 3;
        audio.setHidden(true);
        expect(ctx.state).toBe('running');
        expect(focus.gain.at(3 + HIDE_FADE_SECONDS)).toBeCloseTo(0, 6);
        await new Promise(resolve => setTimeout(resolve, 100));
        expect(ctx.state).toBe('suspended');
        ctx.currentTime = 10;
        audio.setHidden(false);
        await flush();
        expect(ctx.state).toBe('running');
        expect(focus.gain.at(10)).toBeCloseTo(0, 6);
        expect(focus.gain.at(10 + SHOW_FADE_SECONDS / 2)).toBeCloseTo(.5, 3);
        expect(focus.gain.at(10 + SHOW_FADE_SECONDS)).toBeCloseTo(1, 6);
        // A quick hide and show before the suspend: the context never stops and the output comes straight back.
        ctx.currentTime = 20;
        audio.setHidden(true);
        ctx.currentTime = 20.02;
        audio.setHidden(false);
        await new Promise(resolve => setTimeout(resolve, 100));
        expect(ctx.state).toBe('running');
        expect(focus.gain.at(20.02 + SHOW_FADE_SECONDS)).toBeCloseTo(1, 6);
    });
});

describe('failed files', () => {
    it('asks for a missing file once, even as its scope comes and goes, and plays the fallback', async () => {
        const { audio, ctx } = await engine({ catalog: catalogWith({ sfx_counter_hit: { scope: 'zone:bar', fallback: 'sfx_chip' } }) });
        serve(path => !path.includes('sfx_counter_hit'));
        audio.requireScopes(['zone:bar']);
        await flush();
        audio.requireScopes([]);
        await flush();
        audio.requireScopes(['zone:bar']);
        await flush();
        expect(fetched.filter(path => path.includes('sfx_counter_hit'))).toHaveLength(1);
        ctx.currentTime = 2;
        const from = ctx.sources.length;
        expect(audio.playId('sfx_counter_hit')).toBe(true);
        expect(started(ctx, from)[0].buffer!.tag).toContain('sfx_chip');
        expect(audio.status().clipsFailed).toBeGreaterThanOrEqual(1);
    });

    it('fetches a file again after a network error only when its scope returns, and never re-decodes a bad file', async () => {
        const { audio, ctx } = await engine({ catalog: catalogWith({ sfx_counter_hit: { scope: 'zone:bar' }, sfx_combo_tick: { scope: 'zone:bar' } }) });
        const realFetch = globalThis.fetch;
        let failNetwork = true;
        (globalThis as Record<string, unknown>).fetch = (url: string) =>
            failNetwork && url.includes('sfx_counter_hit') ? (fetched.push(url), Promise.reject(new Error('offline'))) : realFetch(url);
        FakeContext.undecodable.add('audio/sfx/fx/sfx_combo_tick.mp3');
        audio.requireScopes(['zone:bar']);
        await flush();
        audio.requireScopes([]); await flush();
        // Nothing retried while the scope was away; the second entry fetches it again, once.
        expect(fetched.filter(path => path.includes('sfx_counter_hit')).length).toBe(1);
        failNetwork = false;
        audio.requireScopes(['zone:bar']); await flush();
        expect(fetched.filter(path => path.includes('sfx_counter_hit')).length).toBe(2);
        // The file that would not decode is never fetched or decoded again.
        audio.requireScopes([]); await flush();
        audio.requireScopes(['zone:bar']); await flush();
        expect(fetched.filter(path => path.includes('sfx_combo_tick'))).toHaveLength(1);
        expect(ctx.decoded.filter(tag => tag.includes('sfx_combo_tick'))).toHaveLength(1);
        ctx.currentTime = 2;
        expect(audio.playId('sfx_counter_hit')).toBe(true);
    });
});

describe('API guard', () => {
    it('never throws to the caller: it logs once per method and answers with a safe default', async () => {
        const { audio, ctx } = await engine();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        ctx.createBufferSource = () => { throw new Error('device lost'); };
        ctx.currentTime = 2;
        expect(audio.playId('sfx_chip')).toBe(false);
        ctx.currentTime = 3;
        expect(audio.playId('sfx_combo_tick')).toBe(false);
        expect(() => audio.play('hitHeavy')).not.toThrow();
        expect(warn.mock.calls.filter(call => String(call[0]).includes('playId'))).toHaveLength(1);
        expect(audio.status().context).toBe('running');
    });
});

describe('mute', () => {
    it('ramps the master to silence over 30 ms and back, keeps the sliders, persists, and reads old saves as unmuted', async () => {
        const { audio, ctx, saved } = await engine({ saved: { [AUDIO_SETTINGS_KEY]: JSON.stringify({ master: .6, sfx: .5, music: .4, mix: 2 }) } });
        const { master } = graph(ctx);
        expect(audio.volume()).toEqual({ master: .6, sfx: .5, music: .4, muted: false });
        ctx.currentTime = 5;
        audio.setVolume({ muted: true });
        expect(master.gain.at(5 + MUTE_RAMP_SECONDS / 2)).toBeCloseTo(.3, 6);
        expect(master.gain.at(5 + MUTE_RAMP_SECONDS)).toBeCloseTo(0, 6);
        expect(audio.volume()).toEqual({ master: .6, sfx: .5, music: .4, muted: true });
        expect(readVolume(saved[AUDIO_SETTINGS_KEY])).toEqual({ master: .6, sfx: .5, music: .4, muted: true });
        // Sliders still move while muted; nothing plays.
        audio.setVolume({ music: .7 });
        expect(audio.volume()).toMatchObject({ music: .7, muted: true });
        const played = audio.status().played;
        ctx.currentTime = 6;
        audio.play('hitHeavy');
        expect(audio.playId('sfx_chip')).toBe(false);
        expect(audio.status().played).toBe(played);
        ctx.currentTime = 7;
        audio.setVolume({ muted: false });
        expect(master.gain.at(7 + MUTE_RAMP_SECONDS)).toBeCloseTo(.6, 6);
        expect(readVolume(saved[AUDIO_SETTINGS_KEY])).toEqual({ master: .6, sfx: .5, music: .7 });
        // A muted save starts muted.
        const again = await engine({ saved: { [AUDIO_SETTINGS_KEY]: JSON.stringify({ master: .6, sfx: .5, music: .4, muted: true, mix: 2 }) } });
        expect(again.audio.volume().muted).toBe(true);
        expect(graph(again.ctx).master.gain.value).toBe(0);
    });
});

describe('scopes and the directive', () => {
    it('drops the prepared zone once its fight has played, even when the launch prepared the bed that was already selected', async () => {
        const { audio } = await engine();
        const zone = (scopes: string[]) => scopes.filter(scope => scope.startsWith('zone:'));
        audio.prepareBed('trenches');
        audio.direct(directive({ bed: 'trenches' }));
        await flush();
        audio.direct(directive({ state: 'victory', track: null, bed: 'trenches' }));
        audio.direct(directive({ state: 'menu', track: 'menu', bed: 'trenches' }));
        expect(zone(audio.status().scopes)).toEqual([]);
        // The next launch is the same stage: fightBed is already trenches.
        audio.prepareBed('trenches');
        audio.direct(directive({ state: 'menu', track: 'menu', bed: 'trenches' }));
        expect(zone(audio.status().scopes)).toEqual(['zone:trenches']);
        audio.direct(directive({ bed: 'trenches' }));
        expect(zone(audio.status().scopes)).toEqual(['zone:trenches']);
        audio.direct(directive({ state: 'victory', track: null, bed: 'trenches' }));
        audio.direct(directive({ state: 'menu', track: 'menu', bed: 'trenches' }));
        expect(zone(audio.status().scopes)).toEqual([]);
        // main.ts's prepareBed(null) on leaving still works.
        audio.prepareBed('trenches');
        audio.prepareBed(null);
        expect(zone(audio.status().scopes)).toEqual([]);
    });

    it('does nothing new for the same directive object, or an equal one, frame after frame', async () => {
        const { audio, ctx } = await engine();
        const { bedDuck } = graph(ctx);
        const d = directive({ state: 'versus', sceneDuckDb: -8, scopes: ['weather'] });
        audio.direct(d);
        await flush();
        const events = bedDuck.gain.events.length, fetches = fetched.length, nodes = ctx.nodes.length, log = audio.log().length;
        for (let i = 0; i < 200; i++) { ctx.currentTime += 1 / 60; audio.direct(d); }
        for (let i = 0; i < 200; i++) { ctx.currentTime += 1 / 60; audio.direct({ ...d, scopes: ['weather'], cues: [], ducks: [] }); }
        expect(bedDuck.gain.events.length).toBe(events);
        expect(fetched.length).toBe(fetches);
        expect(ctx.nodes.length).toBe(nodes);
        expect(audio.log().length).toBe(log);
    });

    it('keeps the story-map loop compressed through a story fight and decodes it for the map, with no synth song meanwhile', async () => {
        const { audio, ctx } = await engine();
        audio.direct(directive({ scopes: ['story'] }));
        await flush();
        expect(fetched).toContain('audio/music/story/mus_story_map.mp3');
        expect(ctx.decoded).not.toContain('audio/music/story/mus_story_map.mp3');
        const oscillators = ctx.oscillators;
        audio.direct(directive({ state: 'story_map', track: 'story', scopes: ['story'] }));
        await new Promise(resolve => setTimeout(resolve, 150));
        await flush();
        audio.direct(directive({ state: 'story_map', track: 'story', scopes: ['story'] }));
        expect(audio.status().storyLoop).toBe(true);
        expect(ctx.oscillators).toBe(oscillators);
    });

    it('logs director states, ducks and loops when the audio log is on', async () => {
        const { audio, ctx } = await engine();
        audio.direct(directive({ state: 'menu', track: 'menu' }));
        ctx.currentTime = 2;
        audio.direct(directive({ state: 'fight', ambience: { bed: 'amb_bar', crowd: null, weather: null }, scopes: ['zone:bar'], ducks: [{ node: 'scene', db: -30, attack: .01, hold: .2, release: .3 }] }));
        await flush();
        audio.direct(directive({ state: 'fight', ambience: { bed: 'amb_bar', crowd: null, weather: null }, scopes: ['zone:bar'] }));
        const reasons = audio.log().map(entry => entry.reason);
        expect(audio.log()).toContainEqual(expect.objectContaining({ from: 'menu', to: 'fight', reason: 'director' }));
        expect(reasons).toContain('duck:scene');
        expect(reasons).toContain('loop:ambience.bed');
        for (const entry of audio.log()) expect(Object.keys(entry).sort()).toEqual(['from', 'reason', 't', 'to']);
    });
});

const DESKTOP: DeviceHints = { touchFirst: false, shortSide: 900, memory: null, cores: 8, saveData: false };
const IPHONE: DeviceHints = { ...DESKTOP, touchFirst: true, shortSide: 390 };

describe('sound files and the menu (phones)', () => {
    it('keeps them back on touch devices and when the player saves data, never on a desktop', () => {
        expect(holdsSoundFiles(DESKTOP)).toBe(false);
        expect(holdsSoundFiles(IPHONE)).toBe(true);
        expect(holdsSoundFiles({ ...IPHONE, shortSide: 820 })).toBe(true);
        expect(holdsSoundFiles({ ...DESKTOP, saveData: true })).toBe(true);
    });

    it('asks for no sound before preload() or the first gesture, then for everything a desktop asks for at once', async () => {
        installFakes(); serve(() => true);
        createAudio(null, { catalog: DELIVERED, streamBeds: false, holdFiles: false }).prepareFighters(['vela']);
        const all = [...fetched].sort();
        expect(all).toContain(MENU_MUSIC_PATH);
        for (const release of ['preload', 'unlock'] as const) {
            fetched.length = 0;
            const audio = createAudio(null, { catalog: DELIVERED, streamBeds: false, holdFiles: true });
            audio.prepareFighters(['vela']);
            await flush();
            expect(fetched).toEqual([]);
            expect(audio.status().filesHeld).toBe(true);
            audio[release]();
            expect([...fetched].sort()).toEqual(all);
            audio[release]();
            expect(fetched).toHaveLength(all.length);
        }
        // A fight being loaded needs them too, whatever started it.
        fetched.length = 0;
        createAudio(null, { catalog: DELIVERED, streamBeds: false, holdFiles: true }).prepareBed('bar');
        expect(fetched).toContain(MENU_MUSIC_PATH);
        expect(fetched).toContain(FIGHT_BED_SPECS.bar.path);
    });

    it('waits for the gesture itself when the player saves data', async () => {
        installFakes(); serve(() => true);
        vi.stubGlobal('navigator', { connection: { saveData: true } });
        const audio = createAudio(null, { catalog: DELIVERED, streamBeds: false });
        audio.preload();
        await flush();
        expect(fetched).toEqual([]);
        audio.unlock();
        expect(fetched).toContain(MENU_MUSIC_PATH);
    });

    it('drops the decoded menu theme for a fight on a device short of memory, and plays it again in the menu without a new download', async () => {
        for (const frugal of [true, false]) {
            const { audio, ctx } = await engine({ frugal });
            const decodes = () => ctx.decoded.filter(path => path === MENU_MUSIC_PATH).length;
            audio.music('menu');
            await flush();
            expect(audio.status()).toMatchObject({ menuStarts: 1, pcmMB: { menu: 22.12 } });
            audio.fightBed('trenches');
            audio.music('fight');
            await flush();
            expect(audio.status().pcmMB.menu).toBe(frugal ? 0 : 22.12);
            expect(decodes()).toBe(1);
            audio.music('menu');
            await flush();
            audio.music('menu');
            expect(audio.status()).toMatchObject({ menuStarts: 2, pcmMB: { menu: 22.12 } });
            expect(decodes()).toBe(frugal ? 2 : 1);
            expect(fetched.filter(path => path === MENU_MUSIC_PATH)).toHaveLength(1);
        }
    });
});

describe('streamed beds on phones and low-memory devices', () => {
    it('chooses streaming at 4 GB of device memory or less, on a touch device that hides its memory, on phones and when saving data', () => {
        vi.stubGlobal('navigator', { deviceMemory: 4 });
        expect(prefersStreamedBeds()).toBe(true);
        vi.stubGlobal('navigator', { deviceMemory: 8 });
        expect(prefersStreamedBeds()).toBe(false);
        vi.stubGlobal('navigator', {});
        expect(prefersStreamedBeds()).toBe(false);
        expect(prefersStreamedBeds(IPHONE)).toBe(true);
        expect(prefersStreamedBeds({ ...IPHONE, shortSide: 820 })).toBe(true);
        expect(prefersStreamedBeds({ ...IPHONE, memory: 8 })).toBe(true);
        expect(prefersStreamedBeds({ ...IPHONE, memory: 8, shortSide: 820 })).toBe(false);
        expect(prefersStreamedBeds({ ...DESKTOP, saveData: true })).toBe(true);
    });

    it('plays on iOS, where an element starts outside a gesture only once a gesture has opened it', async () => {
        (globalThis as Record<string, unknown>).Audio = FakeMediaElement;
        installFakes(); serve(() => true);
        FakeMediaElement.strict = true;
        const activation = { isActive: false };
        vi.stubGlobal('navigator', { userActivation: activation });
        const audio = createAudio(null, { catalog: DELIVERED, streamBeds: true, holdFiles: false });
        // pointerdown is not a gesture on iOS; touchend is.
        audio.unlock();
        expect(FakeMediaElement.all).toHaveLength(0);
        activation.isActive = FakeMediaElement.gesture = true;
        audio.unlock();
        activation.isActive = FakeMediaElement.gesture = false;
        await flush();
        for (const bed of ['bar', 'trenches', 'bar'] as const) {
            audio.prepareBed(bed);
            audio.direct(directive({ bed }));
            await flush();
            // The bed before it may still be fading out on the other element.
            expect(FakeMediaElement.all.filter(element => !element.paused).map(element => element.src)).toContainEqual(expect.stringContaining(FIGHT_BED_SPECS[bed].path));
        }
        // The two opened elements serve every bed.
        expect(FakeMediaElement.all).toHaveLength(2);
        audio.music(null);
    });

    it('asks a refused element again at the next gesture, not on every frame', async () => {
        (globalThis as Record<string, unknown>).Audio = FakeMediaElement;
        const { audio } = await engine({ streamBeds: true });
        FakeMediaElement.strict = true;
        audio.prepareBed('bar');
        const d = directive({ bed: 'bar' }), [element] = FakeMediaElement.all;
        for (let frame = 0; frame < 5; frame++) { audio.direct(d); await flush(); }
        expect(element).toMatchObject({ plays: 1, paused: true });
        FakeMediaElement.gesture = true;
        audio.unlock();
        expect(element).toMatchObject({ plays: 2, paused: false });
        audio.music(null);
    });

    it('stops while the tab is hidden and goes on where it was, with the bar clock on what is heard', async () => {
        (globalThis as Record<string, unknown>).Audio = FakeMediaElement;
        const { audio, ctx } = await engine({ streamBeds: true });
        audio.prepareBed('bar');
        ctx.currentTime = 1;
        const d = directive({ bed: 'bar' }), [element] = FakeMediaElement.all;
        audio.direct(d);
        // The song came in half a second late: small differences are left alone, this one moves the clock.
        element.currentTime = 1; ctx.currentTime = 2 + STREAM_DRIFT_SECONDS / 2;
        audio.direct(d);
        expect(audio.bedClock()!.startedAt).toBe(1);
        element.currentTime = 1.5; ctx.currentTime = 3;
        element.readyState = 2; audio.direct(d);
        expect(audio.bedClock()!.startedAt).toBe(1);
        element.readyState = 4; audio.direct(d);
        expect(audio.bedClock()!.startedAt).toBeCloseTo(1.5, 9);
        audio.setHidden(true);
        await new Promise(resolve => setTimeout(resolve, HIDE_FADE_SECONDS * 1000 + 60));
        expect(element.paused).toBe(true);
        audio.direct(d);
        expect(element.paused).toBe(true);
        audio.setHidden(false);
        await flush();
        audio.direct(d);
        expect(element).toMatchObject({ paused: false, currentTime: 1.5 });
        audio.music(null);
    });

    it('plays the arena bed from a media element through the same chain, wraps it at its loop length, and keeps the layer decoded and on the bar clock', async () => {
        (globalThis as Record<string, unknown>).Audio = FakeMediaElement;
        const { audio, ctx } = await engine({ streamBeds: true, saved: { [AUDIO_SETTINGS_KEY]: JSON.stringify({ master: .8, sfx: .7, music: .6, mix: 2 }) } });
        audio.prepareBed('trenches');
        await flush();
        expect(fetched).not.toContain(FIGHT_BED_SPECS.trenches.path);
        const [element] = FakeMediaElement.all;
        expect(element.src).toContain(FIGHT_BED_SPECS.trenches.path);
        ctx.currentTime = 1;
        const d = directive({ bed: 'trenches', scopes: ['zone:trenches'] });
        audio.direct(d);
        expect(element.plays).toBe(1);
        expect(ctx.decoded).not.toContain(FIGHT_BED_SPECS.trenches.path);
        const media = ctx.nodes.find(node => node.kind === 'media')!;
        const { master } = graph(ctx);
        expect(routes(media).every(route => route.includes(master))).toBe(true);
        expect(audio.status()).toMatchObject({ bedStreaming: true, fightLoop: { start: 0, end: 360 }, fightStarts: 1 });
        expect(audio.status().fightMusic).toBeCloseTo(.6, 9);
        // The engine wraps at the musical length.
        element.currentTime = 360.2;
        ctx.currentTime = 3;
        audio.direct(d);
        expect(element.currentTime).toBeCloseTo(.2, 9);
        expect(audio.bedClock()!.startedAt).toBeCloseTo(3 - .2, 9);
        // The 8-bar layer is still a decoded clip, started on a bar of the streamed bed.
        await flush();
        audio.direct(directive({ bed: 'trenches', layer: 'mus_layer_trenches', scopes: ['zone:trenches'] }));
        await flush();
        audio.direct(directive({ bed: 'trenches', layer: 'mus_layer_trenches', scopes: ['zone:trenches'] }));
        const layer = ctx.sources.find(source => source.buffer?.tag === 'audio/music/layers/mus_layer_trenches.mp3')!;
        expect(layer.loop).toBe(true);
        expect(audio.status().layer).toBe('mus_layer_trenches');
        // Leaving the fight fades it, then pauses the element.
        audio.direct(directive({ state: 'silent', track: null, bed: 'trenches' }));
        expect(audio.status().fightLoop).toBeNull();
        await new Promise(resolve => setTimeout(resolve, 700));
        expect(element.paused).toBe(true);
    });

    it('falls back to the synthesised fight loop when the stream fails', async () => {
        (globalThis as Record<string, unknown>).Audio = FakeMediaElement;
        const { audio, ctx } = await engine({ streamBeds: true });
        audio.prepareBed('bar');
        audio.direct(directive({ bed: 'bar' }));
        const oscillators = ctx.oscillators;
        FakeMediaElement.all[0].fire('error');
        expect(audio.status().fightLoop).toBeNull();
        await new Promise(resolve => setTimeout(resolve, 150));
        expect(ctx.oscillators).toBeGreaterThan(oscillators);
        audio.music(null);
    });
});
