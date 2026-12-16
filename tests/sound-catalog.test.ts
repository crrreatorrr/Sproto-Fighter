import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BED_BPM, FIGHT_BED_SPECS, MENU_LOOP_SECONDS, PAN_SCALE, STORY_LOOP_SECONDS, UI_SELECT_PATH, clipLoopRegion, createAudio, dbToGain, layerEntry, nextBedBar, type RecordedBed } from '../src/audio';
import { SOUND_NAMES, type SoundName } from '../src/audioEvents';
import { SOUND_IDS, type MusicDirective, type Scope, type SoundId } from '../src/audioTypes';
import { COMBAT_SFX_DIR, combatClip } from '../src/combatSfx';
import { SOUND_CATALOG, type SoundCatalogEntry } from '../src/soundCatalog';
import { playRetainCallout, setRetainPlayer } from '../src/characterVoice';
import { PLAYABLE_FIGHTERS } from '../src/core';
import { zoneCrowd, zoneVictory } from '../src/musicDirector';
import { fighterSoundIds } from '../src/specialFamily';
// @ts-expect-error plain ES module script, no type declarations
import { generate } from '../scripts/build-sound-catalog.mjs';
import { FakeContext, type FakeGain, type FakeNode, type FakeParam, fetched, flush, installFakes, publicPath, removeFakes, serve } from './audio-engine-fake';

interface ManifestSound {
    id: string; bus: string; group: string; files: string[]; variants: number; loop: boolean; priority: number; maxInstances: number;
    gainDb: number; pitchJitter: number; scope: string; status: string; fallback?: string | null;
    qa?: { lufs: number | null; truePeakDb: number | null; leadingSilenceMs: number | null; seamClick: boolean };
}
const manifest = JSON.parse(readFileSync('docs/audio/sound_manifest.json', 'utf8')) as { sounds: ManifestSound[] };
const sounds = manifest.sounds.filter(sound => !sound.id.startsWith('synth_'));
const byId = new Map(sounds.map(sound => [sound.id, sound]));
const entries = Object.entries(SOUND_CATALOG) as [SoundId, SoundCatalogEntry][];
const NEW_FOLDERS = ['audio/ambience', 'audio/music/layers', 'audio/music/stingers', 'audio/music/story', 'audio/voice', 'audio/sfx/fx', 'audio/sfx/move', 'audio/sfx/boss', 'audio/ui'];
const kb = (bytes: number) => bytes / 1000;

describe('sound catalog', () => {
    it('has exactly the SOUND_IDS, which are the manifest ids without the synth placeholders', () => {
        expect(Object.keys(SOUND_CATALOG)).toEqual(sounds.map(sound => sound.id));
        expect([...SOUND_IDS].sort()).toEqual(Object.keys(SOUND_CATALOG).sort());
    });

    it('is generated from the current manifest and files (run npm run audio:catalog when this fails)', () => {
        expect(readFileSync('src/soundCatalog.ts', 'utf8')).toBe(generate());
    });

    it('copies the manifest fields', () => {
        for (const [id, entry] of entries) {
            const sound = byId.get(id)!;
            expect({ files: entry.files, bus: entry.bus, priority: entry.priority, maxInstances: entry.maxInstances, gainDb: entry.gainDb, pitchJitter: entry.pitchJitter, scope: entry.scope, loop: !!entry.loop }, id)
                .toEqual({ files: sound.files, bus: sound.bus, priority: sound.priority, maxInstances: sound.maxInstances, gainDb: sound.gainDb, pitchJitter: sound.pitchJitter, scope: sound.scope, loop: sound.loop });
            expect(sound.variants, id).toBe(entry.files.length);
            expect(entry.maxInstances, id).toBeGreaterThanOrEqual(1);
            expect([0, .02, .03, .04, .05, .06], id).toContain(entry.pitchJitter);
        }
    });

    it('ships every delivered file as real audio and marks every missing one planned', () => {
        for (const [id, entry] of entries) {
            const present = entry.files.map(file => existsSync(publicPath(file)));
            if (entry.planned) { expect(present.every(Boolean), `${id} is delivered: run npm run audio:catalog`).toBe(false); continue; }
            for (const file of entry.files) {
                const head = readFileSync(publicPath(file)).subarray(0, 4);
                const ok = head.toString('ascii', 0, 3) === 'ID3' || head.toString('ascii', 0, 4) === 'RIFF' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
                expect(ok, file).toBe(true);
            }
        }
        // Kept files are never planned.
        for (const sound of sounds) if (sound.status === 'existing') expect(SOUND_CATALOG[sound.id as SoundId].planned, sound.id).toBeUndefined();
    });

    it('resolves every fallback chain without a loop, through catalog ids and SoundNames only', () => {
        for (const [id, entry] of entries) {
            if (entry.legacy) expect(SOUND_NAMES, id).toContain(entry.legacy);
            const seen = new Set<string>([id]);
            for (let next = entry.fallback; next; next = SOUND_CATALOG[next].fallback) {
                expect(SOUND_CATALOG[next], `${id} → ${next}`).toBeTruthy();
                expect(seen.has(next), `${id} fallback loop at ${next}`).toBe(false);
                seen.add(next);
            }
            const fallback = byId.get(id)!.fallback;
            if (fallback && !fallback.startsWith('synth') && !fallback.startsWith('legacy:')) expect(entry.fallback, id).toBe(fallback);
        }
        // The music beds belong to the bed engine and are never loaded as clips.
        expect(entries.filter(([, entry]) => entry.engine === 'bed').map(([id]) => id).sort())
            .toEqual(['mus_menu', 'mus_zone_bar', 'mus_zone_castle', 'mus_zone_city', 'mus_zone_hatchery', 'mus_zone_ranch', 'mus_zone_trenches', 'mus_zone_verse', 'mus_zone_yacht']);
    });

    it('never lets a missing swing, body fall or throw slam fall back to a whole atk_* clip', () => {
        const atk = (id: SoundId) => SOUND_CATALOG[id].files.some(file => /\/combat\/atk_/.test(file));
        for (const id of ['sfx_whoosh_light', 'sfx_whoosh_medium', 'sfx_whoosh_heavy', 'sfx_launch_whoosh', 'sfx_bodyfall', 'sfx_throw_slam'] as SoundId[]) {
            // The first delivered entry of the chain is what plays.
            let next: SoundId | undefined = id;
            while (next && SOUND_CATALOG[next].planned) next = SOUND_CATALOG[next].fallback;
            if (next) expect(atk(next), `${id} → ${next}`).toBe(false);
            // No legacy name either: play() would choose the atk_* clip for it.
            for (let step: SoundId | undefined = id; step && step !== next; step = SOUND_CATALOG[step].fallback) expect(SOUND_CATALOG[step].legacy, step).toBeUndefined();
        }
        expect(SOUND_CATALOG.sfx_whoosh_light.synth).toBe('whooshLight');
        expect(SOUND_CATALOG.sfx_whoosh_medium.synth).toBe('whooshMedium');
        expect(SOUND_CATALOG.sfx_whoosh_heavy.synth).toBe('whooshHeavy');
        expect(SOUND_CATALOG.sfx_throw_slam.fallback).toBe('sfx_impact_heavy');
        expect(SOUND_CATALOG.sfx_throw_catch.fallback).toBe('atk_grab');
        for (const id of ['sfx_footstep', 'sfx_jump', 'sfx_land', 'sfx_wakeup', 'sfx_quick_rise', 'sfx_wall_thud', 'sfx_bodyfall', 'sfx_launch_whoosh'] as SoundId[]) {
            expect({ fallback: SOUND_CATALOG[id].fallback, legacy: SOUND_CATALOG[id].legacy, synth: SOUND_CATALOG[id].synth }, id).toEqual({ fallback: undefined, legacy: undefined, synth: undefined });
        }
    });

    it('references every audio file in the new folders (no orphan ships)', () => {
        const referenced = new Set(entries.flatMap(([, entry]) => entry.files));
        const walk = (dir: string): string[] => !existsSync(join('public', dir)) ? [] : readdirSync(join('public', dir)).flatMap(name => {
            const path = `${dir}/${name}`;
            return statSync(join('public', path)).isDirectory() ? walk(path) : /\.(mp3|ogg|m4a|wav)$/.test(name) ? [path] : [];
        });
        const orphans = NEW_FOLDERS.flatMap(walk).filter(path => !referenced.has(path));
        expect(orphans).toEqual([]);
        // combat/ files are the legacy clips: the catalog lists them only as the existing atk_*, ko and special_* entries.
        for (const [id, entry] of entries) if (entry.files.some(file => file.startsWith(COMBAT_SFX_DIR))) expect(byId.get(id)!.status, id).toBe('existing');
    });

    it('keeps every layer 8 bars long and every bed a whole number of layers', () => {
        const beds = Object.keys(FIGHT_BED_SPECS) as RecordedBed[];
        for (const bed of beds) {
            const zone = SOUND_CATALOG[`mus_zone_${bed}` as SoundId];
            expect(zone.loop?.seconds, bed).toBeCloseTo(FIGHT_BED_SPECS[bed].loopSeconds, 6);
            expect(zone.loop?.bpm, bed).toBe(BED_BPM[bed]);
            const layer = SOUND_CATALOG[`mus_layer_${bed}` as SoundId];
            expect(layer.loop?.bpm, bed).toBe(BED_BPM[bed]);
            expect(layer.loop?.bars).toBe(8);
            expect(layer.loop?.seconds, bed).toBeCloseTo(8 * 240 / BED_BPM[bed], 9);
            const layers = FIGHT_BED_SPECS[bed].loopSeconds / layer.loop!.seconds;
            expect(Math.abs(layers - Math.round(layers)), bed).toBeLessThan(1e-9);
            // Sample-exact at 48 kHz too.
            expect(Math.round(FIGHT_BED_SPECS[bed].loopSeconds * 48000) % Math.round(layer.loop!.seconds * 48000), bed).toBe(0);
        }
        expect(SOUND_CATALOG.mus_layer_boss.loop).toMatchObject({ bpm: 125, bars: 8, seconds: 15.36 });
        expect(SOUND_CATALOG.mus_menu.loop?.seconds).toBeCloseTo(MENU_LOOP_SECONDS, 9);
        expect(SOUND_CATALOG.mus_story_map.loop).toMatchObject({ seconds: STORY_LOOP_SECONDS, bpm: 125, bars: 28, encoderDelaySamples: 1105 });
        for (const [id, entry] of entries) {
            if (id.startsWith('amb_')) expect(entry.loop, id).toEqual({ seconds: 28.5, encoderDelaySamples: 1105 });
            if (entry.loop) expect(entry.loop.encoderDelaySamples, id).toBe(1105);
        }
        // The ambience MP3s decode to 1,368,000 samples (28.5 s at 48 kHz); a decoder that keeps the priming adds 1105 at the head.
        expect(clipLoopRegion(SOUND_CATALOG.amb_bar, 1_368_000, 48000)).toEqual({ loopStart: 0, loopEnd: 28.5 });
        const primed = clipLoopRegion(SOUND_CATALOG.amb_bar, 1_368_000 + 1105 + 1152, 48000);
        expect(primed.loopStart).toBeCloseTo(1105 / 48000, 9);
        expect(primed.loopEnd - primed.loopStart).toBeCloseTo(28.5, 9);
    });

    it('keeps the new files under their size ceilings and the new audio at 12 MB or less', () => {
        const ceiling = (entry: SoundCatalogEntry, id: string) =>
            entry.bus === 'ui' ? 20 : entry.bus === 'ambience' ? 320 : id === 'mus_story_map' ? 1200
                : id.startsWith('mus_layer_') ? 300 : entry.bus === 'music' ? 160 : 60;
        let total = 0;
        for (const [id, entry] of entries) {
            if (byId.get(id)!.status !== 'new' || entry.planned) continue;
            for (const file of entry.files) {
                const size = statSync(publicPath(file)).size;
                total += size;
                expect(kb(size), file).toBeLessThan(ceiling(entry, id));
            }
        }
        expect(total / 1e6).toBeLessThanOrEqual(12);
    });

    it('holds measured QA blocks to the asset targets (npm run audio:qa --write fills them)', () => {
        for (const sound of sounds) {
            const qa = sound.qa;
            if (!qa) continue;
            const entry = SOUND_CATALOG[sound.id as SoundId];
            const loudnessTarget = entry.bus === 'ambience' ? -24 : entry.bus === 'music' && entry.loop ? -16 : null;
            if (loudnessTarget !== null && qa.lufs !== null) expect(Math.abs(qa.lufs - loudnessTarget), sound.id).toBeLessThanOrEqual(2);
            const peak = entry.bus === 'ui' ? -3 : entry.bus === 'ambience' ? -3 : entry.bus === 'music' && entry.loop ? -1.5 : -1;
            if (qa.truePeakDb !== null) expect(qa.truePeakDb, sound.id).toBeLessThanOrEqual(peak + .6);
            if ((entry.bus === 'sfx' || entry.bus === 'ui') && qa.leadingSilenceMs !== null) expect(qa.leadingSilenceMs, sound.id).toBeLessThanOrEqual(20);
            if (entry.loop) expect(qa.seamClick, sound.id).toBe(false);
        }
    });
});

describe('trigger lint', () => {
    // A literal ending in '_' is a prefix that code completes (`'mus_stinger_victory_' + zone`), not an id.
    it('names only catalog ids in sound-id string literals under src/', () => {
        const ids = new Set<string>(SOUND_IDS);
        const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
            const path = join(dir, name);
            return statSync(path).isDirectory() ? files(path) : /\.ts$/.test(name) ? [path] : [];
        });
        const unknown: string[] = [];
        for (const file of files('src')) {
            if (file.endsWith('soundCatalog.ts')) continue;
            for (const match of readFileSync(file, 'utf8').matchAll(/['"`]((?:sfx|fx|ui|vo|mus|amb)_[a-z0-9_]*[a-z0-9])['"`]/g)) {
                if (!ids.has(match[1])) unknown.push(`${file}: ${match[1]}`);
            }
        }
        expect(unknown).toEqual([]);
    });
});

describe('bar clock', () => {
    const clock = (bpm: number, loopEnd: number) => ({ startedAt: 10, loopStart: 0, loopEnd, bpm, beatsPerBar: 4 as const });
    it('finds the next bar and the layer offset on the 8-bar grid', () => {
        const city = clock(125, 368.64), bar = 1.92;
        // 3.5 bars in: the next downbeat is bar 4, half a bar away.
        const next = nextBedBar(city, 10 + 3.5 * bar);
        expect(next.index).toBe(4);
        expect(next.at).toBeCloseTo(10 + 4 * bar, 9);
        expect(layerEntry(city, 10 + 3.5 * bar, 125)).toMatchObject({ index: 4, rate: 1 });
        expect(layerEntry(city, 10 + 3.5 * bar, 125).offset).toBeCloseTo(4 * bar, 9);
        // Inside the lookahead the start rolls to the bar after.
        const late = nextBedBar(city, 10 + 4 * bar - .01);
        expect(late.index).toBe(5);
        // Bar 13 is bar 5 of its phrase; past the loop wrap the grid restarts.
        expect(layerEntry(city, 10 + 12.2 * bar, 125).offset).toBeCloseTo(5 * bar, 9);
        expect(layerEntry(city, 10 + 368.64 + .5 * bar, 125)).toMatchObject({ index: 1 });
        expect(layerEntry(city, 10 + 368.64 - .5 * bar, 125).offset).toBeCloseTo(0, 9);
    });
    it('runs a 125 BPM layer over the 128 BPM Trenches bed at 128/125', () => {
        const trenches = clock(128, 360), bar = 1.875;
        const plan = layerEntry(trenches, 10 + 2.5 * bar, 125);
        expect(plan.rate).toBeCloseTo(128 / 125, 12);
        expect(plan.index).toBe(3);
        // The offset is in the layer's own time: 3 bars of 1.92 s, which play in 3 bars of 1.875 s.
        expect(plan.offset).toBeCloseTo(3 * 1.92, 9);
        expect(plan.offset / plan.rate).toBeCloseTo(3 * bar, 9);
    });
});

afterEach(() => { removeFakes(); setRetainPlayer(null); });
async function engine(catalog?: Readonly<Record<SoundId, SoundCatalogEntry>>, saved: Record<string, string> = {}) {
    installFakes();
    const audio = createAudio({ getItem: key => saved[key] ?? null, setItem: (key, value) => { saved[key] = value; } }, { catalog, random: () => .5 });
    audio.unlock();
    await flush();
    const ctx = FakeContext.last!;
    expect(ctx.state).toBe('running');
    return { audio, ctx };
}
/** What one call started: the buffer each new source plays and the level of the gain right after it. */
function trace(ctx: FakeContext, call: () => void) {
    const sources = ctx.sources.length, oscillators = ctx.oscillators;
    call();
    const started = ctx.sources.slice(sources).filter(source => source.started && source.buffer?.tag !== 'noise');
    return {
        clips: started.map(source => ({ tag: source.buffer!.tag, level: Math.round((source.outputs[0] as FakeGain).gain.value * 1000) / 1000 })),
        synth: ctx.oscillators > oscillators || ctx.sources.slice(sources).some(source => source.buffer?.tag === 'noise'),
    };
}
/**
 * Plays a catalog id and checks it sounds like its fallback chain: the first delivered clip at its own gain, else
 * the synth, else the legacy name, else nothing at all.
 */
function expectFallbackVoice(audio: ReturnType<typeof createAudio>, ctx: FakeContext, catalog: Readonly<Record<SoundId, SoundCatalogEntry>>, id: SoundId): void {
    let legacy: SoundName | undefined, clipId: SoundId | undefined, synth: SoundName | undefined;
    for (let next: SoundId | undefined = id; next; next = catalog[next].fallback) {
        legacy ??= catalog[next].legacy;
        synth ??= catalog[next].synth;
        if (!catalog[next].planned) { clipId = next; break; }
    }
    ctx.currentTime += 1;
    const viaId = trace(ctx, () => audio.playId(id, { volume: .8 }));
    ctx.currentTime += 1;
    if (clipId) {
        // A delivered clip (an atk_* clip, the shared click or a new file already in; any of its variants) at its own gain.
        const files = catalog[clipId].files;
        const level = (files[0] === UI_SELECT_PATH ? 3.2 : 1) * dbToGain(catalog[clipId].gainDb) * .8;
        expect(viaId.clips, id).toHaveLength(1);
        expect(files, id).toContain(viaId.clips[0].tag);
        expect(viaId.clips[0].level, id).toBe(Math.round(level * 1000) / 1000);
    } else if (synth) expect(viaId, id).toEqual({ clips: [], synth: true });
    else if (legacy) {
        const viaName = trace(ctx, () => audio.play(legacy!, { volume: .8 }));
        expect(viaId, id).toEqual(viaName);
    } else expect(viaId, id).toEqual({ clips: [], synth: false });
}
const ALL_SCOPES = [...new Set(entries.map(([, entry]) => entry.scope))] as Scope[];
/** Every new file planned: the catalog the game had before any overhaul asset landed. */
const PLANNED: Record<SoundId, SoundCatalogEntry> = Object.fromEntries(entries.map(([id, entry]) =>
    [id, byId.get(id)!.status === 'new' ? { ...entry, planned: true } : entry])) as Record<SoundId, SoundCatalogEntry>;
const directive = (over: Partial<MusicDirective>): MusicDirective => ({
    state: 'fight', track: 'fight', bed: 'synth', layer: null, ambience: null, lowpassHz: null, heartbeat: 0, sceneDuckDb: 0, cues: [], ducks: [], scopes: [], ...over,
});

describe('engine with every new file planned', () => {
    it('loads no new file, whatever the scopes ask for', async () => {
        const { audio } = await engine(PLANNED);
        audio.requireScopes(ALL_SCOPES);
        audio.prepareFighters(['michael', 'vamp']);
        await flush();
        const newFiles = new Set(sounds.filter(sound => sound.status === 'new').flatMap(sound => sound.files));
        expect(fetched.filter(path => newFiles.has(path))).toEqual([]);
        // Only kept files decode as catalog clips: the retain line, and any shared-pack file kept as existing (the heartbeat).
        // Combat clips and the click have their own loaders; stingers stay compressed; weather and the story loop wait to be played.
        const resident = new Set(entries.filter(([id, entry]) => !PLANNED[id].planned && !entry.engine && !(entry.bus === 'music' && !entry.loop)
            && entry.scope !== 'weather' && id !== 'mus_story_map').flatMap(([, entry]) => entry.files)
            .filter(path => !path.startsWith(COMBAT_SFX_DIR) && path !== UI_SELECT_PATH));
        expect(resident.has('fighters/voices/retain.wav')).toBe(true);
        expect(audio.status().clipsDecoded).toBe(resident.size);
    });

    it('plays every SoundName exactly as before', async () => {
        const { audio, ctx } = await engine(PLANNED);
        for (const name of SOUND_NAMES) {
            ctx.currentTime += 1;
            const result = trace(ctx, () => audio.play(name, { volume: .8 }));
            const clip = combatClip(name);
            if (name === 'menuMove' || name === 'menuConfirm' || name === 'menuBack') expect(result.clips, name).toEqual([{ tag: UI_SELECT_PATH, level: Math.round(3.2 * .8 * 1000) / 1000 }]);
            else if (clip) expect(result.clips, name).toEqual([{ tag: clip.path, level: Math.round(clip.gain * .8 * 1000) / 1000 }]);
            else { expect(result.clips, name).toEqual([]); expect(result.synth, name).toBe(true); }
            expect(audio.status().lastSound).toBe(name);
        }
    });

    it('plays a catalog id through its fallback chain the same way the legacy name sounds', async () => {
        const { audio, ctx } = await engine(PLANNED);
        // The bespoke Team Special recordings load with their fighters.
        audio.prepareFighters(entries.flatMap(([, entry]) => entry.scope.startsWith('fighter:') ? [entry.scope.slice('fighter:'.length)] : []));
        // Kept shared-pack files (boss, heartbeat) load with their scopes.
        audio.requireScopes(ALL_SCOPES);
        await flush();
        for (const [id] of entries) {
            if (PLANNED[id].engine || PLANNED[id].bus === 'ambience' || id === 'vo_retain') continue;
            expectFallbackVoice(audio, ctx, PLANNED, id);
        }
    });

    it('voices a missing swing with the synth only and keeps a missing body fall silent, whatever legacy the event carries', async () => {
        const { audio, ctx } = await engine(PLANNED);
        ctx.currentTime = 2;
        const swing = trace(ctx, () => audio.playId('sfx_whoosh_heavy', { legacy: 'whooshHeavy' }));
        expect(swing).toEqual({ clips: [], synth: true });
        expect(audio.status().lastSound).toBe('whooshHeavy');
        ctx.currentTime += 1;
        const fall = trace(ctx, () => audio.playId('sfx_bodyfall', { legacy: 'hitMedium' }));
        expect(fall).toEqual({ clips: [], synth: false });
        ctx.currentTime += 1;
        const slam = trace(ctx, () => audio.playId('sfx_throw_slam', { legacy: 'throw' }));
        expect(slam.clips).toHaveLength(1);
        expect(slam.clips.some(clip => clip.tag.includes('atk_grab'))).toBe(false);
    });

    it('keeps the synthesised story song and the fight music level', async () => {
        const { audio, ctx } = await engine(PLANNED, { 'sproto-arena-audio': JSON.stringify({ master: .8, sfx: .7, music: .5, mix: 2 }) });
        audio.direct(directive({ state: 'story_map', track: 'story', scopes: ['story'] }));
        await flush();
        expect(audio.status()).toMatchObject({ track: 'story', storyLoop: false });
        audio.prepareBed('yacht');
        audio.direct(directive({ bed: 'yacht', layer: 'mus_layer_yacht', ambience: { bed: 'amb_yacht', crowd: 'amb_crowd_yacht', weather: 'rain' } }));
        await flush();
        audio.direct(directive({ bed: 'yacht', layer: 'mus_layer_yacht', ambience: { bed: 'amb_yacht', crowd: 'amb_crowd_yacht', weather: 'rain' } }));
        const status = audio.status();
        expect(status.fightMusic).toBeCloseTo(.5 * FIGHT_BED_SPECS.yacht.gain, 9);
        expect(status).toMatchObject({ layer: null, ambience: null, weather: null, crowd: null });
        expect(ctx.state).toBe('running');
    });
});

describe('engine with the delivered catalog', () => {
    it('keeps fightMusic equal to the slider times the trim, and runs the layer on the bed clock', async () => {
        const { audio, ctx } = await engine(undefined, { 'sproto-arena-audio': JSON.stringify({ master: .8, sfx: .7, music: .6, mix: 2 }) });
        audio.prepareBed('trenches');
        audio.direct(directive({ bed: 'trenches', scopes: ['weather'], ambience: { bed: 'amb_trenches', crowd: null, weather: 'rain' } }));
        await flush();
        audio.direct(directive({ bed: 'trenches', scopes: ['weather'], ambience: { bed: 'amb_trenches', crowd: null, weather: 'rain' } }));
        let status = audio.status();
        expect(status.fightMusic).toBeCloseTo(.6, 9);
        expect(status.scopes).toEqual(expect.arrayContaining(['boot', 'weather', 'zone:trenches']));
        expect(status).toMatchObject({ ambience: 'amb_trenches', weather: 'amb_weather_rain', layer: null });
        const clock = audio.bedClock();
        expect(clock).toMatchObject({ bpm: 128, beatsPerBar: 4 });
        // Only the directed weather bed is decoded: 3 ambience-length beds would be 33 MB on their own.
        const decodedWeather = ctx.sources.filter(source => source.buffer?.tag.includes('amb_weather_')).map(source => source.buffer!.tag);
        expect(new Set(decodedWeather)).toEqual(new Set(['audio/ambience/amb_weather_rain.mp3']));
        expect(status.clipMB).toBeLessThan(52);

        ctx.currentTime = clock!.startedAt + 2.5 * 1.875;
        audio.direct(directive({ bed: 'trenches', layer: 'mus_layer_trenches', scopes: ['weather'], ambience: { bed: 'amb_trenches', crowd: null, weather: 'rain' } }));
        const layer = ctx.sources.find(source => source.buffer?.tag === 'audio/music/layers/mus_layer_trenches.mp3')!;
        const bars = (clock!.loopEnd - clock!.loopStart) / 1.875;
        const index = bars > 3 ? 3 : 3 % Math.max(1, bars);
        expect(layer.loop).toBe(true);
        expect(layer.loopEnd - layer.loopStart).toBeCloseTo(15, 9);
        expect(layer.started![0]).toBeGreaterThan(ctx.currentTime);
        expect(audio.status().layer).toBe('mus_layer_trenches');
        expect(index).toBeGreaterThanOrEqual(0);

        // The track ends: the layer stops with the bed; the zone scope goes when nothing asks for it.
        audio.prepareBed(null);
        audio.direct(directive({ state: 'silent', track: null, bed: 'trenches' }));
        await flush();
        status = audio.status();
        expect(status).toMatchObject({ fightLoop: null, layer: null, ambience: null, weather: null });
        expect(status.scopes).toEqual(['boot']);
        expect(status.clipMB).toBeLessThanOrEqual(8);
    });

    it('plays the recorded story loop instead of the synthesised song', async () => {
        const { audio, ctx } = await engine();
        audio.direct(directive({ state: 'story_map', track: 'story', scopes: ['story'] }));
        await flush();
        audio.direct(directive({ state: 'story_map', track: 'story', scopes: ['story'] }));
        expect(audio.status()).toMatchObject({ track: 'story', storyLoop: true });
        const story = ctx.sources.find(source => source.buffer?.tag === 'audio/music/story/mus_story_map.mp3')!;
        expect(story.loopEnd - story.loopStart).toBeCloseTo(STORY_LOOP_SECONDS, 9);
        expect(audio.status().clipMB).toBeLessThanOrEqual(34);
        audio.direct(directive({ state: 'menu', track: 'menu' }));
        expect(story.stopped).not.toBeNull();
        expect(audio.status().storyLoop).toBe(false);
    });

    it('ducks the music under a voice line and limits, steals and de-duplicates voices', async () => {
        const { audio, ctx } = await engine();
        ctx.currentTime = 5;
        expect(audio.playId('vo_fight')).toBe(true);
        ctx.currentTime += .1;
        expect(audio.status().duckDb.voice).toBeCloseTo(-6, 1);
        ctx.currentTime += 2;
        expect(audio.status().duckDb.voice).toBeCloseTo(0, 3);
        // One instance of the K.O. impact: a second steals the first.
        const before = ctx.sources.length;
        audio.playId('sfx_ko_impact');
        ctx.currentTime += .5;
        audio.playId('sfx_ko_impact');
        const impacts = ctx.sources.slice(before).filter(source => source.buffer?.tag.endsWith('sfx_ko_impact.mp3'));
        expect(impacts).toHaveLength(2);
        expect(impacts[0].stopped).not.toBeNull();
        // The K.O. gate drops a quiet effect right after, and the 30 ms dedupe drops a double trigger.
        expect(audio.playId('sfx_meter_pip')).toBe(false);
        ctx.currentTime += 1;
        expect(audio.playId('sfx_meter_pip')).toBe(true);
        expect(audio.playId('sfx_meter_pip')).toBe(false);
        // Variants never repeat back to back, and pans are scaled.
        ctx.currentTime += 1;
        const tags: string[] = [];
        for (let i = 0; i < 6; i++) {
            ctx.currentTime += .1;
            const result = trace(ctx, () => audio.playId('sfx_impact_light', { pan: .8 }));
            tags.push(result.clips[0].tag);
        }
        for (let i = 1; i < tags.length; i++) expect(tags[i]).not.toBe(tags[i - 1]);
        const panned = ctx.sources[ctx.sources.length - 1].outputs[0].outputs[0] as FakeNode & { pan: FakeParam };
        expect(panned.pan.value).toBeCloseTo(.8 * PAN_SCALE, 9);
    });

    it('takes the director\'s duck levels: a scene request is absolute and returns to the sustained duck; ambience swells', async () => {
        const { audio, ctx } = await engine();
        ctx.currentTime = 10;
        audio.direct(directive({ state: 'versus', sceneDuckDb: -8, ambienceDuckDb: -10 }));
        ctx.currentTime += 1;
        expect(audio.status().duckDb.scene).toBeCloseTo(-8, 1);
        expect(audio.status().duckDb.ambience).toBeCloseTo(-10, 1);
        audio.direct(directive({ state: 'ko', sceneDuckDb: -8, ambienceDuckDb: 0, ducks: [{ node: 'scene', db: -30, attack: .025, hold: .275, release: .4 }, { node: 'ambience', db: 4, attack: .05, hold: 2, release: .5 }] }));
        ctx.currentTime += .1;
        expect(audio.status().duckDb.scene).toBeCloseTo(-30, 1);
        ctx.currentTime += 1;
        expect(audio.status().duckDb.scene).toBeCloseTo(-8, 1);
        ctx.currentTime += .8;
        expect(audio.status().duckDb.ambience).toBeCloseTo(4, 1);
        ctx.currentTime += 3;
        expect(audio.status().duckDb.ambience).toBeCloseTo(0, 1);
    });

    it('keeps stinger files compressed and decodes one when it plays', async () => {
        const { audio, ctx } = await engine();
        const boot = audio.status().clipMB;
        expect(ctx.sources.some(source => source.buffer?.tag.includes('/stingers/'))).toBe(false);
        ctx.currentTime = 4;
        expect(audio.playId('mus_stinger_victory')).toBe(true);
        await flush();
        const stinger = ctx.sources.find(source => source.buffer?.tag === 'audio/music/stingers/mus_stinger_victory.mp3');
        expect(stinger?.started?.[0]).toBeGreaterThanOrEqual(4);
        expect(audio.status().clipMB).toBeGreaterThan(boot);
        expect(audio.status().lastSound).toBe('win');
    });

    it('reports the event\'s legacy name as lastSound', async () => {
        const { audio, ctx } = await engine();
        ctx.currentTime = 3;
        audio.playId('ui_cursor', { legacy: 'menuMove' });
        expect(audio.status()).toMatchObject({ lastSound: 'menuMove', lastId: 'ui_cursor' });
        ctx.currentTime += 1;
        audio.playId('vo_ko', { legacy: 'ko' });
        expect(audio.status()).toMatchObject({ lastSound: 'ko', lastId: 'vo_ko' });
    });

    it('suspends a hidden tab and resumes only a context that was running', async () => {
        const { audio, ctx } = await engine();
        audio.setHidden(true);
        // The output fades for 50 ms, then the context suspends.
        await new Promise(resolve => setTimeout(resolve, 100));
        expect(audio.status().context).toBe('suspended');
        audio.unlock();
        await flush();
        expect(audio.status().context).toBe('suspended');
        audio.setHidden(false);
        await flush();
        expect(audio.status().context).toBe('running');
        expect(ctx.state).toBe('running');
    });

    it('plays the retain callout through the engine only, loading the line on demand', async () => {
        let elements = 0;
        (globalThis as Record<string, unknown>).Audio = class { volume = 1; currentTime = 0; constructor() { elements++; } play() { return Promise.resolve(); } };
        const { audio, ctx } = await engine();
        // No prepareFighters(['michael']): the fighter scope is not loaded, so the engine fetches the line when it is asked for.
        expect(fetched).not.toContain('fighters/voices/retain.wav');
        setRetainPlayer(() => audio.playId('vo_retain'));
        ctx.currentTime = 3;
        playRetainCallout();
        await flush();
        const line = ctx.sources.find(source => source.buffer?.tag === 'fighters/voices/retain.wav');
        expect(line?.started?.[0]).toBeGreaterThanOrEqual(3);
        expect(audio.status().lastId).toBe('vo_retain');
        // It ducks the music like any voice line, and no HTMLAudioElement is ever made.
        ctx.currentTime += .1;
        expect(audio.status().duckDb.voice).toBeLessThan(-1);
        expect(elements).toBe(0);
        // A player that fails or throws is harmless.
        setRetainPlayer(() => { throw new Error('boom'); });
        expect(() => playRetainCallout()).not.toThrow();
        expect(elements).toBe(0);
    });
});

interface ResumeItem { id: string; node: string | null; file: string; kind: string; model: string }
/** The generation queue: files the catalog lists that are not delivered yet, each with its flow node. */
const RESUME = (JSON.parse(readFileSync('docs/audio/resume_plan.json', 'utf8')) as { items: ResumeItem[] }).items;
const catalogIdOf = new Map(entries.flatMap(([id, entry]) => entry.files.map(file => [file, id] as const)));
const queuedId = (item: ResumeItem) => catalogIdOf.get(item.file.replace(/^public\//, ''));
const QUEUED = [...new Set(RESUME.map(item => queuedId(item)!))];
const RECORDED_ZONES = Object.keys(FIGHT_BED_SPECS) as RecordedBed[];

describe('resume queue (docs/audio/resume_plan.json)', () => {
    it('gives every queued file a flow node and a catalog entry, and replaces no kept file', () => {
        // The queue may be empty (every queued file was delivered on 2026-12-16); then no catalog id may be planned (checked below).
        const nodes = RESUME.map(item => item.node);
        for (const item of RESUME) {
            expect(item.node, item.id).toMatch(/^[A-Za-z0-9]{20}$/);
            const id = queuedId(item);
            expect(id, `${item.file} is not in the catalog`).toBeDefined();
            // A queued file only fills a gap: its sound is new, never one of the kept tracks (the 8 zone loops, the menu theme ...).
            expect(byId.get(id!)!.status, item.id).toBe('new');
        }
        expect(new Set(nodes).size, 'one node per queued file').toBe(nodes.length);
        // Every gap in the catalog is queued, and every file of a queued sound is in the queue or already delivered.
        expect(entries.filter(([id, entry]) => entry.planned && !QUEUED.includes(id)).map(([id]) => id)).toEqual([]);
        const queuedFiles = new Set(RESUME.map(item => item.file.replace(/^public\//, '')));
        for (const id of QUEUED) for (const file of SOUND_CATALOG[id].files) expect(queuedFiles.has(file) || existsSync(join('public', file)), file).toBe(true);
        const kept = new Set(sounds.filter(sound => sound.status === 'existing').flatMap(sound => sound.files));
        expect(RESUME.filter(item => kept.has(item.file.replace(/^public\//, ''))).map(item => item.id)).toEqual([]);
        // Music in the queue is stingers only, so no loop, layer or zone bed is regenerated.
        for (const item of RESUME) if (item.model.startsWith('eleven_music')) expect(item.file, item.id).toMatch(/^public\/audio\/music\/stingers\/mus_stinger_/);
    });

    it('reaches every queued sound from game code', () => {
        const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
            const path = join(dir, name);
            return statSync(path).isDirectory() ? files(path) : /\.ts$/.test(name) ? [path] : [];
        });
        const source = files('src').filter(path => !/soundCatalog\.ts$|audioTypes\.ts$/.test(path)).map(path => readFileSync(path, 'utf8')).join('\n');
        // Ids built from a family or a zone rather than written out: Team Special and projectile families, zone crowds and victory stingers.
        const built = new Set<string>([
            ...PLAYABLE_FIGHTERS.flatMap(fighter => fighterSoundIds(fighter)),
            ...RECORDED_ZONES.flatMap(zone => [zoneCrowd(zone), zoneVictory(zone)]),
        ]);
        const unreached = QUEUED.filter(id => !built.has(id) && !source.includes(`'${id}'`));
        expect(unreached).toEqual([]);
    });

    it('keeps every queued sound that is still missing safe: nothing fetched, nothing thrown, its fallback or silence', async () => {
        const pending = QUEUED.filter(id => SOUND_CATALOG[id].planned);
        const { audio, ctx } = await engine(SOUND_CATALOG);
        audio.prepareFighters([...PLAYABLE_FIGHTERS]);
        audio.requireScopes(ALL_SCOPES);
        await flush();
        for (const id of pending) {
            const entry = SOUND_CATALOG[id];
            if (entry.bus === 'ambience') continue;
            if (entry.bus !== 'music') { expectFallbackVoice(audio, ctx, SOUND_CATALOG, id); continue; }
            // A stinger stays compressed until it plays, so its fallback starts once that decode lands.
            let next: SoundId | undefined = entry.fallback;
            while (next && SOUND_CATALOG[next].planned) next = SOUND_CATALOG[next].fallback;
            ctx.currentTime += 10;
            const before = ctx.sources.length;
            expect(() => audio.playId(id)).not.toThrow();
            await flush();
            const tags = ctx.sources.slice(before).filter(source => source.started).map(source => source.buffer?.tag);
            expect(tags, id).toEqual(next ? [SOUND_CATALOG[next].files[0]] : []);
        }
        // A missing crowd loop leaves the slot empty; the zone bed and the fight carry on.
        for (const zone of RECORDED_ZONES) {
            const crowd = zoneCrowd(zone);
            if (!SOUND_CATALOG[crowd].planned) continue;
            const ambience = { bed: `amb_${zone}` as const, crowd, weather: null };
            expect(() => audio.direct(directive({ bed: zone, ambience }))).not.toThrow();
            await flush();
            audio.direct(directive({ bed: zone, ambience }));
            expect(audio.status().crowd, crowd).toBeNull();
        }
        const pendingFiles = new Set(pending.flatMap(id => SOUND_CATALOG[id].files));
        expect(fetched.filter(path => pendingFiles.has(path))).toEqual([]);
        expect(ctx.state).toBe('running');
    });
});
