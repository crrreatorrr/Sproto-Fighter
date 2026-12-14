/**
 * Sound for the client. Combat effects are recorded clips, decoded before they are needed.
 * Win, lose, round start and the story loop stay synthesised. The front-end menus play a
 * recorded theme and one recorded click. Trenches, City, Yacht, Castle, Verse, Bar, Ranch
 * and Hatchery fights play recorded loops. Presentation only. The simulation never imports this module and
 * nothing here feeds back into combat. Browsers block audio until the player does something,
 * so the context is created (or resumed) on the first key, click or controller press.
 */
import type { SoundName } from './audioEvents';
import type { BedClock, Bus, DuckRequest, LayerId, MusicDirective, Scope, SoundEvent, SoundId } from './audioTypes';
import { COMBAT_SFX_DIR, combatClip, fighterClipPaths, sharedClip, sharedClipPaths } from './combatSfx';
import { SOUND_CATALOG, type SoundCatalogEntry } from './soundCatalog';
import { fighterSoundIds } from './specialFamily';

export type MusicTrack = 'menu' | 'fight' | 'story';
/** Recorded bed for the fight track. Other stages keep the synthesised fight loop. */
export type FightBed = 'synth' | 'trenches' | 'yacht' | 'city' | 'castle' | 'verse' | 'bar' | 'ranch' | 'hatchery';
export type RecordedBed = Exclude<FightBed, 'synth'>;
export interface Volume { master: number; sfx: number; music: number }
export interface PlayOptions { volume?: number; pan?: number; delay?: number; /** Fighter whose team-special recording should play. */ fighterId?: string }

/** 192 bars of 4/4 at 128 BPM. The Trenches fight theme loops for exactly this long. */
export const TRENCHES_LOOP_SECONDS = 360;
/** Priming samples ffmpeg wrote into trenches_fight_loop_6min.mp3 (start time 0.023021 s at 48 kHz). */
export const TRENCHES_ENCODER_DELAY_SAMPLES = 1105;
export const TRENCHES_MUSIC_RATE = 48000;
export const TRENCHES_MUSIC_PATH = 'audio/music/trenches_fight_loop_6min.mp3';
/** 192 bars of 4/4 at 125 BPM. City, Marina and Ranch fight themes each loop for exactly this long. */
export const CITY_LOOP_SECONDS = 368.64;
/** Same 192-bar length as the City theme. The Marina master uses it. */
export const YACHT_LOOP_SECONDS = CITY_LOOP_SECONDS;
/** Same 192-bar length as the City theme. The Ranch master uses it. */
export const RANCH_LOOP_SECONDS = CITY_LOOP_SECONDS;
/** Same 192-bar length as the City theme. The Castle master uses it. */
export const CASTLE_LOOP_SECONDS = CITY_LOOP_SECONDS;
/** Same 192-bar length as the City theme. The Verse master uses it. */
export const VERSE_LOOP_SECONDS = CITY_LOOP_SECONDS;
/** Same 192-bar length as the City theme. The Hatchery master uses it. */
export const HATCHERY_LOOP_SECONDS = CITY_LOOP_SECONDS;
/** 160 bars of 4/4 at 125 BPM. The Bar fight theme loops for exactly this long. */
export const BAR_LOOP_SECONDS = 307.2;
/** 32 bars of 4/4 at 125 BPM. No shipped fight theme uses this length any more. */
export const GROOVE_LOOP_SECONDS = 61.44;
/** The same ffmpeg priming (start time 0.023021 s at 48 kHz) sits on each of those masters. */
export const GROOVE_ENCODER_DELAY_SAMPLES = 1105;
export const GROOVE_MUSIC_RATE = 48000;
/** The Marina master is about 0.4 dB quieter. This trim leaves its true peak under 0 dBFS. */
export const YACHT_TRIM_DB = 0.4;
export const YACHT_TRIM_GAIN = 10 ** (YACHT_TRIM_DB / 20);
/** The Hatchery master is about 0.5 dB louder than the other fight loops. This trim leaves its true peak under 0 dBFS. */
export const HATCHERY_TRIM_DB = -0.5;
export const HATCHERY_TRIM_GAIN = 10 ** (HATCHERY_TRIM_DB / 20);
/** Fade the recorded fight theme in when a fight starts and out when it ends or the player leaves. */
const FIGHT_FADE = .6;
/** Equal-power join used only when a trimmed wrap would click. Eight milliseconds at 48 kHz. */
export const SEAM_CROSSFADE_SECONDS = 0.008;

/** The mix before music was brought forward. A save that still has both of these was never chosen. */
export const PREVIOUS_DEFAULT_VOLUME: Volume = { master: .8, sfx: .9, music: .45 };
/**
 * Music is the bed: +5 dB (0.45 to 0.80). Effects ease back -2.2 dB (0.90 to 0.70).
 * Both stay under 1. The menu theme, every fight loop and the story bed use the music
 * category; UI clicks, hits, blocks, K.O. and the other combat sounds use the effects category.
 */
export const DEFAULT_VOLUME: Volume = { master: .8, sfx: .7, music: .8 };
/** Written with a save. An older save upgrades only when its music and effects are still the previous defaults. */
export const AUDIO_MIX_VERSION = 2;
export const AUDIO_SETTINGS_KEY = 'sproto-arena-audio';
/**
 * Effects-bus compressor. These are the previous output-limiter settings, moved onto effects
 * so a louder music bed is not squeezed. Stacked hits still meet this curve instead of clipping.
 */
export const SFX_LIMIT = { threshold: -10, knee: 30, ratio: 8, attack: .003, release: .15 } as const;
/**
 * Output ceiling above the music bed. A full-scale loop at the default mix lands near -3.5 dB,
 * under the knee, so the score stays linear. Only a sum that clears the knee is held under 0 dB.
 */
export const OUTPUT_LIMIT = { threshold: -1, knee: 2, ratio: 20, attack: .002, release: .05 } as const;
/** Static dynamics-compressor curve, in dB. The same knee the Web Audio node applies. */
export function limitDb(inputDb: number, limit: { threshold: number; knee: number; ratio: number } = SFX_LIMIT): number {
    const slope = 1 / limit.ratio;
    if (!(limit.knee > 0)) return inputDb <= limit.threshold ? inputDb : limit.threshold + (inputDb - limit.threshold) * slope;
    const half = limit.knee / 2, start = limit.threshold - half;
    if (inputDb <= start) return inputDb;
    const end = limit.threshold + half;
    if (inputDb >= end) return limit.threshold + (inputDb - limit.threshold) * slope;
    const into = inputDb - start;
    return inputDb + (slope - 1) * into * into / (2 * limit.knee);
}
/** 30 bars of 4/4 at 125 BPM. The menu theme loops for exactly this long. */
export const MENU_LOOP_SECONDS = 57.6;
/** Priming samples ffmpeg wrote into menu_theme_loop.mp3 (start time 0.023021s at 48 kHz). */
export const MENU_ENCODER_DELAY_SAMPLES = 1105;
export const MENU_MUSIC_RATE = 48000;
export const MENU_MUSIC_PATH = 'audio/music/menu_theme_loop.mp3';
export const UI_SELECT_PATH = 'audio/sfx/ui_select.mp3';
/** The click peaks near 0.21. This brings one press up beside the other effects. */
const UI_SELECT_GAIN = 3.2;
/** Fade the menu theme out when a fight (or anything outside the menus) takes over. */
const MENU_FADE_OUT = .45;

const clamp01 = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
const nearGain = (value: number, target: number) => Math.abs(value - target) < 1e-3;
/**
 * Stored volumes, tolerant of a missing or damaged entry.
 * A save from the previous mix that still has that mix's music and effects (the player never
 * moved those sliders) takes the new balance. A value they chose, including choosing the old
 * numbers again after this mix, is left as stored.
 */
export function readVolume(raw: string | null | undefined): Volume {
    try {
        const saved = raw ? JSON.parse(raw) : null;
        const master = clamp01(saved?.master, DEFAULT_VOLUME.master);
        let sfx = clamp01(saved?.sfx, DEFAULT_VOLUME.sfx);
        let music = clamp01(saved?.music, DEFAULT_VOLUME.music);
        const mix = typeof saved?.mix === 'number' && Number.isFinite(saved.mix) ? saved.mix : 0;
        if (mix < AUDIO_MIX_VERSION && nearGain(sfx, PREVIOUS_DEFAULT_VOLUME.sfx) && nearGain(music, PREVIOUS_DEFAULT_VOLUME.music)) {
            sfx = DEFAULT_VOLUME.sfx;
            music = DEFAULT_VOLUME.music;
        }
        return { master, sfx, music };
    } catch { return { ...DEFAULT_VOLUME }; }
}

/**
 * Trim MP3 encoder padding so a recorded loop lasts `loopSeconds`.
 * Chrome's decodeAudioData (and ffmpeg) drop the priming delay and one trailing MP3 frame,
 * leaving a short tail after the musical length. A decoder that keeps the priming has those
 * samples at the head (1105 at 48 kHz). When the buffer is at least one delay longer than
 * the loop, that head is skipped. Otherwise the loop starts at 0 and the tail is cut.
 */
export function sampleLoopRegion(bufferLength: number, sampleRate: number, loopSeconds: number, encoderDelaySamples: number, nominalRate: number): { loopStart: number; loopEnd: number } {
    const rate = sampleRate > 0 ? sampleRate : nominalRate;
    const loopSamples = Math.round(loopSeconds * rate);
    const delaySamples = Math.round(encoderDelaySamples * rate / nominalRate);
    const length = Math.max(0, Math.floor(bufferLength));
    const extra = length - loopSamples;
    const head = extra >= delaySamples ? delaySamples : 0;
    const end = Math.min(length, head + loopSamples);
    return { loopStart: head / rate, loopEnd: end / rate };
}
/** Menu theme: 57.6 s, priming skipped only when the decoder kept it. */
export const menuLoopRegion = (bufferLength: number, sampleRate: number) =>
    sampleLoopRegion(bufferLength, sampleRate, MENU_LOOP_SECONDS, MENU_ENCODER_DELAY_SAMPLES, MENU_MUSIC_RATE);
export const trenchesLoopRegion = (bufferLength: number, sampleRate: number) =>
    sampleLoopRegion(bufferLength, sampleRate, TRENCHES_LOOP_SECONDS, TRENCHES_ENCODER_DELAY_SAMPLES, TRENCHES_MUSIC_RATE);

export interface FightBedSpec {
    path: string;
    loopSeconds: number;
    encoderDelaySamples: number;
    sampleRate: number;
    /** Linear multiplier on the music slider. 1 leaves the master as delivered. */
    gain: number;
}
export const FIGHT_BED_SPECS: Record<RecordedBed, FightBedSpec> = {
    trenches: { path: TRENCHES_MUSIC_PATH, loopSeconds: TRENCHES_LOOP_SECONDS, encoderDelaySamples: TRENCHES_ENCODER_DELAY_SAMPLES, sampleRate: TRENCHES_MUSIC_RATE, gain: 1 },
    yacht: { path: 'audio/music/yacht_groove_loop_6min.mp3', loopSeconds: YACHT_LOOP_SECONDS, encoderDelaySamples: GROOVE_ENCODER_DELAY_SAMPLES, sampleRate: GROOVE_MUSIC_RATE, gain: YACHT_TRIM_GAIN },
    city: { path: 'audio/music/city_house_loop_6min.mp3', loopSeconds: CITY_LOOP_SECONDS, encoderDelaySamples: GROOVE_ENCODER_DELAY_SAMPLES, sampleRate: GROOVE_MUSIC_RATE, gain: 1 },
    castle: { path: 'audio/music/castle_vampire_loop_6min.mp3', loopSeconds: CASTLE_LOOP_SECONDS, encoderDelaySamples: GROOVE_ENCODER_DELAY_SAMPLES, sampleRate: GROOVE_MUSIC_RATE, gain: 1 },
    verse: { path: 'audio/music/verse_alien_loop_6min.mp3', loopSeconds: VERSE_LOOP_SECONDS, encoderDelaySamples: GROOVE_ENCODER_DELAY_SAMPLES, sampleRate: GROOVE_MUSIC_RATE, gain: 1 },
    bar: { path: 'audio/music/bar_rock_loop_5min.mp3', loopSeconds: BAR_LOOP_SECONDS, encoderDelaySamples: GROOVE_ENCODER_DELAY_SAMPLES, sampleRate: GROOVE_MUSIC_RATE, gain: 1 },
    ranch: { path: 'audio/music/ranch_country_loop_6min.mp3', loopSeconds: RANCH_LOOP_SECONDS, encoderDelaySamples: GROOVE_ENCODER_DELAY_SAMPLES, sampleRate: GROOVE_MUSIC_RATE, gain: 1 },
    hatchery: { path: 'audio/music/hatchery_alien_loop_6min.mp3', loopSeconds: HATCHERY_LOOP_SECONDS, encoderDelaySamples: GROOVE_ENCODER_DELAY_SAMPLES, sampleRate: GROOVE_MUSIC_RATE, gain: HATCHERY_TRIM_GAIN },
};
/** The long fight files. One decoded buffer is kept: the stage that is selected. */
const LONG_FIGHT_BEDS = new Set<RecordedBed>(['trenches', 'city', 'yacht', 'ranch', 'castle', 'bar', 'verse', 'hatchery']);
/** Menu zone id to fight bed. City's zone is `circuit` and Castle's is `throne`. */
const ZONE_BEDS: Record<string, FightBed> = { trenches: 'trenches', yacht: 'yacht', circuit: 'city', throne: 'castle', verse: 'verse', bar: 'bar', ranch: 'ranch', hatchery: 'hatchery' };
export function fightBedForZone(zone: string): FightBed {
    return ZONE_BEDS[zone] ?? 'synth';
}
export function isRecordedBed(bed: FightBed): bed is RecordedBed {
    return Object.prototype.hasOwnProperty.call(FIGHT_BED_SPECS, bed);
}
export function fightBedLoopRegion(bed: RecordedBed, bufferLength: number, sampleRate: number): { loopStart: number; loopEnd: number } {
    const spec = FIGHT_BED_SPECS[bed];
    return sampleLoopRegion(bufferLength, sampleRate, spec.loopSeconds, spec.encoderDelaySamples, spec.sampleRate);
}

/**
 * A wrap step well above the groove's own sample-to-sample motion is a click.
 * Quiet zero-crossing seams (Trenches, City, Marina, Ranch, Castle, Bar, Verse, Hatchery) stay under the floor.
 */
export function seamIsClick(jump: number, p95: number): boolean {
    return jump > 0.02 && jump > p95 * 2.5 + 1e-4;
}
/**
 * Ramp the wrap step out over `fade` samples so the last sample equals the first.
 * Mixing the head waveform in would play the attack twice; this only removes the click.
 */
export function crossfadeChannel(channel: { [index: number]: number; length: number }, start: number, end: number, fade: number): void {
    const width = Math.max(0, Math.min(Math.floor(fade), Math.floor((end - start) / 2)));
    if (width < 2 || start < 0 || end > channel.length) return;
    const delta = channel[start] - channel[end - 1];
    for (let i = 0; i < width; i++) channel[end - width + i] += delta * ((i + 1) / width);
}
/** Returns true when a channel was crossfaded. Clean seams are left untouched. */
export function softenLoopSeam(buffer: { numberOfChannels: number; sampleRate: number; getChannelData: (channel: number) => Float32Array }, region: { loopStart: number; loopEnd: number }): boolean {
    const rate = buffer.sampleRate > 0 ? buffer.sampleRate : GROOVE_MUSIC_RATE;
    const start = Math.round(region.loopStart * rate), end = Math.round(region.loopEnd * rate);
    if (end - start < 8) return false;
    let softened = false;
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const data = buffer.getChannelData(channel);
        if (end > data.length || start < 0) continue;
        const jump = Math.abs(data[start] - data[end - 1]);
        const window = Math.min(2000, end - start - 1);
        const deltas: number[] = [];
        for (let i = end - window; i < end; i++) deltas.push(Math.abs(data[i] - data[i - 1]));
        deltas.sort((a, b) => a - b);
        const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? 0;
        if (!seamIsClick(jump, p95)) continue;
        crossfadeChannel(data, start, end, Math.round(SEAM_CROSSFADE_SECONDS * rate));
        softened = true;
    }
    return softened;
}

export interface MusicCueInput {
    feedbackHold: boolean;
    selectionOpen: boolean;
    storyOpen: boolean;
    /** Result screen, with no story cinematic still playing. */
    fightOver: boolean;
    bed: FightBed;
    /**
     * Story mode: the next fight (a retry, the next bout, or the next rival) is in the same zone.
     * The fight loop keeps playing through the result screen and the load, so the song never restarts.
     */
    carryFight?: boolean;
}
/** Which bed and track to play. Menus win over the story map, and the map wins over a finished fight. */
export function fightMusicCue(input: MusicCueInput): { track: MusicTrack | null; bed: FightBed } {
    const bed = input.bed;
    if (input.feedbackHold) return { track: null, bed };
    if (input.selectionOpen) return { track: 'menu', bed };
    if (input.carryFight) return { track: 'fight', bed };
    if (input.storyOpen) return { track: 'story', bed };
    if (input.fightOver) return { track: null, bed };
    return { track: 'fight', bed };
}

// ---------------------------------------------------------------------------------------------
// Engine v2 (docs/audio/SOUND_ARCHITECTURE.md §2): buses, catalog clips, the music directive.
// ---------------------------------------------------------------------------------------------

/** Ambience follows the effects slider, 5.2 dB under it: the beds are mastered at −24 LUFS. */
export const AMB_TRIM = .55;
/** Announcer and character lines follow the effects slider, slightly under it. */
export const VOICE_TRIM = .9;
/** panFor's ±0.8 becomes ±0.6 on catalog sounds. */
export const PAN_SCALE = .75;
/** The recorded story-map loop: 28 bars of 4/4 at 125 BPM. */
export const STORY_LOOP_SECONDS = 53.76;
export const STORY_TRIM = 1;
/** Zone ambience, crowd and weather loops. They decode to 1,368,000 samples at 48 kHz. */
export const AMBIENCE_LOOP_SECONDS = 28.5;
/** Intensity layers are 8 bars long. Every bed is a whole number of them. */
export const LAYER_BARS = 8;
export const CLIP_ENCODER_DELAY_SAMPLES = 1105;
/** Tempo of each recorded fight bed. */
export const BED_BPM: Record<RecordedBed, number> = { trenches: 128, city: 125, yacht: 125, castle: 125, verse: 125, bar: 125, ranch: 125, hatchery: 125 };
/** Fight bed to stage zone id (the catalog scopes use zone ids). */
export const BED_ZONES: Record<RecordedBed, string> = { trenches: 'trenches', city: 'circuit', yacht: 'yacht', castle: 'throne', verse: 'verse', bar: 'bar', ranch: 'ranch', hatchery: 'hatchery' };
/** Voices playing at once on each bus. A full bus steals its oldest voice of equal or lower priority. */
export const BUS_LIMITS: Record<Bus, number> = { sfx: 24, ui: 6, voice: 2, ambience: 3, music: 2 };
/** Any voice-bus line dips the music this far for its length. */
export const VOICE_DUCK = { db: -6, attack: .03, release: .3 } as const;
/** An entry with `duck: 'impact'` dips the music briefly, at most once per `gap`. */
export const IMPACT_DUCK = { db: -4, attack: .01, hold: .25, release: .3, gap: .4 } as const;
/** After a K.O. the killing blow rings: new effects under this priority are dropped for `seconds`. */
export const KO_GATE = { seconds: .3, priority: 60 } as const;
/** The heartbeat loop sits this far under its catalog gain. */
export const HEARTBEAT_TRIM_DB = -9;
const AMBIENCE_FADE_IN = 1.5, AMBIENCE_FADE_OUT = 1, LAYER_RAMP = .25, STEAL_FADE = .02, DEDUPE_SECONDS = .03, MAX_CLIP_DECODES = 2;
export const dbToGain = (db: number) => 10 ** (db / 20);
const gainToDb = (gain: number) => gain > 1e-6 ? Math.round(20 * Math.log10(gain) * 100) / 100 : -120;

/** Loop region of a catalog clip. A buffer whose length does not match the catalog loops whole. */
export function clipLoopRegion(entry: Pick<SoundCatalogEntry, 'loop'>, bufferLength: number, sampleRate: number): { loopStart: number; loopEnd: number } {
    const rate = sampleRate > 0 ? sampleRate : GROOVE_MUSIC_RATE;
    const whole = { loopStart: 0, loopEnd: Math.max(0, bufferLength) / rate };
    if (!entry.loop) return whole;
    const { seconds, encoderDelaySamples } = entry.loop;
    const duration = bufferLength / rate, delay = encoderDelaySamples / GROOVE_MUSIC_RATE;
    // A loop measured from the file (the heartbeat) may not match the processed clip: loop all of it.
    if (!entry.loop.bpm && Math.abs(duration - seconds) > .25 && Math.abs(duration - seconds - delay) > .25) return whole;
    return sampleLoopRegion(bufferLength, sampleRate, seconds, encoderDelaySamples, GROOVE_MUSIC_RATE);
}

/**
 * The first bar boundary at least `lookahead` seconds after `now` on the bed's clock.
 * `index` counts bars from the loop downbeat (it may equal the bar count at the wrap).
 */
export function nextBedBar(clock: BedClock, now: number, lookahead = .05): { at: number; index: number; bar: number } {
    const bar = 60 / clock.bpm * clock.beatsPerBar, length = clock.loopEnd - clock.loopStart;
    const pos = length > 0 ? (((now - clock.startedAt) % length) + length) % length : 0;
    let index = Math.floor(pos / bar + 1e-6) + 1, at = now + (index * bar - pos);
    if (at - now < lookahead) { index++; at += bar; }
    return { at, index, bar };
}
/**
 * Where an 8-bar intensity layer starts so it stays phase-locked to the bed: at bed bar `index`,
 * `offset` seconds into the layer (in the layer's own time) at `rate` (a 125 BPM layer on a 128 BPM bed runs at 128/125).
 */
export function layerEntry(clock: BedClock, now: number, layerBpm: number, lookahead = .05): { at: number; offset: number; rate: number; index: number } {
    const { at, index } = nextBedBar(clock, now, lookahead);
    const layerBar = 60 / layerBpm * clock.beatsPerBar;
    return { at, index, offset: (index % LAYER_BARS) * layerBar, rate: clock.bpm / layerBpm };
}

/** How the clip loader keeps a file. */
type ClipPolicy = 'legacy' | 'resident' | 'stinger' | 'wanted';
/** combat/ clips and the menu click have their own loaders; a stinger keeps its bytes and decodes when played; a weather bed decodes only while directed. */
function clipPolicy(path: string, entry: SoundCatalogEntry): ClipPolicy {
    if (path.startsWith(COMBAT_SFX_DIR) || path === UI_SELECT_PATH) return 'legacy';
    if (entry.scope === 'weather') return 'wanted';
    if (entry.bus === 'music' && !entry.loop) return 'stinger';
    return 'resident';
}

export interface CreateAudioOptions {
    /** The clip table. Tests pass one with every new file planned. */
    catalog?: Readonly<Record<SoundId, SoundCatalogEntry>>;
    /** Variation source (pitch, gain, variants). */
    random?: () => number;
}

const assetUrl = (path: string): string => {
    const base = typeof document === 'undefined' ? '/' : ((document.querySelector?.('meta[name="sproto-asset-base"]') as HTMLMetaElement | null)?.content || '/');
    return base + path.replace(/^\/+/, '');
};

type Voice = (ctx: AudioContext, out: AudioNode, at: number) => void;
type Wave = OscillatorType;
/** One oscillator with a pitch slide and a short percussive envelope. */
function tone(ctx: AudioContext, out: AudioNode, at: number, wave: Wave, from: number, to: number, length: number, level: number, attack = .004): void {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at); osc.stop(at + length + .02);
}
let noiseBuffer: AudioBuffer | null = null;
/** Filtered noise: the body of every impact and swing. The filter sweeps from `from` to `to`. */
function noise(ctx: AudioContext, out: AudioNode, at: number, type: BiquadFilterType, from: number, to: number, length: number, level: number, q = 1): void {
    if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        // A fixed sequence, so every session sounds the same.
        let seed = 22222;
        for (let i = 0; i < data.length; i++) { seed = seed * 16807 % 2147483647; data[i] = seed / 1073741823.5 - 1; }
    }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noiseBuffer; source.loop = true;
    filter.type = type; filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + .005);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(at, (at * 7919) % .9); source.stop(at + length + .02);
}
const notes = (ctx: AudioContext, out: AudioNode, at: number, wave: Wave, pitches: number[], step: number, level: number) =>
    pitches.forEach((pitch, i) => tone(ctx, out, at + i * step, wave, pitch, pitch, step * 1.6, level));

const UI_SOUNDS = new Set<SoundName>(['menuMove', 'menuConfirm', 'menuBack']);
/** A delivered catalog click replaces the shared one for these names. */
const UI_NAME_IDS: Partial<Record<SoundName, SoundId>> = { menuMove: 'ui_cursor', menuConfirm: 'ui_confirm', menuBack: 'ui_back' };

/** Every sound the game can ask for. tests/audio-events.test.ts checks the list is complete. */
export const SOUND_VOICES: Record<SoundName, Voice> = {
    hitLight: (c, o, t) => { noise(c, o, t, 'bandpass', 2200, 700, .06, .5, 1.2); tone(c, o, t, 'sine', 240, 120, .06, .5); },
    hitMedium: (c, o, t) => { noise(c, o, t, 'bandpass', 1600, 420, .1, .6, 1); tone(c, o, t, 'triangle', 190, 80, .1, .7); },
    hitHeavy: (c, o, t) => { noise(c, o, t, 'lowpass', 3200, 180, .2, .8); tone(c, o, t, 'sine', 150, 42, .22, 1); tone(c, o, t, 'square', 90, 60, .05, .25); },
    hitSpecial: (c, o, t) => { noise(c, o, t, 'lowpass', 4200, 160, .3, .8); tone(c, o, t, 'sine', 170, 38, .32, 1); tone(c, o, t, 'sawtooth', 320, 960, .22, .3); },
    block: (c, o, t) => { tone(c, o, t, 'square', 940, 700, .05, .28); noise(c, o, t, 'highpass', 3000, 5000, .04, .3); },
    justDefend: (c, o, t) => { tone(c, o, t, 'sine', 1320, 1320, .18, .4); tone(c, o, t + .03, 'sine', 1980, 1980, .2, .3); },
    throw: (c, o, t) => { noise(c, o, t, 'bandpass', 320, 1300, .16, .5, 1.5); tone(c, o, t + .12, 'sine', 130, 55, .14, .7); },
    tech: (c, o, t) => { tone(c, o, t, 'square', 620, 1240, .07, .3); tone(c, o, t + .08, 'square', 620, 1240, .07, .3); },
    whooshLight: (c, o, t) => noise(c, o, t, 'bandpass', 900, 2600, .07, .22, 2),
    whooshMedium: (c, o, t) => noise(c, o, t, 'bandpass', 600, 2200, .11, .28, 2),
    whooshHeavy: (c, o, t) => noise(c, o, t, 'bandpass', 320, 1800, .17, .36, 1.6),
    shot: (c, o, t) => { tone(c, o, t, 'sawtooth', 760, 190, .16, .3); noise(c, o, t, 'bandpass', 2400, 900, .1, .2, 2); },
    shotImpact: (c, o, t) => { noise(c, o, t, 'bandpass', 1000, 500, .11, .5, 1.4); tone(c, o, t, 'sine', 320, 100, .12, .5); },
    ko: (c, o, t) => { tone(c, o, t, 'sine', 120, 28, .7, 1); noise(c, o, t, 'lowpass', 2600, 90, .6, .7); tone(c, o, t, 'sawtooth', 440, 110, .45, .3); },
    roundStart: (c, o, t) => notes(c, o, t, 'square', [440, 660], .12, .25),
    win: (c, o, t) => notes(c, o, t, 'triangle', [523.25, 659.25, 783.99, 1046.5], .11, .45),
    lose: (c, o, t) => notes(c, o, t, 'triangle', [392, 329.63, 261.63, 220], .15, .4),
    menuMove: (c, o, t) => tone(c, o, t, 'square', 660, 660, .035, .14),
    menuConfirm: (c, o, t) => notes(c, o, t, 'square', [660, 990], .06, .18),
    menuBack: (c, o, t) => notes(c, o, t, 'square', [440, 330], .06, .18),
    dash: (c, o, t) => noise(c, o, t, 'bandpass', 500, 3000, .12, .22, 1.2),
    charge: (c, o, t) => notes(c, o, t, 'sine', [880, 1108.73, 1318.51], .07, .3),
    teamSpecial: (c, o, t) => { tone(c, o, t, 'sawtooth', 200, 1200, .42, .35, .05); noise(c, o, t, 'bandpass', 400, 4000, .42, .3, 1); },
};

/** Step-sequenced loops. A row is one bar of sixteenth notes; 0 is a rest, other numbers are semitones above the root. */
interface Song { bpm: number; root: number; bass: number[]; lead: number[]; hat: number[]; leadWave: Wave; bassWave: Wave }
const _ = 0;
export const SONGS: Record<MusicTrack, Song> = {
    menu: { bpm: 92, root: 110, bassWave: 'triangle', leadWave: 'sine',
        bass: [1, _, _, _, _, _, 1, _, 8, _, _, _, _, _, 8, _, 6, _, _, _, _, _, 6, _, 4, _, _, _, 8, _, _, _],
        lead: [13, _, 16, _, 20, _, 16, _, 13, _, 16, _, 20, _, 25, _, 11, _, 14, _, 18, _, 14, _, 9, _, 13, _, 16, _, 20, _],
        hat: [_, _, _, _, 1, _, _, _, _, _, _, _, 1, _, _, _] },
    fight: { bpm: 138, root: 82.41, bassWave: 'sawtooth', leadWave: 'square',
        bass: [1, _, 1, 1, _, 1, _, 1, 1, _, 1, 1, _, 1, 4, _, 6, _, 6, 6, _, 6, _, 6, 8, _, 8, 8, _, 11, 8, _],
        lead: [25, _, _, 28, _, _, 30, _, 32, _, 30, _, 28, _, _, _, 30, _, _, 33, _, _, 35, _, 32, _, 30, _, 28, _, 25, _],
        hat: [1, _, 1, _, 2, _, 1, _, 1, _, 1, 1, 2, _, 1, _] },
    story: { bpm: 104, root: 98, bassWave: 'triangle', leadWave: 'triangle',
        bass: [1, _, _, _, 8, _, _, _, 5, _, _, _, 8, _, _, _, 3, _, _, _, 10, _, _, _, 6, _, _, _, 8, _, _, _],
        lead: [13, _, _, 17, _, _, 20, _, 25, _, _, 20, _, 17, _, _, 15, _, _, 18, _, _, 22, _, 20, _, 18, _, 15, _, _, _],
        hat: [_, _, 1, _, _, _, 1, _, _, _, 1, _, _, _, 1, 1] },
};
const semitone = (root: number, step: number) => root * 2 ** ((step - 1) / 12);

interface AudioWindow { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
export function createAudio(storage: Pick<Storage, 'getItem' | 'setItem'> | null = null, options: CreateAudioOptions = {}) {
    const catalog = options.catalog ?? SOUND_CATALOG;
    const random = options.random ?? Math.random;
    let ctx: AudioContext | null = null, master: GainNode | null = null, sfx: GainNode | null = null, musicBus: GainNode | null = null;
    // Engine v2 buses (§2.1). The beds sum into bedSum, which is ducked and filtered; stingers join after that.
    let sfxLimiter: DynamicsCompressorNode | null = null, bedSum: GainNode | null = null, duckScene: GainNode | null = null, duckSceneHit: GainNode | null = null;
    let bedLowpass: BiquadFilterNode | null = null, musicMix: GainNode | null = null, duckVoice: GainNode | null = null, duckImpact: GainNode | null = null;
    let stingerGain: GainNode | null = null, storyLevel: GainNode | null = null, layerLevel: GainNode | null = null;
    let ambienceBus: GainNode | null = null, ambSustain: GainNode | null = null, ambDuck: GainNode | null = null, uiBus: GainNode | null = null, voiceBus: GainNode | null = null;
    let volume = readVolume((() => { try { return storage?.getItem(AUDIO_SETTINGS_KEY); } catch { return null; } })());
    let track: MusicTrack | null = null, playing: MusicTrack | null = null, step = 0, nextStep = 0, timer: ReturnType<typeof setInterval> | undefined;
    let played = 0, lastSound: SoundName | null = null;
    let menuBuffer: AudioBuffer | null = null, uiBuffer: AudioBuffer | null = null;
    let menuBytes: ArrayBuffer | null = null, uiBytes: ArrayBuffer | null = null;
    let menuSource: AudioBufferSourceNode | null = null, menuGain: GainNode | null = null;
    let menuStarts = 0, samplesRequested = false, menuFailed = false, uiFailed = false, decoding = false;
    /** Menu, click and the shorter fight beds have finished downloading (or failed). */
    let catalogSettled = false;
    let fightBed: FightBed = 'synth';
    let fightSource: AudioBufferSourceNode | null = null, fightFade: GainNode | null = null, fightLevel: GainNode | null = null;
    let playingBuffer: AudioBuffer | null = null;
    let fightStarts = 0;
    const loaded = new Map<RecordedBed, { bytes: ArrayBuffer | null; buffer: AudioBuffer | null; failed: boolean; softened: boolean }>();
    const slot = (bed: RecordedBed) => {
        let row = loaded.get(bed);
        if (!row) { row = { bytes: null, buffer: null, failed: false, softened: false }; loaded.set(bed, row); }
        return row;
    };
    /** A recorded bed that has not failed still owns the fight track, even while its file is loading. */
    const wantsRecorded = (bed: FightBed) => isRecordedBed(bed) && !slot(bed).failed;
    const bedGain = () => isRecordedBed(fightBed) ? FIGHT_BED_SPECS[fightBed].gain : 1;
    const lastAt = new Map<SoundName, number>();
    const combatBytes = new Map<string, ArrayBuffer>(), combatBuffers = new Map<string, AudioBuffer>(), combatFailed = new Set<string>();
    const applyVolume = () => {
        if (!ctx || !master || !sfx || !musicBus) return;
        master.gain.setTargetAtTime(volume.master, ctx.currentTime, .02);
        sfx.gain.setTargetAtTime(volume.sfx, ctx.currentTime, .02);
        // Synthesised beds (the story loop, and a fight whose file never loads) sit on this bus.
        // Recorded menu and stage loops use the same music category, so one default moves every track.
        musicBus.gain.setTargetAtTime(volume.music * .5, ctx.currentTime, .05);
        // Leave a fade-out alone. menuSource is cleared when the fade starts.
        if (menuGain && menuSource) menuGain.gain.setTargetAtTime(volume.music, ctx.currentTime, .05);
        // The fade envelope owns fightFade. fightLevel follows the music slider, including mute, times any per-track trim.
        if (fightLevel && fightSource) fightLevel.gain.setTargetAtTime(volume.music * bedGain(), ctx.currentTime, .05);
        // No new slider: ui and voice follow effects, ambience follows effects under AMB_TRIM, layers, story and stingers follow music.
        const now = ctx.currentTime;
        uiBus?.gain.setTargetAtTime(volume.sfx, now, .02);
        voiceBus?.gain.setTargetAtTime(volume.sfx * VOICE_TRIM, now, .02);
        ambienceBus?.gain.setTargetAtTime(volume.sfx * AMB_TRIM, now, .05);
        storyLevel?.gain.setTargetAtTime(volume.music * STORY_TRIM, now, .05);
        layerLevel?.gain.setTargetAtTime(volume.music, now, .05);
        stingerGain?.gain.setTargetAtTime(volume.music, now, .05);
    };
    function requestSamples(): void {
        if (samplesRequested || typeof fetch !== 'function') return;
        samplesRequested = true;
        const beds = (Object.keys(FIGHT_BED_SPECS) as RecordedBed[]).filter(bed => !LONG_FIGHT_BEDS.has(bed));
        void Promise.all([
            pull(MENU_MUSIC_PATH),
            pull(UI_SELECT_PATH),
            ...beds.map(bed => pull(FIGHT_BED_SPECS[bed].path)),
        ]).then(([menu, click, ...fights]) => {
            menuBytes = menu; uiBytes = click;
            if (!menu) menuFailed = true;
            if (!click) uiFailed = true;
            beds.forEach((bed, index) => rememberBed(bed, fights[index]));
            catalogSettled = true;
            if (ctx) void decodeReady();
        });
        // The shared combat clips start downloading with the menu theme so a hit does not wait on
        // the network. A fight theme (7-9 MB each) waits for its match (prepareBed), and each
        // fighter's own Team Special recording for that fighter (prepareFighters).
        for (const path of sharedClipPaths()) pullClip(path);
    }
    const pull = (path: string) => fetch(assetUrl(path)).then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error(path))).catch(() => null);
    const clipsRequested = new Set<string>();
    function pullClip(path: string): void {
        if (clipsRequested.has(path) || typeof fetch !== 'function') return;
        clipsRequested.add(path);
        void pull(path).then(bytes => {
            if (!bytes) { combatFailed.add(path); return; }
            combatBytes.set(path, bytes);
            if (ctx) void decodeReady();
        });
    }
    function rememberBed(bed: RecordedBed, bytes: ArrayBuffer | null): void {
        const row = slot(bed);
        row.bytes = bytes;
        if (!bytes) row.failed = true;
    }
    const bedRequests = new Set<RecordedBed>();
    /** The theme of the match being loaded (prepareBed): kept even before it becomes the fight bed. */
    let preparedBed: RecordedBed | null = null;
    /** Download one stage's theme. Trenches is 8.6 MB, Bar 7.4 MB and the others 8.8 MB each. */
    function pullBed(bed: RecordedBed): void {
        const row = slot(bed);
        if (row.bytes || row.failed || bedRequests.has(bed) || typeof fetch !== 'function') return;
        bedRequests.add(bed);
        void pull(FIGHT_BED_SPECS[bed].path).then(bytes => {
            bedRequests.delete(bed);
            rememberBed(bed, bytes);
            if (bed !== fightBed && bed !== preparedBed && LONG_FIGHT_BEDS.has(bed)) releaseIdleLongBeds();
            if (ctx) void decodeReady();
        });
    }
    /** A fight needs its theme now (normally prepareBed already started it with the match's art). */
    function wantBed(urgent: boolean): void {
        if (urgent && isRecordedBed(fightBed)) pullBed(fightBed);
    }
    async function decodeBed(bed: RecordedBed): Promise<void> {
        const row = slot(bed);
        if (!ctx || !row.bytes || row.buffer || row.failed) return;
        try { row.buffer = await ctx.decodeAudioData(row.bytes.slice(0)); }
        catch { row.failed = true; }
        // Released while decoding (the stage changed): do not keep ~130 MB of PCM for it.
        if (LONG_FIGHT_BEDS.has(bed) && bed !== fightBed && bed !== preparedBed && !row.bytes) row.buffer = null;
    }
    /** Drop the decoded PCM and the file bytes of six-minute beds other than the selected stage.
     * Returning to one fetches it again, normally from the browser cache. */
    function releaseIdleLongBeds(): void {
        for (const bed of LONG_FIGHT_BEDS) {
            if (bed === fightBed || bed === preparedBed) continue;
            const row = slot(bed);
            if (row.buffer && playingBuffer === row.buffer) continue;
            row.buffer = null;
            row.bytes = null;
            row.softened = false;
        }
    }
    async function decodeReady(): Promise<void> {
        const combatReady = [...combatBytes.keys()].filter(path => !combatBuffers.has(path) && !combatFailed.has(path));
        if (!ctx || decoding) return;
        const beds = (Object.keys(FIGHT_BED_SPECS) as RecordedBed[]).filter(bed => slot(bed).bytes && !slot(bed).buffer && !slot(bed).failed);
        if (!menuBytes && !menuFailed && !uiBytes && !uiFailed && !beds.length && combatReady.length === 0) return;
        // Each long bed is about 118–142 MB of stereo float. All eight together are about
        // 1.1 GB, so only the selected stage is decoded. The others keep their files.
        const longUrgent = (bed: RecordedBed) => track === 'fight' && fightBed === bed;
        const holdLong = (bed: RecordedBed) => {
            const row = slot(bed);
            return bed === fightBed && LONG_FIGHT_BEDS.has(bed) && !longUrgent(bed) && !catalogSettled && !!row.bytes && !row.buffer && !row.failed;
        };
        // Held across the awaits so a second unlock cannot start a second copy of a loop.
        decoding = true;
        try {
            if (menuBytes && !menuBuffer && !menuFailed) {
                try { menuBuffer = await ctx.decodeAudioData(menuBytes.slice(0)); }
                catch { menuFailed = true; }
            }
            if (uiBytes && !uiBuffer && !uiFailed) {
                try { uiBuffer = await ctx.decodeAudioData(uiBytes.slice(0)); }
                catch { uiFailed = true; }
            }
            for (const bed of beds) {
                if (LONG_FIGHT_BEDS.has(bed) && !longUrgent(bed)) continue;
                await decodeBed(bed);
            }
            // Start the loops before the combat clips, so a long decode does not hold the theme.
            if (track === 'menu') ensureMenu();
            if (track === 'fight') ensureFight();
            for (const path of combatReady) {
                const bytes = combatBytes.get(path);
                if (!bytes || combatBuffers.has(path) || combatFailed.has(path)) continue;
                try { combatBuffers.set(path, await ctx.decodeAudioData(bytes.slice(0))); }
                catch { combatFailed.add(path); }
            }
            for (const bed of LONG_FIGHT_BEDS) {
                if (bed !== fightBed || holdLong(bed) || longUrgent(bed)) continue;
                await decodeBed(bed);
            }
            releaseIdleLongBeds();
            if (track === 'fight') ensureFight();
        } finally { decoding = false; }
        const moreCombat = [...combatBytes.keys()].some(path => !combatBuffers.has(path) && !combatFailed.has(path));
        const menuWaiting = !!menuBytes && !menuBuffer && !menuFailed;
        const uiWaiting = !!uiBytes && !uiBuffer && !uiFailed;
        const bedsWaiting = (Object.keys(FIGHT_BED_SPECS) as RecordedBed[]).some(bed => {
            const row = slot(bed);
            if (!row.bytes || row.buffer || row.failed) return false;
            // Only the selected stage's long file is decoded. The others stay compressed.
            if (LONG_FIGHT_BEDS.has(bed) && (bed !== fightBed || (track !== 'fight' && !catalogSettled))) return false;
            return true;
        });
        if (moreCombat || menuWaiting || uiWaiting || bedsWaiting) { void decodeReady(); return; }
        if (track === 'menu') ensureMenu();
        if (track === 'fight') ensureFight();
    }
    /** One decoded combat clip through the effects bus. `level` may exceed 1 for a quiet file. */
    function playCombat(buffer: AudioBuffer, at: number, level: number, pan: number): void {
        if (!ctx || !sfx) return;
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.value = level;
        source.connect(gain);
        let out: AudioNode = gain;
        if (pan && typeof ctx.createStereoPanner === 'function') {
            const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, pan));
            gain.connect(panner); out = panner;
        }
        out.connect(sfx);
        source.start(at);
    }
    /** Create or resume the context. Returns false where Web Audio is missing or still blocked. */
    function unlock(): boolean {
        if (typeof window === 'undefined') return false;
        if (!ctx) {
            const Context = (window as unknown as AudioWindow).AudioContext ?? (window as unknown as AudioWindow).webkitAudioContext;
            if (!Context) return false;
            // The recorded loops are 48 kHz. Playing them at another rate resamples the wrap and can click.
            try { ctx = new Context({ sampleRate: GROOVE_MUSIC_RATE }); }
            catch { try { ctx = new Context(); } catch { return false; } }
            master = ctx.createGain(); sfx = ctx.createGain(); musicBus = ctx.createGain();
            // Effects are limited on their own bus, with the curve that used to sit on the output.
            // Music joins after that, so a stack of hits cannot pump the bed. The ceiling only
            // catches a sum that would clip; the default music level stays under its knee.
            sfxLimiter = ctx.createDynamicsCompressor();
            const ceiling = ctx.createDynamicsCompressor();
            const shape = (node: DynamicsCompressorNode, limit: { threshold: number; knee: number; ratio: number; attack: number; release: number }) => {
                node.threshold.value = limit.threshold; node.knee.value = limit.knee; node.ratio.value = limit.ratio;
                node.attack.value = limit.attack; node.release.value = limit.release;
            };
            shape(sfxLimiter, SFX_LIMIT); shape(ceiling, OUTPUT_LIMIT);
            const gain = (value: number) => { const node = ctx!.createGain(); node.gain.value = value; return node; };
            // Beds (menu, fight, story, layers, synth songs) → bedSum → duckScene → duckSceneHit → low-pass → musicMix.
            // Stingers join musicMix after the scene duck and the filter. musicMix → duckVoice → duckImpact → master.
            bedSum = gain(1); duckScene = gain(1); duckSceneHit = gain(1); musicMix = gain(1); duckVoice = gain(1); duckImpact = gain(1);
            bedLowpass = ctx.createBiquadFilter(); bedLowpass.type = 'lowpass'; bedLowpass.Q.value = .7; bedLowpass.frequency.value = 20000;
            stingerGain = gain(volume.music); storyLevel = gain(volume.music * STORY_TRIM); layerLevel = gain(volume.music);
            ambienceBus = gain(volume.sfx * AMB_TRIM); ambSustain = gain(1); ambDuck = gain(1); uiBus = gain(volume.sfx); voiceBus = gain(volume.sfx * VOICE_TRIM);
            bedSum.connect(duckScene).connect(duckSceneHit).connect(bedLowpass).connect(musicMix);
            stingerGain.connect(musicMix); storyLevel.connect(bedSum); layerLevel.connect(bedSum);
            musicMix.connect(duckVoice).connect(duckImpact).connect(master);
            ambienceBus.connect(ambSustain).connect(ambDuck).connect(master);
            // UI keeps the effects limiter (and so the click's calibration) but none of the ducks.
            uiBus.connect(sfxLimiter);
            voiceBus.connect(master);
            sfx.connect(sfxLimiter); sfxLimiter.connect(master); musicBus.connect(bedSum); master.connect(ceiling).connect(ctx.destination);
            master.gain.value = volume.master; sfx.gain.value = volume.sfx; musicBus.gain.value = volume.music * .5;
        }
        // A hidden tab stays suspended until it is shown again (setHidden).
        const pending = ctx.state === 'suspended' && !hidden ? ctx.resume().then(() => undefined, () => undefined) : Promise.resolve();
        void pending.then(() => { void decodeReady(); decodeClips(); applyLoops(); });
        if (track === 'menu') ensureMenu();
        else if (track === 'fight') ensureFight();
        else if (track === 'story' && ensureStory()) { /* recorded story loop */ }
        else if (track && !timer) startMusic();
        return ctx.state === 'running';
    }
    /** One overlapping copy of the recorded click. The three menu names share it. */
    function playUi(name: SoundName, at: number, level: number): void {
        if (!ctx || !sfx) return;
        // A delivered ui_cursor / ui_confirm / ui_back replaces the shared click for its name.
        const id = UI_NAME_IDS[name];
        const entry = id ? catalog[id] : undefined;
        if (id && entry && !entry.planned && entry.files.every(path => path !== UI_SELECT_PATH) && startClip(id, entry, { volume: level }, at)) return;
        if (uiBuffer) {
            const source = ctx.createBufferSource(), gain = ctx.createGain();
            source.buffer = uiBuffer;
            gain.gain.value = UI_SELECT_GAIN * level;
            source.connect(gain).connect(sfx);
            source.start(at);
            return;
        }
        const gain = ctx.createGain();
        gain.gain.value = level;
        gain.connect(sfx);
        SOUND_VOICES[name](ctx, gain, at);
    }
    function play(name: SoundName, options: PlayOptions = {}): void {
        if (!ctx || !sfx || ctx.state !== 'running' || volume.master * volume.sfx <= 0) return;
        const at = ctx.currentTime + (options.delay ?? 0);
        const level = Math.max(0, Math.min(1.5, options.volume ?? 1));
        // Menu clicks retrigger freely. A new press must not cut off or wait out the last one.
        if (UI_SOUNDS.has(name)) { playUi(name, at, level); played++; lastSound = name; return; }
        // The same combat sound twice inside 30 ms (both fighters trading) is one sound.
        if (!options.delay && at - (lastAt.get(name) ?? -1) < .03) return;
        lastAt.set(name, at);
        let clip = combatClip(name, options.fighterId);
        if (clip && !combatBuffers.has(clip.path)) {
            // A fighter's own recording that is still loading: the shared clip stands in.
            if (options.fighterId) pullClip(clip.path);
            const shared = sharedClip(name);
            if (shared && combatBuffers.has(shared.path)) clip = shared;
        }
        const buffer = clip ? combatBuffers.get(clip.path) : undefined;
        if (clip && buffer) {
            // Per-clip gain sits after the cue level. The bus limiter keeps a boosted file from clipping.
            playCombat(buffer, at, level * clip.gain, options.pan ?? 0);
            played++; lastSound = name;
            return;
        }
        const gain = ctx.createGain(); gain.gain.value = level;
        let out: AudioNode = gain;
        if (options.pan && typeof ctx.createStereoPanner === 'function') {
            const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, options.pan));
            gain.connect(panner); out = panner;
        }
        out.connect(sfx);
        SOUND_VOICES[name](ctx, gain, at);
        played++; lastSound = name;
    }
    function scheduleStep(song: Song, index: number, at: number): void {
        if (!ctx || !musicBus) return;
        const sixteenth = 60 / song.bpm / 4;
        const bass = song.bass[index % song.bass.length], lead = song.lead[index % song.lead.length], hat = song.hat[index % song.hat.length];
        if (bass) tone(ctx, musicBus, at, song.bassWave, semitone(song.root, bass), semitone(song.root, bass), sixteenth * 1.8, .32, .01);
        if (lead) tone(ctx, musicBus, at, song.leadWave, semitone(song.root, lead), semitone(song.root, lead), sixteenth * 1.5, .14, .01);
        if (hat) noise(ctx, musicBus, at, 'highpass', hat === 2 ? 1800 : 6000, hat === 2 ? 900 : 7000, hat === 2 ? .09 : .03, hat === 2 ? .22 : .1);
    }
    function stopFightSample(fade: number): void {
        fightClock = null;
        stopLayer(fade);
        if (!fightSource || !fightFade || !ctx) { fightSource = null; fightFade = null; fightLevel = null; playingBuffer = null; return; }
        const source = fightSource, fadeNode = fightFade;
        fightSource = null; fightFade = null; fightLevel = null; playingBuffer = null;
        const now = ctx.currentTime;
        fadeNode.gain.cancelScheduledValues(now);
        fadeNode.gain.setValueAtTime(Math.max(0, Math.min(1, fadeNode.gain.value)), now);
        try {
            if (fade <= 0) source.stop();
            else { fadeNode.gain.linearRampToValueAtTime(0, now + fade); source.stop(now + fade + .02); }
        } catch { /* already stopped */ }
    }
    /** Start the recorded fight loop once, faded in. Calling it again while it plays does not restart it. */
    function startFightSample(): void {
        if (!ctx || !master || fightSource || track !== 'fight' || !isRecordedBed(fightBed) || ctx.state !== 'running') return;
        const row = slot(fightBed);
        if (!row.buffer) return;
        const region = fightBedLoopRegion(fightBed, row.buffer.length, row.buffer.sampleRate);
        if (!(region.loopEnd > region.loopStart)) return;
        if (!row.softened) { softenLoopSeam(row.buffer, region); row.softened = true; }
        if (timer) { clearInterval(timer); timer = undefined; playing = null; }
        const source = ctx.createBufferSource(), fade = ctx.createGain(), level = ctx.createGain();
        source.buffer = row.buffer;
        source.loop = true;
        source.loopStart = region.loopStart;
        source.loopEnd = region.loopEnd;
        const now = ctx.currentTime;
        fade.gain.setValueAtTime(0, now);
        fade.gain.linearRampToValueAtTime(1, now + FIGHT_FADE);
        level.gain.value = volume.music * FIGHT_BED_SPECS[fightBed].gain;
        source.connect(fade).connect(level).connect(bedSum ?? master);
        source.start(now, region.loopStart);
        fightSource = source; fightFade = fade; fightLevel = level; playingBuffer = row.buffer; fightStarts++;
        // The bar clock: musical position 0 (the loop downbeat) is at `now`.
        fightClock = { startedAt: now, loopStart: region.loopStart, loopEnd: region.loopEnd, bpm: BED_BPM[fightBed], beatsPerBar: 4 };
    }
    /** Recorded theme when that bed's file decoded; the synthesised fight loop if it did not, or the stage has none. */
    function ensureFight(): void {
        if (track !== 'fight') return;
        if (wantsRecorded(fightBed)) { if (isRecordedBed(fightBed) && slot(fightBed).buffer) startFightSample(); return; }
        if (ctx && !timer) startMusic();
    }
    function startMusic(): void {
        // A recorded loop replaces its pattern. The pattern is only the fallback when that file never decodes.
        if (!ctx || timer || (track === 'menu' && menuBuffer)) return;
        if (track === 'fight' && wantsRecorded(fightBed)) return;
        if (track === 'story' && storyVoice) return;
        nextStep = ctx.currentTime + .08; step = 0; playing = track;
        // Look a little ahead of the clock so a busy frame never drops a note.
        timer = setInterval(() => {
            if (!ctx || !track || ctx.state !== 'running' || (track === 'menu' && menuBuffer)) return;
            if (track === 'fight' && wantsRecorded(fightBed)) return;
            if (track === 'story' && storyVoice) return;
            if (playing !== track) { playing = track; step = 0; nextStep = Math.max(nextStep, ctx.currentTime + .05); }
            if (nextStep < ctx.currentTime - .5) nextStep = ctx.currentTime + .05;
            const song = SONGS[track];
            while (nextStep < ctx.currentTime + .25) { scheduleStep(song, step++, nextStep); nextStep += 60 / song.bpm / 4; }
        }, 60);
    }
    function stopMenuSample(fade: number): void {
        if (!menuSource || !menuGain || !ctx) { menuSource = null; menuGain = null; return; }
        const source = menuSource, gain = menuGain;
        menuSource = null; menuGain = null;
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(0, gain.gain.value), now);
        try {
            if (fade <= 0) source.stop();
            else { gain.gain.linearRampToValueAtTime(0, now + fade); source.stop(now + fade + .02); }
        } catch { /* already stopped */ }
    }
    /** Start the recorded loop once. Calling it again while it plays does not restart it. */
    function startMenuSample(): void {
        if (!ctx || !master || !menuBuffer || menuSource || track !== 'menu' || ctx.state !== 'running') return;
        const region = menuLoopRegion(menuBuffer.length, menuBuffer.sampleRate);
        if (!(region.loopEnd > region.loopStart)) return;
        if (timer) { clearInterval(timer); timer = undefined; playing = null; }
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = menuBuffer;
        source.loop = true;
        source.loopStart = region.loopStart;
        source.loopEnd = region.loopEnd;
        gain.gain.value = volume.music;
        source.connect(gain).connect(bedSum ?? master);
        source.start(ctx.currentTime, region.loopStart);
        menuSource = source; menuGain = gain; menuStarts++;
    }
    /** Recorded theme when the file decoded; the synthesised menu loop only if it did not. */
    function ensureMenu(): void {
        if (track !== 'menu') return;
        if (menuBuffer) { startMenuSample(); return; }
        if (menuFailed && ctx && !timer) startMusic();
    }
    /** Decode the selected bed when its file is already here. A long bed can start during the menus. */
    function kickFightDecode(): void {
        if (!isRecordedBed(fightBed)) return;
        wantBed(track === 'fight');
        if (track !== 'fight' && !LONG_FIGHT_BEDS.has(fightBed)) return;
        const row = slot(fightBed);
        if (row.bytes && !row.buffer && !row.failed) void decodeReady();
    }
    /** Switch the looping track; `null` stops music. Safe to call every frame. */
    function music(next: MusicTrack | null): void {
        if (next === track) {
            if (next === 'menu') ensureMenu();
            if (next === 'fight') { ensureFight(); kickFightDecode(); }
            if (next === 'story') ensureStory();
            return;
        }
        const previous = track;
        track = next;
        if (previous === 'menu') stopMenuSample(MENU_FADE_OUT);
        if (previous === 'fight') stopFightSample(FIGHT_FADE);
        if (previous === 'story') stopStory(FIGHT_FADE);
        if (!next) { clearInterval(timer); timer = undefined; playing = null; return; }
        if (next === 'menu') { clearInterval(timer); timer = undefined; playing = null; ensureMenu(); return; }
        // The recorded story-map loop replaces the synthesised story song once it has decoded.
        if (next === 'story' && ensureStory()) return;
        if (next === 'fight' && wantsRecorded(fightBed)) {
            clearInterval(timer); timer = undefined; playing = null;
            ensureFight();
            kickFightDecode();
            return;
        }
        if (ctx && !timer) startMusic();
    }
    /** Which fight bed the current stage uses. Safe to call every frame. */
    function fightBedSet(next: FightBed): void {
        if (next === fightBed) { if (track === 'fight') ensureFight(); wantBed(track === 'fight'); return; }
        fightBed = next;
        // A new bed restarts its layer on the new bed's own bar grid.
        stopLayer(LAYER_RAMP);
        // The prepared theme is now the fight bed, which keeps it; once the stage moves on it can go.
        if (next === preparedBed) preparedBed = null;
        if (track !== 'fight') { releaseIdleLongBeds(); kickFightDecode(); return; }
        stopFightSample(FIGHT_FADE);
        clearInterval(timer); timer = undefined; playing = null;
        releaseIdleLongBeds();
        if (wantsRecorded(next)) { ensureFight(); kickFightDecode(); return; }
        if (ctx) startMusic();
    }
    /** Download the theme of the match being loaded, beside its art; null when that launch failed. */
    function prepareBed(bed: FightBed | null): void {
        preparedBed = bed && isRecordedBed(bed) ? bed : null;
        syncScopes();
        if (!preparedBed) { releaseIdleLongBeds(); return; }
        // A theme that failed before (a dropped connection) is tried again for a new match.
        const row = slot(preparedBed);
        if (row.failed && !row.bytes && !row.buffer) row.failed = false;
        pullBed(preparedBed);
    }
    /** Download the Team Special recordings of the fighters in the coming match. */
    function prepareFighters(fighterIds: readonly string[]): void {
        for (const path of fighterClipPaths(fighterIds)) pullClip(path);
        // Their catalog scopes too: fighter:<id> plus the special and projectile families WP3 maps them to.
        const scopes = new Set<Scope>();
        for (const id of fighterIds) {
            scopes.add(`fighter:${id}`);
            try { for (const sound of fighterSoundIds(id)) { const entry = catalog[sound]; if (entry) scopes.add(entry.scope); } } catch { /* family table missing: fighter scope only */ }
        }
        fighterScopes = scopes;
        syncScopes();
    }
    // ===== Engine v2: catalog clips, voices, ducks, loops and the music directive =====

    /** Bar clock of the recorded fight bed that is playing (null otherwise). */
    let fightClock: BedClock | null = null;
    let hidden = false, resumeOnShow = false;
    /** Scopes: boot always; the caller's (requireScopes / direct); the coming match's fighters; the prepared or playing zone. */
    let externalScopes: readonly Scope[] = [], fighterScopes = new Set<Scope>(), requiredScopes = new Set<Scope>(['boot']), scopeKey = '';
    /** Loops the directive asks for. A weather bed decodes only while it is wanted. */
    const wantedIds = new Set<SoundId>();
    interface ClipRow {
        path: string; policy: ClipPolicy; scopes: Set<Scope>; ids: SoundId[]; loopEntry: SoundCatalogEntry | null;
        bytes: ArrayBuffer | null; buffer: AudioBuffer | null; failed: boolean; fetching: boolean;
        decoding: Promise<AudioBuffer | null> | null; generation: number;
    }
    const clipRows = new Map<string, ClipRow>();
    for (const [id, entry] of Object.entries(catalog) as [SoundId, SoundCatalogEntry][]) {
        if (entry.engine || entry.planned) continue;
        for (const path of entry.files) {
            let row = clipRows.get(path);
            if (!row) {
                row = { path, policy: clipPolicy(path, entry), scopes: new Set(), ids: [], loopEntry: null, bytes: null, buffer: null, failed: false, fetching: false, decoding: null, generation: 0 };
                clipRows.set(path, row);
            }
            row.scopes.add(entry.scope); row.ids.push(id);
            if (entry.loop) row.loopEntry = entry;
        }
    }
    const rowNeeded = (row: ClipRow) => [...row.scopes].some(scope => requiredScopes.has(scope)) || row.ids.some(id => wantedIds.has(id));
    const rowWantsPcm = (row: ClipRow) => rowNeeded(row) && (row.policy === 'resident' || (row.policy === 'wanted' && row.ids.some(id => wantedIds.has(id))));
    /** A decoded buffer for a catalog path: the clip cache, the legacy combat clips or the shared click. */
    const bufferFor = (path: string): AudioBuffer | null =>
        clipRows.get(path)?.buffer ?? combatBuffers.get(path) ?? (path === UI_SELECT_PATH ? uiBuffer : null) ?? null;

    function syncScopes(): void {
        const required = new Set<Scope>(['boot', ...externalScopes, ...fighterScopes]);
        if (preparedBed) required.add(`zone:${BED_ZONES[preparedBed]}` as Scope);
        if (track === 'fight' && isRecordedBed(fightBed)) required.add(`zone:${BED_ZONES[fightBed]}` as Scope);
        for (const id of wantedIds) { const entry = catalog[id]; if (entry) required.add(entry.scope); }
        const key = [...required].sort().join('|') + '#' + [...wantedIds].sort().join('|');
        if (key === scopeKey) return;
        scopeKey = key; requiredScopes = required;
        syncClips();
    }
    /** Fetch what the scopes need; drop the bytes and PCM of what they no longer need (never a buffer that is playing). */
    function syncClips(): void {
        if (typeof fetch !== 'function') return;
        for (const row of clipRows.values()) {
            const needed = rowNeeded(row);
            if (row.policy === 'legacy') { if (needed) pullClip(row.path); continue; }
            if (!needed) {
                if (row.buffer && bufferBusy(row.buffer)) continue;
                if (row.bytes || row.buffer || row.failed || row.fetching || row.decoding) {
                    // Fetched again (normally from the browser cache) when the scope comes back.
                    row.bytes = null; row.buffer = null; row.failed = false; row.generation++;
                }
                continue;
            }
            // Still in scope but no longer wanted decoded (a weather bed that stopped): keep the file, drop the PCM.
            if (!rowWantsPcm(row) && row.policy !== 'stinger' && row.buffer && !bufferBusy(row.buffer)) row.buffer = null;
            if (!row.bytes && !row.buffer && !row.failed && !row.fetching) fetchClip(row);
        }
        decodeClips();
    }
    function fetchClip(row: ClipRow): void {
        if (typeof fetch !== 'function') return;
        row.fetching = true;
        const generation = row.generation;
        void pull(row.path).then(bytes => {
            row.fetching = false;
            if (generation !== row.generation) { if (rowNeeded(row) && !row.bytes) fetchClip(row); return; }
            if (!bytes) { row.failed = true; return; }
            row.bytes = bytes;
            decodeClips();
        });
    }
    let activeDecodes = 0;
    /** At most two clip decodes at once, separate from the long beds, so an announcer line never waits on a theme. */
    function decodeClips(): void {
        if (!ctx) return;
        while (activeDecodes < MAX_CLIP_DECODES) {
            let best: ClipRow | null = null, bestRank = -1;
            for (const row of clipRows.values()) {
                if (!row.bytes || row.buffer || row.failed || row.decoding || !rowWantsPcm(row)) continue;
                const rank = row.ids.some(id => wantedIds.has(id)) ? 2 : row.scopes.has('boot') ? 1 : 0;
                if (rank > bestRank) { best = row; bestRank = rank; }
            }
            if (!best) return;
            void decodeRow(best);
        }
    }
    function decodeRow(row: ClipRow): Promise<AudioBuffer | null> {
        if (row.buffer) return Promise.resolve(row.buffer);
        if (row.decoding) return row.decoding;
        const context = ctx, bytes = row.bytes;
        if (!context || !bytes || row.failed) return Promise.resolve(null);
        const generation = row.generation;
        activeDecodes++;
        const decoding = (async () => {
            let buffer: AudioBuffer | null = null;
            try { buffer = await context.decodeAudioData(bytes.slice(0)); } catch { buffer = null; }
            activeDecodes--; row.decoding = null;
            if (generation !== row.generation) return null;
            if (!buffer) { row.failed = true; return null; }
            if (row.loopEntry) { try { softenLoopSeam(buffer, clipLoopRegion(row.loopEntry, buffer.length, buffer.sampleRate)); } catch { /* left as decoded */ } }
            row.buffer = buffer;
            return buffer;
        })();
        row.decoding = decoding;
        void decoding.then(() => { decodeClips(); applyLoops(); });
        return decoding;
    }
    /** Ask for the clips of these scopes (boot is always kept). Idempotent; safe every frame. */
    function requireScopes(scopes: readonly Scope[]): void {
        externalScopes = [...scopes];
        syncScopes();
    }

    // ----- One-shot voices -----
    interface ClipVoice { id: SoundId; bus: Bus; priority: number; startedAt: number; endsAt: number; source: AudioBufferSourceNode; gain: GainNode; buffer: AudioBuffer; path: string }
    const voices: ClipVoice[] = [];
    const lastIdAt = new Map<SoundId, number>(), variantBags = new Map<SoundId, number[]>(), lastVariant = new Map<SoundId, number>();
    let koGateUntil = -1, lastImpactDuck = -Infinity, lastId: SoundId | null = null;
    const silentLogged = new Set<SoundId>();
    const busVolume = (bus: Bus) => volume.master * (bus === 'music' ? volume.music : volume.sfx);
    const busNode = (bus: Bus): AudioNode | null => bus === 'sfx' ? sfx : bus === 'ui' ? uiBus : bus === 'voice' ? voiceBus : bus === 'music' ? stingerGain : ambienceBus;
    function bufferBusy(buffer: AudioBuffer): boolean {
        if (voices.some(voice => voice.buffer === buffer)) return true;
        for (const loop of [...activeLoops(), ...stoppingLoops]) if (loop.buffer === buffer) return true;
        return false;
    }
    /** Shuffled variants with no immediate repeat; the others follow in case the pick is not decoded. */
    function variantOrder(id: SoundId, count: number): number[] {
        if (count <= 1) return [0];
        let bag = variantBags.get(id);
        if (!bag || !bag.length) {
            bag = Array.from({ length: count }, (_, i) => i);
            for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
            // Picks pop from the end: the first pick of a new bag must not repeat the last pick of the old one.
            if (bag[bag.length - 1] === lastVariant.get(id)) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
            variantBags.set(id, bag);
        }
        const pick = bag.pop()!;
        lastVariant.set(id, pick);
        return [pick, ...Array.from({ length: count }, (_, i) => i).filter(i => i !== pick)];
    }
    function steal(voice: ClipVoice): void {
        const index = voices.indexOf(voice);
        if (index >= 0) voices.splice(index, 1);
        if (!ctx) return;
        const now = ctx.currentTime;
        try {
            voice.gain.gain.cancelScheduledValues(now);
            voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
            voice.gain.gain.linearRampToValueAtTime(0, now + STEAL_FADE);
            voice.source.stop(now + STEAL_FADE + .01);
        } catch { /* already stopped */ }
    }
    /** Instance and bus limits. A full id steals its own oldest; a full bus its oldest of equal or lower priority, else the new sound is dropped. */
    function admit(id: SoundId, entry: SoundCatalogEntry): boolean {
        if (!ctx) return false;
        const now = ctx.currentTime;
        for (let i = voices.length - 1; i >= 0; i--) if (voices[i].endsAt < now - .05) voices.splice(i, 1);
        const oldest = (list: ClipVoice[]) => list.reduce<ClipVoice | null>((a, b) => !a || b.startedAt < a.startedAt ? b : a, null);
        const same = voices.filter(voice => voice.id === id);
        if (same.length >= Math.max(1, entry.maxInstances)) steal(oldest(same)!);
        const onBus = voices.filter(voice => voice.bus === entry.bus);
        if (onBus.length >= BUS_LIMITS[entry.bus]) {
            const victim = oldest(onBus.filter(voice => voice.priority <= entry.priority));
            if (!victim) return false;
            steal(victim);
        }
        return true;
    }
    function startVoice(id: SoundId, entry: SoundCatalogEntry, path: string, buffer: AudioBuffer, opts: Omit<SoundEvent, 'id'>, at: number): boolean {
        if (!ctx) return false;
        const out = busNode(entry.bus);
        if (!out || !admit(id, entry)) return false;
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = buffer;
        const rate = Math.max(.25, (1 + (random() * 2 - 1) * entry.pitchJitter) * (opts.rate ?? 1));
        source.playbackRate.value = rate;
        const jitterDb = entry.gainJitterDb ?? (entry.bus === 'sfx' ? 1.5 : 0);
        const db = entry.gainDb + (random() * 2 - 1) * jitterDb;
        // The shared click is quiet as delivered; it keeps the boost the menus give it.
        gain.gain.value = Math.max(0, Math.min(1.5, opts.volume ?? 1)) * dbToGain(db) * (path === UI_SELECT_PATH ? UI_SELECT_GAIN : 1);
        source.connect(gain);
        let tail: AudioNode = gain;
        if (opts.pan && (entry.bus === 'sfx' || entry.bus === 'ui') && typeof ctx.createStereoPanner === 'function') {
            const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, opts.pan * PAN_SCALE));
            gain.connect(panner); tail = panner;
        }
        tail.connect(out);
        const offset = Math.max(0, Math.min(entry.offset ?? 0, buffer.duration));
        source.start(at, offset);
        const length = Math.max(0, buffer.duration - offset) / rate;
        const voice: ClipVoice = { id, bus: entry.bus, priority: entry.priority, startedAt: at, endsAt: at + length, source, gain, buffer, path };
        voices.push(voice);
        source.onended = () => {
            const index = voices.indexOf(voice);
            if (index >= 0) voices.splice(index, 1);
            // A stinger's PCM is held only while it plays.
            const row = clipRows.get(path);
            if (row?.policy === 'stinger' && row.buffer === buffer && !bufferBusy(buffer)) row.buffer = null;
            else if (row && !rowNeeded(row) && row.buffer === buffer && !bufferBusy(buffer)) syncClips();
        };
        if (entry.bus === 'voice') duck('voice', VOICE_DUCK.db, VOICE_DUCK.attack, length, VOICE_DUCK.release, at);
        if (entry.duck === 'impact') {
            if (at - lastImpactDuck >= IMPACT_DUCK.gap) { lastImpactDuck = at; duck('impact', IMPACT_DUCK.db, IMPACT_DUCK.attack, IMPACT_DUCK.hold, IMPACT_DUCK.release, at); }
        } else if (entry.duck) duck('scene', entry.duck.bedDb, .05, length, .5, at);
        if (id === 'sfx_ko_impact') koGateUntil = Math.max(koGateUntil, at + KO_GATE.seconds);
        return true;
    }
    /** One catalog entry: a decoded variant now, or a stinger decoded on demand. */
    function startClip(id: SoundId, entry: SoundCatalogEntry, opts: Omit<SoundEvent, 'id'>, at: number): boolean {
        if (!ctx) return false;
        for (const index of variantOrder(id, entry.files.length)) {
            const path = entry.files[index];
            const buffer = bufferFor(path);
            if (buffer) return startVoice(id, entry, path, buffer, opts, at);
            const row = clipRows.get(path);
            if (row?.policy === 'stinger' && row.bytes && !row.failed) {
                void decodeRow(row).then(decoded => {
                    if (!ctx) return;
                    const when = Math.max(at, ctx.currentTime);
                    if (decoded && when - at <= .75) { startVoice(id, entry, path, decoded, opts, when); return; }
                    if (decoded && !bufferBusy(decoded)) row.buffer = null;
                    if (!decoded) playChain(entry.fallback, opts, when, opts.legacy);
                });
                return true;
            }
        }
        return false;
    }
    /** The entry, then its fallback ids, then the legacy SoundName (event override first). Never throws. */
    /**
     * The event's `legacy` replaces a legacy name the chain already has, and labels lastSound. It never adds a
     * recorded fallback to an id whose manifest fallback is null: null means silent (a missing body fall must not
     * play the medium punch, a missing swing must not play a whole atk_* clip).
     */
    function playChain(start: SoundId | undefined, opts: Omit<SoundEvent, 'id'>, at: number, legacyOverride?: SoundName): boolean {
        let chainLegacy: SoundName | undefined, synthOnly: SoundName | undefined;
        const seen = new Set<SoundId>();
        for (let id = start; id && !seen.has(id); id = catalog[id]?.fallback) {
            seen.add(id);
            const entry = catalog[id];
            if (!entry) break;
            chainLegacy ??= entry.legacy;
            synthOnly ??= entry.synth;
            const legacy = legacyOverride ?? chainLegacy;
            if (entry.planned || entry.engine) continue;
            // A muted bus is a handled sound, not a reason to fall back to another bus.
            if (busVolume(entry.bus) <= 0) { if (legacy) lastSound = legacy; return true; }
            if (startClip(id, entry, opts, at)) { played++; if (legacy) lastSound = legacy; return true; }
        }
        const label = legacyOverride ?? chainLegacy;
        const legacy = chainLegacy ? label : undefined;
        // A synth-only fallback wins over the legacy name: play() would pick the recorded clip for it.
        if (synthOnly && ctx) {
            if (!sfx || volume.master * volume.sfx <= 0) return true;
            const gain = ctx.createGain(); gain.gain.value = Math.max(0, Math.min(1.5, opts.volume ?? 1));
            let out: AudioNode = gain;
            if (opts.pan && typeof ctx.createStereoPanner === 'function') {
                const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
                gain.connect(panner); out = panner;
            }
            out.connect(sfx);
            SOUND_VOICES[synthOnly](ctx, gain, at);
            played++; lastSound = label ?? synthOnly;
            return true;
        }
        if (legacy && ctx) {
            play(legacy, { volume: opts.volume, pan: opts.pan, delay: Math.max(0, at - ctx.currentTime) || undefined, fighterId: opts.fighterId });
            lastSound = legacy;
            return true;
        }
        if (label) lastSound = label;
        if (start && !silentLogged.has(start) && !catalog[start]?.planned && import.meta.env?.DEV) {
            silentLogged.add(start);
            console.debug(`audio: ${start} has no decoded clip yet and no fallback (scope ${catalog[start]?.scope})`);
        }
        return false;
    }
    /** Play a catalog sound. Returns true when something was (or will be, for a decoding stinger) heard. */
    function playId(id: SoundId, opts: Omit<SoundEvent, 'id'> = {}): boolean {
        const entry = catalog[id];
        if (!entry || entry.engine || !ctx || ctx.state !== 'running' || volume.master <= 0) return false;
        const at = ctx.currentTime + Math.max(0, opts.delay ?? 0);
        // The same sound twice inside 30 ms (both fighters trading) is one sound.
        if (!opts.delay && at - (lastIdAt.get(id) ?? -1) < DEDUPE_SECONDS) return false;
        lastIdAt.set(id, at);
        // The K.O. gate lets the killing blow ring.
        if (entry.bus === 'sfx' && entry.priority < KO_GATE.priority && at < koGateUntil) return false;
        lastId = id;
        return playChain(id, opts, at, opts.legacy);
    }
    function playEvents(events: readonly SoundEvent[]): void {
        for (const event of events) { try { playId(event.id, event); } catch { /* presentation only */ } }
    }

    // ----- Ducks -----
    type DuckKind = DuckRequest['node'];
    const duckStates: Record<DuckKind, { gain: number; until: number; release: number }> = {
        scene: { gain: 1, until: -1, release: 0 }, voice: { gain: 1, until: -1, release: 0 },
        impact: { gain: 1, until: -1, release: 0 }, ambience: { gain: 1, until: -1, release: 0 },
    };
    const duckNode = (kind: DuckKind): GainNode | null => kind === 'scene' ? duckSceneHit : kind === 'voice' ? duckVoice : kind === 'impact' ? duckImpact : ambDuck;
    /**
     * Dip (or, with a positive db, swell) one duck node: attack, hold, release. A request that lands while
     * another holds keeps the larger change for the longer time. `release: 'bar'` holds until the next bed bar.
     */
    function duck(kind: DuckKind, db: number, attack: number, hold: number, release: number | 'bar', start?: number): void {
        const node = duckNode(kind);
        if (!ctx || !node) return;
        const now = ctx.currentTime, from = Math.max(now, start ?? now);
        const rise = Math.max(.001, attack);
        let until = from + rise + Math.max(0, hold), fall = .3;
        if (release === 'bar') { const clock = bedClock(); if (clock) until = Math.max(until, nextBedBar(clock, until, 0).at); }
        else fall = Math.max(.005, release);
        const state = duckStates[kind];
        // A scene request names the level the bed goes to; the sustained duck already sits on duckScene,
        // so this node carries the difference and returns to unity (the sustained level) on release.
        let target = dbToGain(kind === 'scene' ? db - sceneDuckDb : db);
        if (state.until > now) {
            if (Math.abs(Math.log(state.gain)) > Math.abs(Math.log(target))) target = state.gain;
            until = Math.max(until, state.until); fall = Math.max(fall, state.release);
        }
        const param = node.gain, current = param.value;
        param.cancelScheduledValues(now);
        param.setValueAtTime(current, now);
        if (from > now) param.setValueAtTime(current, from);
        param.linearRampToValueAtTime(target, from + rise);
        param.setValueAtTime(target, until);
        param.linearRampToValueAtTime(1, until + fall);
        state.gain = target; state.until = until; state.release = fall;
        // The K.O. near-silence: let the killing blow ring alone.
        if (kind === 'scene' && db <= -24) koGateUntil = Math.max(koGateUntil, from + KO_GATE.seconds);
    }
    let sceneDuckDb = 0, sceneApplied: number | null = null, lowpassHz = 20000, lowpassApplied: number | null = null;
    let ambienceDuckDb = 0, ambienceApplied: number | null = null;
    function applySustained(): void {
        if (!ctx) return;
        const now = ctx.currentTime;
        if (duckScene && sceneApplied !== sceneDuckDb) {
            const down = sceneApplied === null || sceneDuckDb < sceneApplied;
            duckScene.gain.setTargetAtTime(dbToGain(sceneDuckDb), now, down ? .03 : .3);
            sceneApplied = sceneDuckDb;
        }
        if (ambSustain && ambienceApplied !== ambienceDuckDb) {
            const down = ambienceApplied === null || ambienceDuckDb < ambienceApplied;
            ambSustain.gain.setTargetAtTime(dbToGain(ambienceDuckDb), now, down ? .1 : .3);
            ambienceApplied = ambienceDuckDb;
        }
        if (bedLowpass && lowpassApplied !== lowpassHz) {
            const down = lowpassApplied === null || lowpassHz < lowpassApplied;
            bedLowpass.frequency.setTargetAtTime(Math.max(40, Math.min(lowpassHz, 20000, ctx.sampleRate / 2)), now, down ? .15 : .3);
            lowpassApplied = lowpassHz;
        }
    }

    // ----- Loops: ambience, intensity layer, story map, heartbeat -----
    interface LoopVoice { id: SoundId; source: AudioBufferSourceNode; fade: GainNode; buffer: AudioBuffer }
    const stoppingLoops = new Set<LoopVoice>();
    function startLoop(id: SoundId, out: AudioNode, fadeIn: number, level: number, at?: number, offset = 0, rate = 1): LoopVoice | null {
        const entry = catalog[id];
        if (!ctx || !entry || entry.planned) return null;
        const buffer = entry.files.map(bufferFor).find((b): b is AudioBuffer => !!b);
        if (!buffer) return null;
        const region = clipLoopRegion(entry, buffer.length, buffer.sampleRate);
        const length = region.loopEnd - region.loopStart;
        if (!(length > 0)) return null;
        const source = ctx.createBufferSource(), fade = ctx.createGain();
        source.buffer = buffer; source.loop = true; source.loopStart = region.loopStart; source.loopEnd = region.loopEnd;
        source.playbackRate.value = rate;
        const now = ctx.currentTime, when = Math.max(now, at ?? now);
        fade.gain.setValueAtTime(0, now);
        if (when > now) fade.gain.setValueAtTime(0, when);
        fade.gain.linearRampToValueAtTime(level, when + Math.max(.01, fadeIn));
        source.connect(fade).connect(out);
        source.start(when, region.loopStart + (((offset % length) + length) % length));
        return { id, source, fade, buffer };
    }
    function stopLoop(voice: LoopVoice | null, fade: number, at?: number): void {
        if (!voice || !ctx) return;
        const now = ctx.currentTime, when = Math.max(now, at ?? now), param = voice.fade.gain, value = param.value;
        param.cancelScheduledValues(now);
        param.setValueAtTime(value, now);
        if (when > now) param.setValueAtTime(value, when);
        param.linearRampToValueAtTime(0, when + Math.max(.005, fade));
        stoppingLoops.add(voice);
        // Once the tail has gone, a scope that was left while it played can drop its PCM.
        voice.source.onended = () => { stoppingLoops.delete(voice); syncClips(); };
        try { voice.source.stop(when + Math.max(.005, fade) + .05); } catch { stoppingLoops.delete(voice); }
    }
    const AMBIENCE_SLOTS = ['bed', 'crowd', 'weather'] as const;
    const ambience: Record<typeof AMBIENCE_SLOTS[number], { want: SoundId | null; voice: LoopVoice | null }> = {
        bed: { want: null, voice: null }, crowd: { want: null, voice: null }, weather: { want: null, voice: null },
    };
    let layerWant: LayerId | null = null, layerVoice: (LoopVoice & { bed: RecordedBed }) | null = null;
    let storyVoice: LoopVoice | null = null;
    let heartbeatRate = 0, heartbeatApplied = 0, heartbeatVoice: LoopVoice | null = null;
    const STORY_ID: SoundId = 'mus_story_map', HEARTBEAT_ID: SoundId = 'sfx_heartbeat_loop';
    const activeLoops = (): LoopVoice[] => [ambience.bed.voice, ambience.crowd.voice, ambience.weather.voice, layerVoice, storyVoice, heartbeatVoice].filter((v): v is LoopVoice => !!v);
    const running = () => !!ctx && ctx.state === 'running';
    function bedClock(): BedClock | null {
        return fightSource && fightClock ? { ...fightClock } : null;
    }
    function applyAmbience(): void {
        for (const slot of AMBIENCE_SLOTS) {
            const state = ambience[slot];
            if (state.voice && state.voice.id !== state.want) { stopLoop(state.voice, AMBIENCE_FADE_OUT); state.voice = null; }
            if (!state.voice && state.want && running() && ambienceBus) state.voice = startLoop(state.want, ambienceBus, AMBIENCE_FADE_IN, dbToGain(catalog[state.want].gainDb));
        }
    }
    /** Stop the layer now, or at the next bar of the bed it follows. */
    function stopLayer(fade: number, atBar = false): void {
        if (!layerVoice) return;
        const clock = atBar && ctx ? bedClock() : null;
        stopLoop(layerVoice, fade, clock && ctx ? nextBedBar(clock, ctx.currentTime).at : undefined);
        layerVoice = null;
    }
    function applyLayer(): void {
        const clock = bedClock();
        if (layerVoice && (layerVoice.id !== layerWant || !clock || layerVoice.bed !== fightBed)) stopLayer(LAYER_RAMP, !!clock && layerVoice.bed === fightBed);
        if (layerVoice || !layerWant || !clock || !running() || !layerLevel || !isRecordedBed(fightBed)) return;
        const entry = catalog[layerWant];
        if (!entry || entry.planned) return;
        const plan = layerEntry(clock, ctx!.currentTime, entry.loop?.bpm ?? BED_BPM[fightBed]);
        const voice = startLoop(layerWant, layerLevel, .01, dbToGain(entry.gainDb), plan.at, plan.offset, plan.rate);
        if (voice) layerVoice = { ...voice, bed: fightBed };
    }
    /** The recorded story-map loop, once decoded, replaces the synthesised story song. Returns true while it plays. */
    function ensureStory(): boolean {
        if (track !== 'story') return false;
        if (storyVoice) return true;
        const entry = catalog[STORY_ID];
        if (!running() || !storyLevel || !entry || entry.planned) return false;
        storyVoice = startLoop(STORY_ID, storyLevel, FIGHT_FADE, dbToGain(entry.gainDb));
        if (!storyVoice) return false;
        if (timer) { clearInterval(timer); timer = undefined; playing = null; }
        return true;
    }
    function stopStory(fade: number): void { stopLoop(storyVoice, fade); storyVoice = null; }
    function applyHeartbeat(): void {
        if (heartbeatRate <= 0) { if (heartbeatVoice) { stopLoop(heartbeatVoice, .3); heartbeatVoice = null; } return; }
        if (!heartbeatVoice) {
            const entry = catalog[HEARTBEAT_ID];
            if (!running() || !sfx || !entry || entry.planned) return;
            heartbeatVoice = startLoop(HEARTBEAT_ID, sfx, .2, dbToGain(entry.gainDb + HEARTBEAT_TRIM_DB), undefined, 0, heartbeatRate);
            heartbeatApplied = heartbeatRate;
            return;
        }
        if (ctx && Math.abs(heartbeatApplied - heartbeatRate) > 1e-3) {
            heartbeatVoice.source.playbackRate.setTargetAtTime(heartbeatRate, ctx.currentTime, .1);
            heartbeatApplied = heartbeatRate;
        }
    }
    function applyLoops(): void {
        if (!ctx) return;
        applyAmbience(); applyLayer(); applyHeartbeat(); applySustained();
        if (track === 'story') ensureStory();
    }

    /** One frame of the music director's output. Track and bed go through music() and fightBed() exactly as before. */
    let directive: MusicDirective | null = null;
    function direct(d: MusicDirective): void {
        directive = d;
        fightBedSet(d.bed);
        music(d.track);
        layerWant = d.layer;
        ambience.bed.want = d.ambience?.bed ?? null;
        ambience.crowd.want = d.ambience?.crowd ?? null;
        const weather = d.ambience?.weather ? `amb_weather_${d.ambience.weather}` as SoundId : null;
        ambience.weather.want = weather && catalog[weather] ? weather : null;
        heartbeatRate = d.heartbeat > 0 ? d.heartbeat : 0;
        wantedIds.clear();
        for (const id of [layerWant, ambience.bed.want, ambience.crowd.want, ambience.weather.want, d.track === 'story' ? STORY_ID : null, heartbeatRate > 0 ? HEARTBEAT_ID : null]) if (id) wantedIds.add(id);
        sceneDuckDb = Number.isFinite(d.sceneDuckDb) ? d.sceneDuckDb : 0;
        ambienceDuckDb = typeof d.ambienceDuckDb === 'number' && Number.isFinite(d.ambienceDuckDb) ? d.ambienceDuckDb : 0;
        lowpassHz = d.lowpassHz ?? 20000;
        requireScopes(d.scopes);
        for (const request of d.ducks) duck(request.node, request.db, request.attack, request.hold, request.release);
        if (d.cues.length) playEvents(d.cues);
        applyLoops();
    }
    /** Suspend the context in a hidden tab; resume on show only if it was running before. Never unlocks early. */
    function setHidden(next: boolean): void {
        hidden = next;
        if (!ctx) return;
        if (next) {
            if (ctx.state === 'running') { resumeOnShow = true; void ctx.suspend().catch(() => undefined); }
        } else if (resumeOnShow) {
            resumeOnShow = false;
            void ctx.resume().then(() => { void decodeReady(); decodeClips(); applyLoops(); }, () => undefined);
        }
    }
    const clipStats = () => {
        let decoded = 0, bytes = 0;
        for (const row of clipRows.values()) if (row.buffer) { decoded++; bytes += row.buffer.length * row.buffer.numberOfChannels * 4; }
        return { decoded, mb: Math.round(bytes / 1e4) / 100 };
    };

    function setVolume(next: Partial<Volume>): void {
        volume = { master: clamp01(next.master, volume.master), sfx: clamp01(next.sfx, volume.sfx), music: clamp01(next.music, volume.music) };
        try { storage?.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ ...volume, mix: AUDIO_MIX_VERSION })); } catch { /* not saved */ }
        applyVolume();
    }
    if (typeof window !== 'undefined') { requestSamples(); syncScopes(); }
    return {
        unlock, play, music, setVolume, prepareFighters, prepareBed,
        fightBed: fightBedSet,
        playId, playEvents, direct, requireScopes, bedClock, setHidden,
        volume: (): Volume => ({ ...volume }),
        /** Read-only state for QA and the browser smoke check. */
        status: () => ({
            context: ctx?.state ?? 'none', unlocked: ctx?.state === 'running', track, played, lastSound, menuStarts,
            menuLoop: menuSource ? { start: menuSource.loopStart, end: menuSource.loopEnd } : null,
            combatReady: combatBuffers.size, combatClips: clipsRequested.size,
            combatShared: sharedClipPaths().filter(path => combatBuffers.has(path)).length, combatSharedClips: sharedClipPaths().length,
            fightBedLoaded: isRecordedBed(fightBed) ? !!slot(fightBed).bytes || !!slot(fightBed).buffer : false,
            bedsHeld: (Object.keys(FIGHT_BED_SPECS) as RecordedBed[]).filter(bed => slot(bed).bytes || slot(bed).buffer).length,
            fightBed, fightStarts,
            fightMusic: fightLevel && fightSource ? fightLevel.gain.value : null,
            fightLoop: fightSource && playingBuffer ? { start: fightSource.loopStart, end: fightSource.loopEnd, rate: playingBuffer.sampleRate, samples: playingBuffer.length } : null,
            // Engine v2. clipMB is the decoded catalog-clip PCM only (not the beds, the menu theme or the combat clips).
            scopes: [...requiredScopes].sort(), clipsDecoded: clipStats().decoded, clipMB: clipStats().mb,
            layer: layerVoice?.id ?? null, ambience: ambience.bed.voice?.id ?? null, crowd: ambience.crowd.voice?.id ?? null,
            weather: ambience.weather.voice?.id ?? null, storyLoop: !!storyVoice, heartbeat: heartbeatVoice ? heartbeatRate : 0,
            director: directive?.state ?? null, hidden,
            duckDb: {
                scene: gainToDb((duckScene?.gain.value ?? 1) * (duckSceneHit?.gain.value ?? 1)), voice: gainToDb(duckVoice?.gain.value ?? 1),
                impact: gainToDb(duckImpact?.gain.value ?? 1), ambience: gainToDb((ambSustain?.gain.value ?? 1) * (ambDuck?.gain.value ?? 1)),
            },
            lowpassHz: bedLowpass ? Math.round(bedLowpass.frequency.value) : lowpassHz, voices: voices.length, lastId,
        }),
    };
}
export type GameAudio = ReturnType<typeof createAudio>;
