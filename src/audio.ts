/**
 * Sound for the client. Combat effects are recorded clips, decoded before they are needed.
 * Win, lose, round start and the story loop stay synthesised. The front-end menus play a
 * recorded theme and one recorded click. Trenches, City, Yacht, Castle, Verse, Bar, Ranch
 * and Hatchery fights play recorded loops. Presentation only. The simulation never imports this module and
 * nothing here feeds back into combat. Browsers block audio until the player does something,
 * so the context is created (or resumed) on the first key, click or controller press.
 */
import type { SoundName } from './audioEvents';
import type { BedClock, Bus, DuckRequest, LayerId, MusicDirective, Scope, SoundEvent, SoundId, Weather } from './audioTypes';
import { COMBAT_SFX_DIR, combatClip, fighterClipPaths, sharedClip, sharedClipPaths } from './combatSfx';
import { ChainPool, type VoiceChain } from './audioEnginePool';
import { DuckMixer, gainToDuckDb } from './audioEngineDucks';
import { createSafely, guardApi } from './audioEngineGuard';
import { SOUND_CATALOG, type SoundCatalogEntry } from './soundCatalog';
import { fighterSoundIds } from './specialFamily';
import { deviceClass, lowMemory, readDeviceHints, type DeviceHints } from './deviceProfile';
export { bindAudioUnlock, UNLOCK_EVENTS } from './audioEngineUnlock';

export type MusicTrack = 'menu' | 'fight' | 'story';
/** Recorded bed for the fight track. Other stages keep the synthesised fight loop. */
export type FightBed = 'synth' | 'trenches' | 'yacht' | 'city' | 'castle' | 'verse' | 'bar' | 'ranch' | 'hatchery';
export type RecordedBed = Exclude<FightBed, 'synth'>;
/**
 * The three sliders and the mute toggle. Muting ramps the master to silence and back; the sliders keep their
 * values. `muted` is absent from a save written before the toggle (read as false), and readVolume includes it
 * only when it is true so an unmuted mix reads back exactly as before. `volume()` always reports a boolean.
 */
export interface Volume { master: number; sfx: number; music: number; muted?: boolean }
/** Mute and unmute (and every master slider move) ramp the master gain linearly over this long. */
export const MUTE_RAMP_SECONDS = .03;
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
        return saved?.muted === true ? { master, sfx, music, muted: true } : { master, sfx, music };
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
/**
 * Catalog one-shots playing at once on each bus. When a bus (or the global limit) is full, the new sound steals the
 * voice with the lowest priority, the oldest among equals, provided that priority is not above its own; otherwise
 * the new sound is dropped. A full id (`maxInstances`) always steals its own oldest instance.
 */
export const BUS_LIMITS: Record<Bus, number> = { sfx: 24, ui: 6, voice: 2, ambience: 3, music: 2 };
/** Catalog one-shots at once over every bus. */
export const GLOBAL_VOICE_LIMIT = 32;
/** A stolen voice fades out linearly over this long, then stops: no click, and the slot frees at once. */
export const STEAL_FADE_SECONDS = .015;
/**
 * Any voice-bus line (announcer, the retain callout) dips the whole music path (beds, layer and stingers) this far
 * for the length of the line: -6 dB, 30 ms attack, 300 ms release (AUDIO_SPEC §3).
 */
export const VOICE_DUCK = { db: -6, attack: .03, release: .3 } as const;
/**
 * A music stinger dips the beds and the layer (not itself) to this level for its length: -8 dB, 50 ms attack,
 * 500 ms release (architecture §6). The level is absolute, like the director's scene requests: under a sustained
 * duck that is already this deep (the director's versus and round-end states) it adds nothing, and it never lifts
 * a deeper one (a boss intro's -18 dB). A stinger played with playId outside the director ducks the same way.
 */
export const STINGER_DUCK = { db: -8, attack: .05, release: .5 } as const;
/** A stinger or voice line that has to load or decode first still plays if it is at most this late. Later, its fallback plays. */
export const LATE_START_LIMIT = .75;
/** An entry with `duck: 'impact'` dips the music briefly, at most once per `gap`. */
export const IMPACT_DUCK = { db: -4, attack: .01, hold: .25, release: .3, gap: .4 } as const;
/** After a K.O. the killing blow rings: new effects under this priority are dropped for `seconds`. */
export const KO_GATE = { seconds: .3, priority: 60 } as const;
/** Extra trim on the heartbeat loop. The catalog gain (-8 dB, AUDIO_SPEC §9) is the whole level, so none. */
export const HEARTBEAT_TRIM_DB = 0;
/** The same sound twice inside this gap (both fighters trading) is one sound: 25 ms (AUDIO_SPEC §9 `minGapMs`). */
export const REPEAT_GAP_SECONDS = .025;
/** Hidden tab: fade the output out over this long, then suspend; on return resume and fade in (AUDIO_SPEC §9). */
export const HIDE_FADE_SECONDS = .05;
export const SHOW_FADE_SECONDS = .15;
/** The director's sustained duck levels move as linear ramps: quick going down, slow coming back. */
export const SUSTAIN_RAMP = { down: .1, up: .9 } as const;
/** A streamed bed further than this from its bar clock (a slow start, a stall) moves the clock, so an intensity layer enters on the beat that is heard. */
export const STREAM_DRIFT_SECONDS = .08;
/** `?audiolog=1` keeps at most this many entries in window.__audioLog. */
export const AUDIO_LOG_LIMIT = 500;
const AMBIENCE_FADE_IN = 1.5, AMBIENCE_FADE_OUT = 1, LAYER_RAMP = .25, MAX_CLIP_DECODES = 2;
/** Fallback chains are checked loop-free by tests/sound-catalog.test.ts; this only bounds a damaged table. */
const MAX_FALLBACK_HOPS = 8;
export const dbToGain = (db: number) => 10 ** (db / 20);
const gainToDb = gainToDuckDb;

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
/**
 * combat/ clips and the menu click have their own loaders; a stinger keeps its bytes and decodes when played.
 * A weather bed and the story-map loop keep their bytes in scope but decode only while the director plays them:
 * the story scope stays required through story fights, where 23.6 MB of map-loop PCM would be idle.
 */
function clipPolicy(path: string, entry: SoundCatalogEntry): ClipPolicy {
    if (path.startsWith(COMBAT_SFX_DIR) || path === UI_SELECT_PATH) return 'legacy';
    if (entry.scope === 'weather' || (entry.scope === 'story' && entry.bus === 'music' && entry.loop)) return 'wanted';
    if (entry.bus === 'music' && !entry.loop) return 'stinger';
    return 'resident';
}

export interface CreateAudioOptions {
    /** The clip table. Tests pass one with every new file planned. */
    catalog?: Readonly<Record<SoundId, SoundCatalogEntry>>;
    /** Variation source (pitch, gain, variants). */
    random?: () => number;
    /** Stream the arena beds through a media element instead of decoding them whole. Default: prefersStreamedBeds(). */
    streamBeds?: boolean;
    /** Keep the sound files back until preload() or the first gesture. Default: holdsSoundFiles(). */
    holdFiles?: boolean;
    /** Drop the decoded menu theme (22 MB) during a fight and decode it again for the menu. Default: lowMemory(). */
    frugal?: boolean;
    /** Keep window.__audioLog. Default: the page URL has `audiolog=1`. */
    log?: boolean;
}
/** One `?audiolog=1` entry: a director state change, a duck, or a loop starting, stopping or changing. */
export interface AudioLogEntry { t: number; from: string | number | null; to: string | number | null; reason: string }

/**
 * Devices short of memory stream the arena beds: one decoded bed is about 140 MB, and an iPhone, which never says how much
 * memory it has, reloads the page over less. Phones and players saving data stream them too: a bed is the largest download
 * of a first fight (7-9 MB), and a streamed one is fetched only as far as it is played.
 */
export function prefersStreamedBeds(hints: DeviceHints = readDeviceHints()): boolean {
    return lowMemory(hints) || hints.saveData || deviceClass(hints) === 'phone';
}
/** Touch devices and players saving data load the menu's art first: nothing can sound before the first gesture anyway. */
export function holdsSoundFiles(hints: DeviceHints = readDeviceHints()): boolean {
    return hints.saveData || deviceClass(hints) !== 'desktop';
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
/** All eight arena beds are 5-6 minute files: one decoded bed (or one streaming element) is kept, the stage that is selected. */
const RECORDED_BEDS = Object.keys(FIGHT_BED_SPECS) as RecordedBed[];
/** Pool output index of each bus (the legacy combat clips and the shared click use the effects bus, as they always have). */
const POOL_OUTPUT: Record<Bus, number> = { sfx: 0, ui: 1, voice: 2, music: 3, ambience: 4 };
const WEATHER_IDS: Record<Weather, SoundId> = { rain: 'amb_weather_rain', storm: 'amb_weather_storm', snow_wind: 'amb_weather_snow_wind', night_insects: 'amb_weather_night_insects' };
const MISSING = 'missing' as const;
const noop = () => undefined;
/** Files lost to a dropped connection are asked for again after this long; the wait doubles each time it fails, up to the limit. */
export const RETRY_FIRST_MS = 10_000, RETRY_LIMIT_MS = 120_000;

export function createAudio(storage: Pick<Storage, 'getItem' | 'setItem'> | null = null, options: CreateAudioOptions = {}) {
    const catalog = options.catalog ?? SOUND_CATALOG;
    const random = options.random ?? Math.random;
    const dev = !!import.meta.env?.DEV;
    const hints = readDeviceHints();
    const streamBeds = (options.streamBeds ?? prefersStreamedBeds(hints)) && typeof Audio === 'function';
    const frugal = options.frugal ?? lowMemory(hints);
    /** No sound file is requested while this is set (releaseFiles). */
    let filesHeld = options.holdFiles ?? holdsSoundFiles(hints);
    /** Promise callbacks and timers: an error is logged once per label and goes no further. */
    const safely = createSafely((label, error) => console.warn(`audio: ${label} failed`, error));

    // ----- ?audiolog=1 -----
    const logOn = options.log ?? (() => { try { return typeof location !== 'undefined' && /[?&]audiolog=1(?:&|$)/.test(location.search); } catch { return false; } })();
    const audioLog: AudioLogEntry[] = [];
    if (logOn && typeof window !== 'undefined') (window as unknown as { __audioLog?: AudioLogEntry[] }).__audioLog = audioLog;
    function log(from: string | number | null, to: string | number | null, reason: string): void {
        if (!logOn || from === to) return;
        if (audioLog.length >= AUDIO_LOG_LIMIT) audioLog.shift();
        audioLog.push({ t: ctx ? Math.round(ctx.currentTime * 1000) / 1000 : 0, from, to, reason });
    }

    let ctx: AudioContext | null = null, master: GainNode | null = null, sfx: GainNode | null = null, musicBus: GainNode | null = null;
    // Engine v2 buses (§2.1). Beds sum into bedSum (ducked, then filtered); stingers join after that, on their own duck.
    let sfxLimiter: DynamicsCompressorNode | null = null, bedSum: GainNode | null = null, bedDuckNode: GainNode | null = null;
    let bedLowpass: BiquadFilterNode | null = null, musicMix: GainNode | null = null, stingerDuckNode: GainNode | null = null, focus: GainNode | null = null;
    let stingerGain: GainNode | null = null, storyLevel: GainNode | null = null, layerLevel: GainNode | null = null;
    let ambienceBus: GainNode | null = null, ambDuckNode: GainNode | null = null, uiBus: GainNode | null = null, voiceBus: GainNode | null = null;
    let pool: ChainPool | null = null;
    /** Keyed ducks, deepest wins (audioEngineDucks.ts). Voice and impact ducks go on both music nodes; scene, stinger and the sustained level on the beds only. */
    const bedDuck = new DuckMixer(), stingerDuck = new DuckMixer(), ambDuck = new DuckMixer();
    let volume = readVolume((() => { try { return storage?.getItem(AUDIO_SETTINGS_KEY); } catch { return null; } })());
    let track: MusicTrack | null = null, playing: MusicTrack | null = null, step = 0, nextStep = 0, timer: ReturnType<typeof setInterval> | undefined;
    let played = 0, lastSound: SoundName | null = null;
    let menuBuffer: AudioBuffer | null = null, uiBuffer: AudioBuffer | null = null;
    let menuBytes: ArrayBuffer | null = null, uiBytes: ArrayBuffer | null = null;
    let menuSource: AudioBufferSourceNode | null = null, menuGain: GainNode | null = null;
    let menuStarts = 0, samplesRequested = false, menuFailed = false, uiFailed = false, decoding = false;
    /** The menu theme and the click have finished downloading (or failed). */
    let catalogSettled = false;
    let fightBed: FightBed = 'synth';
    let fightSource: AudioBufferSourceNode | null = null, fightFade: GainNode | null = null, fightLevel: GainNode | null = null;
    let playingBuffer: AudioBuffer | null = null;
    let fightStarts = 0;
    /** A context that has run once was unlocked by a gesture: it may be resumed without one (tab shown, iOS interruption over). */
    let everRan = false, hidden = false, hideTimer: ReturnType<typeof setTimeout> | undefined;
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
    /** The master level the graph should have: silent while muted, the slider otherwise. */
    const masterLevel = () => volume.muted ? 0 : volume.master;
    const fightPlaying = () => !!(fightSource || fightStream);
    const applyVolume = () => {
        if (!ctx || !master || !sfx || !musicBus) return;
        const now = ctx.currentTime;
        // Mute and slider moves both ramp linearly from where the gain is, so neither clicks.
        const param = master.gain;
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(masterLevel(), now + MUTE_RAMP_SECONDS);
        sfx.gain.setTargetAtTime(volume.sfx, now, .02);
        // Synthesised beds (the story song, and a fight whose file never loads) sit on this bus.
        // Recorded menu and stage loops use the same music category, so one default moves every track.
        musicBus.gain.setTargetAtTime(volume.music * .5, now, .05);
        // Leave a fade-out alone. menuSource is cleared when the fade starts.
        if (menuGain && menuSource) menuGain.gain.setTargetAtTime(volume.music, now, .05);
        // The fade envelope owns fightFade. fightLevel follows the music slider, including mute, times any per-track trim.
        if (fightLevel && fightPlaying()) fightLevel.gain.setTargetAtTime(volume.music * bedGain(), now, .05);
        // No new slider: ui and voice follow effects, ambience follows effects under AMB_TRIM, layers, story and stingers follow music.
        uiBus?.gain.setTargetAtTime(volume.sfx, now, .02);
        voiceBus?.gain.setTargetAtTime(volume.sfx * VOICE_TRIM, now, .02);
        ambienceBus?.gain.setTargetAtTime(volume.sfx * AMB_TRIM, now, .05);
        storyLevel?.gain.setTargetAtTime(volume.music * STORY_TRIM, now, .05);
        layerLevel?.gain.setTargetAtTime(volume.music, now, .05);
        stingerGain?.gain.setTargetAtTime(volume.music, now, .05);
    };

    // ----- Files -----
    /** The file's bytes, MISSING for an HTTP error (permanent: never asked again), or null for a network failure. */
    const fetchFile = (path: string): Promise<ArrayBuffer | typeof MISSING | null> =>
        fetch(assetUrl(path)).then<ArrayBuffer | typeof MISSING | null, null>(response => response.ok ? response.arrayBuffer() : MISSING, () => null).catch(() => null);
    const pull = (path: string) => fetchFile(path).then(result => result === MISSING ? null : result);
    /** Shared files whose download failed on the network, with what to do with their bytes. */
    const lost = new Map<string, (bytes: ArrayBuffer | null) => void>();
    let retryDelay = RETRY_FIRST_MS, retryTimer: ReturnType<typeof setTimeout> | undefined;
    /** Download a file kept for the whole session. A network failure is retried later (retryLost); an HTTP error is final. */
    const pullShared = (path: string, take: (bytes: ArrayBuffer | null) => void): Promise<void> => fetchFile(path).then(result => { safely('shared file load', () => {
        if (!result) { lost.set(path, take); retryLater(); }
        else if (result !== MISSING) retryDelay = RETRY_FIRST_MS;
        take(result === MISSING ? null : result);
    }); });
    function retryLater(): void {
        if (retryTimer !== undefined) return;
        retryTimer = setTimeout(() => safely('retry', retryLost), retryDelay);
    }
    /** One new attempt for everything the network lost: the shared files, and the catalog clips still in scope. */
    function retryLost(): void {
        retryTimer = undefined;
        retryDelay = Math.min(retryDelay * 2, RETRY_LIMIT_MS);
        const files = [...lost];
        lost.clear();
        for (const [path, take] of files) void pullShared(path, take);
        for (const row of clipRows.values()) if (row.failed && !row.dead && rowNeeded(row)) { row.failed = false; void fetchClip(row); }
    }
    function requestSamples(): void {
        if (samplesRequested || typeof fetch !== 'function') return;
        samplesRequested = true;
        // The synthesised menu song and click play until these arrive, also when they arrive on a later attempt.
        void Promise.all([
            pullShared(MENU_MUSIC_PATH, bytes => { menuBytes = bytes; menuFailed = !bytes; if (ctx && catalogSettled) void decodeReady(); }),
            pullShared(UI_SELECT_PATH, bytes => { uiBytes = bytes; uiFailed = !bytes; if (ctx && catalogSettled) void decodeReady(); }),
        ]).then(() => safely('menu load', () => {
            catalogSettled = true;
            if (ctx) void decodeReady();
        }));
        // The shared combat clips start downloading with the menu theme so a hit does not wait on
        // the network. A fight theme (7-9 MB each) waits for its match (prepareBed), and each
        // fighter's own Team Special recording for that fighter (prepareFighters).
        for (const path of sharedClipPaths()) pullClip(path);
    }
    const clipsRequested = new Set<string>(), heldClips = new Set<string>();
    /** The held files may load now: the first gesture, the first fight, or preload() (the menu's art is in). */
    function releaseFiles(): void {
        if (!filesHeld) return;
        filesHeld = false;
        requestSamples();
        for (const path of heldClips) pullClip(path);
        heldClips.clear();
        syncClips();
    }
    function pullClip(path: string): void {
        if (filesHeld) { heldClips.add(path); return; }
        if (clipsRequested.has(path) || typeof fetch !== 'function') return;
        clipsRequested.add(path);
        void pullShared(path, bytes => {
            if (!bytes) { combatFailed.add(path); return; }
            combatFailed.delete(path);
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
    /**
     * The theme of the match being loaded (prepareBed). It is kept, with its zone's clips, until the fight starts
     * on it (the playing bed keeps them from then on) or the caller clears it.
     */
    let preparedBed: RecordedBed | null = null;
    /** Download one stage's theme. Trenches is 8.6 MB, Bar 7.4 MB and the others 8.8 MB each. A streamed bed loads in its element. */
    function pullBed(bed: RecordedBed): void {
        if (streamBeds) { streamFor(bed); return; }
        const row = slot(bed);
        if (row.bytes || row.failed || bedRequests.has(bed) || typeof fetch !== 'function') return;
        bedRequests.add(bed);
        void pull(FIGHT_BED_SPECS[bed].path).then(bytes => safely('bed load', () => {
            bedRequests.delete(bed);
            rememberBed(bed, bytes);
            if (bed !== fightBed && bed !== preparedBed) releaseIdleBeds();
            if (ctx) void decodeReady();
        }));
    }
    async function decodeBed(bed: RecordedBed): Promise<void> {
        const row = slot(bed);
        if (!ctx || !row.bytes || row.buffer || row.failed) return;
        try { row.buffer = await ctx.decodeAudioData(row.bytes.slice(0)); }
        catch { row.failed = true; }
        // Released while decoding (the stage changed): do not keep ~130 MB of PCM for it.
        if (bed !== fightBed && bed !== preparedBed && !row.bytes) row.buffer = null;
    }
    /** Drop the decoded PCM and the file bytes (or the streaming element) of every bed but the selected and prepared ones. */
    function releaseIdleBeds(): void {
        for (const bed of RECORDED_BEDS) {
            if (bed === fightBed || bed === preparedBed) continue;
            const row = slot(bed);
            if (row.buffer && playingBuffer === row.buffer) continue;
            row.buffer = null;
            row.bytes = null;
            row.softened = false;
            // A stream still fading out is released once its fade has ended (stopFightSample pauses it, then calls this).
            const stream = streams.get(bed);
            if (stream && stream !== fightStream && stream.element.paused) releaseStream(bed, stream);
        }
    }
    /** A device short of memory keeps only the file of the menu theme while a fight plays. */
    const menuIdle = () => frugal && track === 'fight';
    async function decodeReady(): Promise<void> {
        if (!ctx || decoding) return;
        const combatWaiting = () => { for (const path of combatBytes.keys()) if (!combatBuffers.has(path) && !combatFailed.has(path)) return true; return false; };
        const bedWaiting = (bed: RecordedBed) => { const row = slot(bed); return !!row.bytes && !row.buffer && !row.failed; };
        // Only the selected stage's bed is decoded (each is ~118-142 MB of PCM). During the menus it waits until
        // the menu theme and click have loaded; once its fight starts it goes first.
        const fightUrgent = () => track === 'fight' && isRecordedBed(fightBed) && bedWaiting(fightBed);
        const fightDue = () => isRecordedBed(fightBed) && bedWaiting(fightBed) && (track === 'fight' || catalogSettled);
        const menuWaiting = () => !!menuBytes && !menuBuffer && !menuFailed && !menuIdle();
        const uiWaiting = () => !!uiBytes && !uiBuffer && !uiFailed;
        if (!menuWaiting() && !uiWaiting() && !fightDue() && !combatWaiting()) return;
        // Held across the awaits so a second unlock cannot start a second copy of a loop.
        decoding = true;
        try {
            if (menuWaiting()) {
                try { const buffer = await ctx.decodeAudioData(menuBytes!.slice(0)); menuBuffer = menuIdle() ? null : buffer; }
                catch { menuFailed = true; }
            }
            if (uiWaiting()) {
                try { uiBuffer = await ctx.decodeAudioData(uiBytes!.slice(0)); }
                catch { uiFailed = true; }
            }
            if (fightUrgent()) await decodeBed(fightBed as RecordedBed);
            // Start the loops before the combat clips, so a long decode does not hold the theme.
            if (track === 'menu') ensureMenu();
            if (track === 'fight') ensureFight();
            for (const [path, bytes] of [...combatBytes]) {
                if (combatBuffers.has(path) || combatFailed.has(path)) continue;
                try { combatBuffers.set(path, await ctx.decodeAudioData(bytes.slice(0))); }
                catch { combatFailed.add(path); }
            }
            if (fightDue()) await decodeBed(fightBed as RecordedBed);
            releaseIdleBeds();
            if (track === 'fight') ensureFight();
        } finally { decoding = false; }
        if (combatWaiting() || menuWaiting() || uiWaiting() || fightDue()) { void decodeReady(); return; }
        if (track === 'menu') ensureMenu();
        if (track === 'fight') ensureFight();
    }

    // ----- Streamed beds (phones, low-memory devices, saving data) -----
    /** A media element with its one graph node (an element can have only one), reused from bed to bed. */
    interface StreamDeck { element: HTMLAudioElement; node: MediaElementAudioSourceNode | null }
    interface StreamedBed { bed: RecordedBed; deck: StreamDeck; element: HTMLAudioElement; loopStart: number; loopEnd: number; token: number; /** The browser wants a gesture before it plays. */ blocked: boolean }
    const streams = new Map<RecordedBed, StreamedBed>();
    let fightStream: StreamedBed | null = null;
    const spareDecks: StreamDeck[] = [];
    let decksOpened = false;
    /** Whether a tap, click or key is being handled (a held pad button calls unlock too), or undefined where the browser does not say. */
    const inGesture = () => (globalThis.navigator as { userActivation?: { isActive?: boolean } } | undefined)?.userActivation?.isActive;
    /**
     * iOS plays a media element outside a gesture only if it was loaded or played inside one, and a fight starts well
     * after its tap. So the first gesture opens two elements (one fades out while the next starts) for every bed to use.
     */
    function openDecks(): void {
        const gesture = inGesture();
        if (!streamBeds || gesture === false) return;
        if (!decksOpened) {
            decksOpened = gesture === true;
            while (spareDecks.length + streams.size < 2) spareDecks.push(createDeck());
            for (const deck of spareDecks) deck.element.load?.();
            // A media element would make iOS treat the game as a music player, which ignores the silent switch. Web Audio alone does not.
            try { const session = (globalThis.navigator as { audioSession?: { type: string } } | undefined)?.audioSession; if (session) session.type = 'ambient'; } catch { /* left as it is */ }
        }
        if (fightStream?.blocked) { fightStream.blocked = false; playStream(fightStream); }
    }
    function createDeck(): StreamDeck {
        const element = new Audio(), deck: StreamDeck = { element, node: null };
        element.preload = 'auto';
        element.loop = true;
        element.addEventListener?.('error', () => safely('bed stream', () => { for (const stream of [...streams.values()]) if (stream.deck === deck) failStream(stream); }));
        return deck;
    }
    /**
     * A bed played from a media element through the same fade, level and duck chain. The browser decodes it as it
     * plays, so the ~140 MB of PCM never exists. Media decoders drop the MP3 priming (the LAME gapless header), so
     * the musical loop runs from 0 to the bed's loop length; the engine wraps it there itself (the element's own
     * `loop` is the backstop while the page is not drawing frames).
     */
    function streamFor(bed: RecordedBed): StreamedBed | null {
        const existing = streams.get(bed);
        if (existing) return existing;
        if (typeof Audio !== 'function' || slot(bed).failed) return null;
        const deck = spareDecks.shift() ?? createDeck();
        deck.element.src = assetUrl(FIGHT_BED_SPECS[bed].path);
        const stream: StreamedBed = { bed, deck, element: deck.element, loopStart: 0, loopEnd: FIGHT_BED_SPECS[bed].loopSeconds, token: 0, blocked: false };
        streams.set(bed, stream);
        return stream;
    }
    function failStream(stream: StreamedBed): void {
        const { bed } = stream;
        slot(bed).failed = true;
        if (fightStream === stream) stopFightSample(0);
        if (streams.get(bed) === stream) releaseStream(bed, stream);
        if (bed === fightBed && track === 'fight' && ctx && !timer) startMusic();
    }
    function releaseStream(bed: RecordedBed, stream: StreamedBed): void {
        streams.delete(bed);
        stream.token++;
        try { stream.element.pause(); stream.element.removeAttribute?.('src'); stream.element.load?.(); } catch { /* gone */ }
        try { stream.deck.node?.disconnect(); } catch { /* gone */ }
        if (spareDecks.length < 2) spareDecks.push(stream.deck);
    }
    /** Start or resume the element. One the browser refused waits for the next gesture (openDecks) instead of asking on every frame. */
    function playStream(stream: StreamedBed): void {
        if (stream.blocked || hidden) return;
        const result = stream.element.play();
        if (result && typeof result.catch === 'function') void result.catch(error => { if ((error as Error | null)?.name === 'NotAllowedError') stream.blocked = true; });
    }
    /** Keep a streamed bed going, wrap it at its musical length and keep the bar clock on it. Cheap; runs with ensureFight each frame. */
    function followStream(): void {
        const stream = fightStream;
        if (!stream || !ctx || !fightClock) return;
        // Paused by a hidden tab, an iOS interruption or a refused start.
        if (stream.element.paused) { playStream(stream); return; }
        const position = stream.element.currentTime, length = stream.loopEnd - stream.loopStart;
        if (position >= stream.loopEnd) {
            const into = position - stream.loopEnd;
            try { stream.element.currentTime = stream.loopStart + into; } catch { return; }
            fightClock.startedAt = ctx.currentTime - into;
            return;
        }
        // Not while it waits for data (readyState under 3): the clock moves once, when the song goes on.
        if (stream.element.readyState < 3) return;
        const startedAt = ctx.currentTime - (position - stream.loopStart), drift = Math.abs(startedAt - fightClock.startedAt) % length;
        if (Math.min(drift, length - drift) <= STREAM_DRIFT_SECONDS) return;
        fightClock.startedAt = startedAt;
        stopLayer(LAYER_RAMP);
    }

    /** One decoded combat clip (or the shared click) through a pooled chain on the effects bus. `level` may exceed 1 for a quiet file. */
    function playBuffer(buffer: AudioBuffer, at: number, level: number, pan: number): void {
        if (!ctx || !pool) return;
        const chain = pool.acquire(POOL_OUTPUT.sfx, !!pan, ctx.currentTime);
        chain.input.gain.value = level;
        if (chain.panner) chain.panner.pan.value = Math.max(-1, Math.min(1, pan));
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(chain.input);
        chain.source = source;
        chain.until = at + buffer.duration;
        source.start(at);
    }
    /** A synthesised voice through the effects bus (and so the limiter and the master), at `level` and `pan`. */
    function playSynth(name: SoundName, at: number, level: number, pan: number | undefined): void {
        if (!ctx || !sfx) return;
        const gain = ctx.createGain(); gain.gain.value = level;
        let out: AudioNode = gain;
        if (pan && typeof ctx.createStereoPanner === 'function') {
            const panner = ctx.createStereoPanner(); panner.pan.value = Math.max(-1, Math.min(1, pan));
            gain.connect(panner); out = panner;
        }
        out.connect(sfx);
        // Not pooled: the synth nodes inside stay connected to this gain until they finish (synth is the rare fallback).
        SOUND_VOICES[name](ctx, gain, at);
    }

    // ----- Context and unlock -----
    /** Build the context and the graph. Inside the first gesture; any failure leaves the game silent, never broken. */
    function createContext(): boolean {
        const Context = (window as unknown as AudioWindow).AudioContext ?? (window as unknown as AudioWindow).webkitAudioContext;
        if (!Context) return false;
        let context: AudioContext;
        // The recorded loops are 48 kHz. Playing them at another rate resamples the wrap and can click.
        try { context = new Context({ sampleRate: GROOVE_MUSIC_RATE }); }
        catch { try { context = new Context(); } catch { return false; } }
        try {
            const gain = (value: number) => { const node = context.createGain(); node.gain.value = value; return node; };
            const shape = (node: DynamicsCompressorNode, limit: { threshold: number; knee: number; ratio: number; attack: number; release: number }) => {
                node.threshold.value = limit.threshold; node.knee.value = limit.knee; node.ratio.value = limit.ratio;
                node.attack.value = limit.attack; node.release.value = limit.release;
            };
            master = gain(masterLevel()); sfx = gain(volume.sfx); musicBus = gain(volume.music * .5); focus = gain(1);
            // Effects are limited on their own bus, with the curve that used to sit on the output.
            // Music joins after that, so a stack of hits cannot pump the bed. The ceiling only
            // catches a sum that would clip; the default music level stays under its knee.
            sfxLimiter = context.createDynamicsCompressor();
            const ceiling = context.createDynamicsCompressor();
            shape(sfxLimiter, SFX_LIMIT); shape(ceiling, OUTPUT_LIMIT);
            // Beds (menu, fight, story, layers, synth songs) → bedSum → bedDuck → low-pass → musicMix.
            // Stingers → stingerGain → stingerDuck → musicMix (no scene duck, no filter). musicMix → master.
            bedSum = gain(1); bedDuckNode = gain(1); musicMix = gain(1); stingerDuckNode = gain(1);
            bedLowpass = context.createBiquadFilter(); bedLowpass.type = 'lowpass'; bedLowpass.Q.value = .7; bedLowpass.frequency.value = 20000;
            stingerGain = gain(volume.music); storyLevel = gain(volume.music * STORY_TRIM); layerLevel = gain(volume.music);
            ambienceBus = gain(volume.sfx * AMB_TRIM); ambDuckNode = gain(1); uiBus = gain(volume.sfx); voiceBus = gain(volume.sfx * VOICE_TRIM);
            bedSum.connect(bedDuckNode).connect(bedLowpass).connect(musicMix);
            stingerGain.connect(stingerDuckNode).connect(musicMix);
            storyLevel.connect(bedSum); layerLevel.connect(bedSum); musicBus.connect(bedSum);
            musicMix.connect(master);
            ambienceBus.connect(ambDuckNode).connect(master);
            // UI keeps the effects limiter (and so the click's calibration) but none of the ducks.
            uiBus.connect(sfxLimiter);
            voiceBus.connect(master);
            sfx.connect(sfxLimiter); sfxLimiter.connect(master);
            // Nothing else reaches the destination: every sound passes the master and the ceiling (AUDIO_SPEC §9).
            master.connect(focus).connect(ceiling).connect(context.destination);
            bedDuck.attach(bedDuckNode.gain); stingerDuck.attach(stingerDuckNode.gain); ambDuck.attach(ambDuckNode.gain);
            pool = new ChainPool(context, [sfx, uiBus, voiceBus, stingerGain, ambienceBus]);
            const onState = () => safely('statechange', () => stateChanged());
            if (typeof context.addEventListener === 'function') context.addEventListener('statechange', onState);
            else (context as { onstatechange: unknown }).onstatechange = onState;
        } catch (error) {
            if (dev) console.warn('audio: the mixer could not be built; the game runs silent', error);
            try { void context.close?.(); } catch { /* ignore */ }
            master = sfx = musicBus = focus = bedSum = bedDuckNode = musicMix = stingerDuckNode = stingerGain = storyLevel = layerLevel = null;
            ambienceBus = ambDuckNode = uiBus = voiceBus = null; sfxLimiter = null; bedLowpass = null; pool = null;
            return false;
        }
        ctx = context;
        return true;
    }
    /** The context reached 'running' (a gesture, a tab shown again, an iOS interruption over). */
    function onRunning(): void {
        everRan = true;
        void decodeReady(); decodeClips(); applyLoops(); kickTracks();
    }
    function kickTracks(): void {
        if (track === 'menu') ensureMenu();
        else if (track === 'fight') ensureFight();
        else if (track === 'story' && ensureStory()) { /* recorded story loop */ }
        else if (track && !timer) startMusic();
    }
    /**
     * Create or resume the context. Idempotent and cheap (a running context returns at once), so it is safe on every
     * gesture and on every frame a pad button is held. Resumes from any state but running: iOS reports 'interrupted'.
     * Returns false where Web Audio is missing, the mixer failed, or the browser still blocks it.
     */
    function unlock(): boolean {
        releaseFiles();
        openDecks();
        if (ctx && ctx.state === 'running') { if (!everRan) onRunning(); return true; }
        if (!ctx) {
            if (typeof window === 'undefined' || !createContext() || !ctx) return false;
            if ((ctx as AudioContext).state === 'running') { onRunning(); return true; }
        }
        const context = ctx as AudioContext;
        // A hidden tab stays suspended until it is shown again (setHidden).
        if (hidden || (context.state as string) === 'closed') return false;
        // Called inside the gesture, every time: iOS ignores a resume that was not.
        void context.resume().then(() => safely('resume', () => { if (ctx?.state === 'running') onRunning(); }), noop);
        kickTracks();
        return (context.state as string) === 'running';
    }
    /** iOS: 'interrupted' (a call, Siri) or a system suspend while visible. Try at once; else the next gesture or showing the tab resumes it. */
    function stateChanged(): void {
        if (!ctx) return;
        const state = ctx.state as string;
        log(null, state, 'context');
        if (state === 'running') { onRunning(); return; }
        if (hidden || state === 'closed' || !everRan) return;
        void ctx.resume().catch(noop);
    }

    /** One overlapping copy of the recorded click. The three menu names share it. */
    function playUi(name: SoundName, at: number, level: number): void {
        if (!ctx || !sfx) return;
        // A delivered ui_cursor / ui_confirm / ui_back replaces the shared click for its name.
        const id = UI_NAME_IDS[name];
        const entry = id ? catalog[id] : undefined;
        if (id && entry && !entry.planned && entry.files.every(path => path !== UI_SELECT_PATH) && startClip(id, entry, { volume: level }, at)) return;
        if (uiBuffer) { playBuffer(uiBuffer, at, UI_SELECT_GAIN * level, 0); return; }
        playSynth(name, at, level, 0);
    }
    function play(name: SoundName, options: PlayOptions = {}): void {
        if (!ctx || !sfx || ctx.state !== 'running' || masterLevel() * volume.sfx <= 0) return;
        const at = ctx.currentTime + (options.delay ?? 0);
        const level = Math.max(0, Math.min(1.5, options.volume ?? 1));
        // Menu clicks retrigger freely. A new press must not cut off or wait out the last one.
        if (UI_SOUNDS.has(name)) { playUi(name, at, level); played++; lastSound = name; return; }
        // The same combat sound twice inside the repeat gap (both fighters trading) is one sound.
        if (!options.delay && at - (lastAt.get(name) ?? -1) < REPEAT_GAP_SECONDS) return;
        lastAt.set(name, at);
        let clip = combatClip(name, options.fighterId);
        if (clip && !combatBuffers.has(clip.path)) {
            // A fighter's own recording that is still loading: the shared clip stands in.
            if (options.fighterId) pullClip(clip.path);
            const shared = sharedClip(name);
            if (shared && combatBuffers.has(shared.path)) clip = shared;
        }
        const buffer = clip ? combatBuffers.get(clip.path) : undefined;
        // Per-clip gain sits after the cue level. The bus limiter keeps a boosted file from clipping.
        if (clip && buffer) playBuffer(buffer, at, level * clip.gain, options.pan ?? 0);
        else playSynth(name, at, level, options.pan);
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
        const stream = fightStream;
        if ((!fightSource && !stream) || !fightFade || !ctx) { fightSource = null; fightStream = null; fightFade = null; fightLevel = null; playingBuffer = null; return; }
        log(fightBed, null, 'loop:bed');
        const source = fightSource, fadeNode = fightFade;
        fightSource = null; fightStream = null; fightFade = null; fightLevel = null; playingBuffer = null;
        const now = ctx.currentTime;
        fadeNode.gain.cancelScheduledValues(now);
        fadeNode.gain.setValueAtTime(Math.max(0, Math.min(1, fadeNode.gain.value)), now);
        if (fade > 0) fadeNode.gain.linearRampToValueAtTime(0, now + fade);
        if (source) {
            try { if (fade <= 0) source.stop(); else source.stop(now + fade + .02); } catch { /* already stopped */ }
            return;
        }
        // A streamed bed: pause the element once the fade is over, unless it has been started again since.
        const token = ++stream!.token;
        const pause = () => safely('bed stream', () => {
            if (stream!.token !== token) return;
            try { stream!.element.pause(); stream!.deck.node?.disconnect(); } catch { /* gone */ }
            releaseIdleBeds();
        });
        if (fade <= 0) pause(); else setTimeout(pause, (fade + .02) * 1000);
    }
    /** Start the recorded fight loop once, faded in. Calling it again while it plays does not restart it. */
    function startFightSample(): void {
        if (!ctx || !master || fightPlaying() || track !== 'fight' || !isRecordedBed(fightBed) || ctx.state !== 'running') return;
        const bed = fightBed;
        let region: { loopStart: number; loopEnd: number };
        let stream: StreamedBed | null = null;
        const row = slot(bed);
        if (streamBeds) {
            stream = streamFor(bed);
            // No element or no media-element node: the synthesised fight loop stands in, as for a failed file.
            if (!stream || typeof ctx.createMediaElementSource !== 'function') { row.failed = true; if (!timer) startMusic(); return; }
            region = { loopStart: stream.loopStart, loopEnd: stream.loopEnd };
        } else {
            if (!row.buffer) return;
            region = fightBedLoopRegion(bed, row.buffer.length, row.buffer.sampleRate);
            if (!(region.loopEnd > region.loopStart)) return;
            if (!row.softened) { softenLoopSeam(row.buffer, region); row.softened = true; }
        }
        if (timer) { clearInterval(timer); timer = undefined; playing = null; }
        const fade = ctx.createGain(), level = ctx.createGain();
        const now = ctx.currentTime;
        fade.gain.setValueAtTime(0, now);
        fade.gain.linearRampToValueAtTime(1, now + FIGHT_FADE);
        level.gain.value = volume.music * FIGHT_BED_SPECS[bed].gain;
        fade.connect(level).connect(bedSum ?? master);
        if (stream) {
            stream.deck.node ??= ctx.createMediaElementSource(stream.element);
            stream.deck.node.connect(fade);
            stream.token++;
            try { stream.element.currentTime = region.loopStart; } catch { /* not seekable yet: it starts at 0, the loop start */ }
            playStream(stream);
            fightStream = stream;
        } else {
            const source = ctx.createBufferSource();
            source.buffer = row.buffer;
            source.loop = true;
            source.loopStart = region.loopStart;
            source.loopEnd = region.loopEnd;
            source.connect(fade);
            source.start(now, region.loopStart);
            fightSource = source; playingBuffer = row.buffer;
        }
        fightFade = fade; fightLevel = level; fightStarts++;
        log(null, bed, 'loop:bed');
        // The bar clock: musical position 0 (the loop downbeat) is at `now`.
        fightClock = { startedAt: now, loopStart: region.loopStart, loopEnd: region.loopEnd, bpm: BED_BPM[bed], beatsPerBar: 4 };
    }
    /** Recorded theme when that bed's file decoded (or streams); the synthesised fight loop if it did not, or the stage has none. */
    function ensureFight(): void {
        if (track !== 'fight') return;
        if (wantsRecorded(fightBed)) {
            if (fightStream) followStream();
            else if (isRecordedBed(fightBed) && (streamBeds || slot(fightBed).buffer)) startFightSample();
            return;
        }
        if (ctx && !timer) startMusic();
    }
    /** The recorded story-map loop is on its way (in scope, not failed): the synthesised story song must not start meanwhile. */
    function storyPending(): boolean {
        const entry = catalog[STORY_ID];
        if (!entry || entry.planned || entry.engine || typeof fetch !== 'function') return false;
        for (const path of entry.files) { const row = clipRows.get(path); if (row && !row.failed && rowNeeded(row)) return true; }
        return false;
    }
    function startMusic(): void {
        // A recorded loop replaces its pattern. The pattern is only the fallback when that file never decodes.
        if (!ctx || timer || (track === 'menu' && menuBuffer)) return;
        if (track === 'fight' && wantsRecorded(fightBed)) return;
        if (track === 'story' && (storyVoice || storyPending())) return;
        nextStep = ctx.currentTime + .08; step = 0; playing = track;
        // Look a little ahead of the clock so a busy frame never drops a note.
        timer = setInterval(() => safely('synth music', () => {
            if (!ctx || !track || ctx.state !== 'running' || (track === 'menu' && menuBuffer)) return;
            if (track === 'fight' && wantsRecorded(fightBed)) return;
            if (track === 'story' && (storyVoice || storyPending())) return;
            if (playing !== track) { playing = track; step = 0; nextStep = Math.max(nextStep, ctx.currentTime + .05); }
            if (nextStep < ctx.currentTime - .5) nextStep = ctx.currentTime + .05;
            const song = SONGS[track];
            while (nextStep < ctx.currentTime + .25) { scheduleStep(song, step++, nextStep); nextStep += 60 / song.bpm / 4; }
        }), 60);
    }
    function stopMenuSample(fade: number): void {
        if (!menuSource || !menuGain || !ctx) { menuSource = null; menuGain = null; return; }
        log('menu', null, 'loop:menu');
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
        log(null, 'menu', 'loop:menu');
    }
    /** Recorded theme when the file decoded; the synthesised menu loop only if it did not. */
    function ensureMenu(): void {
        if (track !== 'menu') return;
        if (menuBuffer) { startMenuSample(); return; }
        // Dropped for a fight (menuIdle): decode it again.
        if (ctx && menuBytes && !menuFailed && !decoding && catalogSettled) void decodeReady();
        if (menuFailed && ctx && !timer) startMusic();
    }
    /** Fetch the selected bed for its fight, and decode it once it is here (during the menus too, after the menu theme). */
    function kickFightDecode(): void {
        if (!isRecordedBed(fightBed) || streamBeds) return;
        if (track === 'fight') pullBed(fightBed);
        const row = slot(fightBed);
        if (row.bytes && !row.buffer && !row.failed && !decoding && (track === 'fight' || catalogSettled)) void decodeReady();
    }
    /** The prepared bed has become the playing fight bed: the fight keeps it (and its zone) from here on. */
    function settlePrepared(): void {
        if (preparedBed && track === 'fight' && fightBed === preparedBed) { preparedBed = null; syncScopes(); }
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
        log(previous, next, 'track');
        settlePrepared();
        syncScopes();
        if (previous === 'menu') stopMenuSample(MENU_FADE_OUT);
        // The source fading out keeps the buffer until it stops.
        if (menuIdle()) menuBuffer = null;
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
        if (next === fightBed) {
            settlePrepared();
            if (track === 'fight') { ensureFight(); kickFightDecode(); }
            return;
        }
        fightBed = next;
        // A new bed restarts its layer on the new bed's own bar grid.
        stopLayer(LAYER_RAMP);
        settlePrepared();
        syncScopes();
        if (track !== 'fight') { releaseIdleBeds(); kickFightDecode(); return; }
        stopFightSample(FIGHT_FADE);
        clearInterval(timer); timer = undefined; playing = null;
        releaseIdleBeds();
        if (wantsRecorded(next)) { ensureFight(); kickFightDecode(); return; }
        if (ctx) startMusic();
    }
    /** Download the theme of the match being loaded, beside its art; null when that launch failed or the player left. */
    function prepareBed(bed: FightBed | null): void {
        if (bed) releaseFiles();
        preparedBed = bed && isRecordedBed(bed) ? bed : null;
        settlePrepared();
        scopesDirty = true;
        syncScopes();
        if (!preparedBed) { releaseIdleBeds(); return; }
        // A theme that failed before (a dropped connection) is tried again for a new match: once per match, never in a loop.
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
        scopesDirty = true;
        syncScopes();
    }
    // ===== Engine v2: catalog clips, voices, ducks, loops and the music directive =====

    /** Bar clock of the recorded fight bed that is playing (null otherwise). */
    let fightClock: BedClock | null = null;
    /** Scopes: boot always; the caller's (requireScopes / direct); the coming match's fighters; the prepared or playing zone. */
    let externalScopes: readonly Scope[] = [], externalRef: readonly Scope[] | null = null, fighterScopes = new Set<Scope>(), requiredScopes = new Set<Scope>(['boot']);
    let scopesDirty = true, scopedPrepared: RecordedBed | null | undefined, scopedFight: RecordedBed | null | undefined;
    /** Loops the directive asks for. A weather bed and the story loop decode only while they are wanted. */
    const wantedIds = new Set<SoundId>();
    interface ClipRow {
        path: string; policy: ClipPolicy; scopes: Set<Scope>; ids: SoundId[]; loopEntry: SoundCatalogEntry | null;
        bytes: ArrayBuffer | null; buffer: AudioBuffer | null;
        /** Failed: an HTTP error or a decode error is permanent (`dead`); a network error may be fetched again when its scope returns, or later while it is in scope (retryLost). */
        failed: boolean; dead: boolean; fetching: Promise<void> | null;
        decoding: Promise<AudioBuffer | null> | null; generation: number;
        /** Played on demand outside its scope (the retain line in a match that did not prepare its fighter): kept from then on. */
        pinned: boolean;
    }
    const clipRows = new Map<string, ClipRow>();
    for (const [id, entry] of Object.entries(catalog) as [SoundId, SoundCatalogEntry][]) {
        if (entry.engine || entry.planned) continue;
        for (const path of entry.files) {
            let row = clipRows.get(path);
            if (!row) {
                row = { path, policy: clipPolicy(path, entry), scopes: new Set(), ids: [], loopEntry: null, bytes: null, buffer: null, failed: false, dead: false, fetching: null, decoding: null, generation: 0, pinned: false };
                clipRows.set(path, row);
            }
            row.scopes.add(entry.scope); row.ids.push(id);
            if (entry.loop) row.loopEntry = entry;
        }
    }
    const rowWanted = (row: ClipRow) => { for (const id of row.ids) if (wantedIds.has(id)) return true; return false; };
    const rowNeeded = (row: ClipRow) => { if (row.pinned) return true; for (const scope of row.scopes) if (requiredScopes.has(scope)) return true; return rowWanted(row); };
    const rowWantsPcm = (row: ClipRow) => rowNeeded(row) && (row.policy === 'resident' || (row.policy === 'wanted' && rowWanted(row)));
    /** A decoded buffer for a catalog path: the clip cache, the legacy combat clips or the shared click. */
    const bufferFor = (path: string): AudioBuffer | null =>
        clipRows.get(path)?.buffer ?? combatBuffers.get(path) ?? (path === UI_SELECT_PATH ? uiBuffer : null) ?? null;

    /** Recompute the required scopes when an input changed. Free when nothing did (it runs every frame). */
    function syncScopes(): void {
        const fightZone = track === 'fight' && isRecordedBed(fightBed) ? fightBed : null;
        if (!scopesDirty && preparedBed === scopedPrepared && fightZone === scopedFight) return;
        scopesDirty = false; scopedPrepared = preparedBed; scopedFight = fightZone;
        const required = new Set<Scope>(['boot', ...externalScopes, ...fighterScopes]);
        if (preparedBed) required.add(`zone:${BED_ZONES[preparedBed]}` as Scope);
        if (fightZone) required.add(`zone:${BED_ZONES[fightZone]}` as Scope);
        for (const id of wantedIds) { const entry = catalog[id]; if (entry) required.add(entry.scope); }
        requiredScopes = required;
        syncClips();
    }
    /** Fetch what the scopes need; drop the bytes and PCM of what they no longer need (never a buffer that is playing). */
    function syncClips(): void {
        if (filesHeld || typeof fetch !== 'function') return;
        for (const row of clipRows.values()) {
            const needed = rowNeeded(row);
            if (row.policy === 'legacy') { if (needed) pullClip(row.path); continue; }
            if (!needed) {
                if (row.buffer && bufferBusy(row.buffer)) continue;
                if (row.bytes || row.buffer || (row.failed && !row.dead) || row.fetching || row.decoding) {
                    // Fetched again (normally from the browser cache) when the scope comes back. A dead file stays failed.
                    row.bytes = null; row.buffer = null; row.failed = row.dead; row.generation++;
                }
                continue;
            }
            // Still in scope but no longer wanted decoded (a weather bed that stopped): keep the file, drop the PCM.
            if (!rowWantsPcm(row) && row.policy !== 'stinger' && row.buffer && !bufferBusy(row.buffer)) row.buffer = null;
            if (!row.bytes && !row.buffer && !row.failed && !row.fetching) void fetchClip(row);
        }
        decodeClips();
    }
    const failedLogged = new Set<string>();
    function markFailed(row: ClipRow, why: 'missing' | 'network' | 'decode'): void {
        row.failed = true;
        row.dead = why !== 'network';
        if (!row.dead) retryLater();
        if (dev && !failedLogged.has(row.path)) { failedLogged.add(row.path); console.debug(`audio: ${row.path} ${why}; its fallback plays`); }
    }
    function fetchClip(row: ClipRow): Promise<void> {
        if (row.fetching) return row.fetching;
        if (typeof fetch !== 'function') return Promise.resolve();
        const generation = row.generation;
        const fetching = fetchFile(row.path).then(result => { safely('clip load', () => {
            row.fetching = null;
            if (generation !== row.generation) { if (rowNeeded(row) && !row.bytes && !row.failed) void fetchClip(row); return; }
            if (!result || result === MISSING) { markFailed(row, result === MISSING ? 'missing' : 'network'); return; }
            retryDelay = RETRY_FIRST_MS;
            row.bytes = result;
            decodeClips();
        }); });
        row.fetching = fetching;
        return fetching;
    }
    let activeDecodes = 0;
    /** At most two clip decodes at once, separate from the long beds, so an announcer line never waits on a theme. */
    function decodeClips(): void {
        if (!ctx) return;
        while (activeDecodes < MAX_CLIP_DECODES) {
            let best: ClipRow | null = null, bestRank = -1;
            for (const row of clipRows.values()) {
                if (!row.bytes || row.buffer || row.failed || row.decoding || !rowWantsPcm(row)) continue;
                const rank = rowWanted(row) ? 2 : row.scopes.has('boot') ? 1 : 0;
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
            if (!buffer) { markFailed(row, 'decode'); return null; }
            if (row.loopEntry) { try { softenLoopSeam(buffer, clipLoopRegion(row.loopEntry, buffer.length, buffer.sampleRate)); } catch { /* left as decoded */ } }
            row.buffer = buffer;
            return buffer;
        })();
        row.decoding = decoding;
        void decoding.then(() => { safely('clip decode', () => { decodeClips(); applyLoops(); }); });
        return decoding;
    }
    /** Fetch (if needed) and decode one row for a sound played now. The row is pinned so a scope change cannot drop it mid-load. */
    function loadRow(row: ClipRow): Promise<AudioBuffer | null> {
        if (row.buffer) return Promise.resolve(row.buffer);
        if (row.failed || !ctx) return Promise.resolve(null);
        if (row.bytes) return decodeRow(row);
        row.pinned = true;
        return fetchClip(row).then(() => row.bytes && !row.failed ? decodeRow(row) : null);
    }
    /** Ask for the clips of these scopes (boot is always kept). Idempotent; free when the list is unchanged (same array or same items). */
    function requireScopes(scopes: readonly Scope[]): void {
        if (scopes === externalRef) return;
        externalRef = scopes;
        let same = scopes.length === externalScopes.length;
        for (let i = 0; same && i < scopes.length; i++) same = scopes[i] === externalScopes[i];
        if (same) return;
        externalScopes = scopes.slice();
        scopesDirty = true;
        syncScopes();
    }

    // ----- One-shot voices -----
    interface ClipVoice { id: SoundId; bus: Bus; priority: number; startedAt: number; endsAt: number; source: AudioBufferSourceNode; chain: VoiceChain; buffer: AudioBuffer; path: string }
    const voices: ClipVoice[] = [];
    const lastIdAt = new Map<SoundId, number>(), variantBags = new Map<SoundId, number[]>(), lastVariant = new Map<SoundId, number>();
    let koGateUntil = -1, lastImpactDuck = -Infinity, lastId: SoundId | null = null;
    const silentLogged = new Set<SoundId>();
    const busVolume = (bus: Bus) => masterLevel() * (bus === 'music' ? volume.music : volume.sfx);
    const busNode = (bus: Bus): AudioNode | null => bus === 'sfx' ? sfx : bus === 'ui' ? uiBus : bus === 'voice' ? voiceBus : bus === 'music' ? stingerGain : ambienceBus;
    function bufferBusy(buffer: AudioBuffer): boolean {
        for (const voice of voices) if (voice.buffer === buffer) return true;
        for (const loop of loopSlots()) if (loop && loop.buffer === buffer) return true;
        for (const loop of stoppingLoops) if (loop.buffer === buffer) return true;
        return false;
    }
    /** Shuffled variants with no immediate repeat, also across a reshuffle. No allocation once the bag exists. */
    function pickVariant(id: SoundId, count: number): number {
        if (count <= 1) return 0;
        let bag = variantBags.get(id);
        if (!bag) { bag = []; variantBags.set(id, bag); }
        if (!bag.length) {
            for (let i = 0; i < count; i++) bag.push(i);
            for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); const t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
            // Picks pop from the end: the first pick of a new bag must not repeat the last pick of the old one.
            if (bag[bag.length - 1] === lastVariant.get(id)) { const t = bag[0]; bag[0] = bag[bag.length - 1]; bag[bag.length - 1] = t; }
        }
        const pick = bag.pop()!;
        lastVariant.set(id, pick);
        return pick;
    }
    function steal(voice: ClipVoice): void {
        const index = voices.indexOf(voice);
        if (index >= 0) voices.splice(index, 1);
        if (!ctx) return;
        const now = ctx.currentTime, param = voice.chain.input.gain;
        try {
            param.cancelScheduledValues(now);
            param.setValueAtTime(param.value, now);
            param.linearRampToValueAtTime(0, now + STEAL_FADE_SECONDS);
            voice.source.stop(now + STEAL_FADE_SECONDS + .005);
        } catch { /* already stopped */ }
        voice.chain.until = Math.min(voice.chain.until, now + STEAL_FADE_SECONDS + .01);
    }
    function reapVoices(now: number): void {
        for (let i = voices.length - 1; i >= 0; i--) if (voices[i].endsAt < now - .05) voices.splice(i, 1);
    }
    /** The voice to steal: lowest priority (not above `priority`), oldest among equals; on `bus`, or anywhere when null. */
    function weakest(bus: Bus | null, priority: number, skip1: ClipVoice | null, skip2: ClipVoice | null): ClipVoice | null {
        let best: ClipVoice | null = null;
        for (const voice of voices) {
            if (voice === skip1 || voice === skip2 || (bus && voice.bus !== bus) || voice.priority > priority) continue;
            if (!best || voice.priority < best.priority || (voice.priority === best.priority && voice.startedAt < best.startedAt)) best = voice;
        }
        return best;
    }
    /**
     * Instance, bus and global limits. The victims are chosen first and stopped only once the new sound is accepted:
     * a full id gives up its own oldest instance; a full bus, then the global cap, its weakest voice of equal or
     * lower priority. With no such voice the new sound is dropped and nothing is stopped.
     */
    function admit(id: SoundId, entry: SoundCatalogEntry): boolean {
        if (!ctx) return false;
        reapVoices(ctx.currentTime);
        let same = 0, onBus = 0, total = voices.length, sameOldest: ClipVoice | null = null;
        for (const voice of voices) {
            if (voice.id === id) { same++; if (!sameOldest || voice.startedAt < sameOldest.startedAt) sameOldest = voice; }
            if (voice.bus === entry.bus) onBus++;
        }
        let own: ClipVoice | null = null, onBusVictim: ClipVoice | null = null, globalVictim: ClipVoice | null = null;
        if (same >= Math.max(1, entry.maxInstances)) { own = sameOldest; onBus--; total--; }
        if (onBus >= BUS_LIMITS[entry.bus]) {
            onBusVictim = weakest(entry.bus, entry.priority, own, null);
            if (!onBusVictim) return false;
            total--;
        }
        if (total >= GLOBAL_VOICE_LIMIT) {
            globalVictim = weakest(null, entry.priority, own, onBusVictim);
            if (!globalVictim) return false;
        }
        if (own) steal(own);
        if (onBusVictim) steal(onBusVictim);
        if (globalVictim) steal(globalVictim);
        return true;
    }
    function startVoice(id: SoundId, entry: SoundCatalogEntry, path: string, buffer: AudioBuffer, opts: Omit<SoundEvent, 'id'>, at: number): boolean {
        if (!ctx || !pool) return false;
        const out = busNode(entry.bus);
        if (!out || !admit(id, entry)) return false;
        const pannable = entry.bus === 'sfx' || entry.bus === 'ui';
        const chain = pool.acquire(POOL_OUTPUT[entry.bus], !!opts.pan && pannable, ctx.currentTime);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const rate = Math.max(.25, (1 + (random() * 2 - 1) * entry.pitchJitter) * (opts.rate ?? 1));
        source.playbackRate.value = rate;
        const jitterDb = entry.gainJitterDb ?? (entry.bus === 'sfx' ? 1.5 : 0);
        const db = entry.gainDb + (random() * 2 - 1) * jitterDb;
        // The shared click is quiet as delivered; it keeps the boost the menus give it.
        chain.input.gain.value = Math.max(0, Math.min(1.5, opts.volume ?? 1)) * dbToGain(db) * (path === UI_SELECT_PATH ? UI_SELECT_GAIN : 1);
        if (chain.panner) chain.panner.pan.value = Math.max(-1, Math.min(1, (opts.pan ?? 0) * PAN_SCALE));
        source.connect(chain.input);
        chain.source = source;
        const offset = Math.max(0, Math.min(entry.offset ?? 0, buffer.duration));
        source.start(at, offset);
        const length = Math.max(0, buffer.duration - offset) / rate;
        chain.until = at + length;
        const voice: ClipVoice = { id, bus: entry.bus, priority: entry.priority, startedAt: at, endsAt: at + length, source, chain, buffer, path };
        voices.push(voice);
        source.onended = () => { safely('voice end', () => {
            const index = voices.indexOf(voice);
            if (index >= 0) voices.splice(index, 1);
            // A stinger's PCM is held only while it plays.
            const row = clipRows.get(path);
            if (row?.policy === 'stinger' && row.buffer === buffer && !bufferBusy(buffer)) row.buffer = null;
            else if (row && !rowNeeded(row) && row.buffer === buffer && !bufferBusy(buffer)) syncClips();
        }); };
        if (entry.bus === 'voice') duck('voice', VOICE_DUCK.db, VOICE_DUCK.attack, length, VOICE_DUCK.release, at);
        if (entry.duck === 'impact') {
            if (at - lastImpactDuck >= IMPACT_DUCK.gap) { lastImpactDuck = at; duck('impact', IMPACT_DUCK.db, IMPACT_DUCK.attack, IMPACT_DUCK.hold, IMPACT_DUCK.release, at); }
        } else if (entry.duck) duck('stinger', entry.duck.bedDb, STINGER_DUCK.attack, length, STINGER_DUCK.release, at);
        else if (entry.bus === 'music') duck('stinger', STINGER_DUCK.db, STINGER_DUCK.attack, length, STINGER_DUCK.release, at);
        if (id === 'sfx_ko_impact') koGateUntil = Math.max(koGateUntil, at + KO_GATE.seconds);
        return true;
    }
    /** One catalog entry: a decoded variant now; a stinger or voice line loaded on demand and started late if it must. */
    function startClip(id: SoundId, entry: SoundCatalogEntry, opts: Omit<SoundEvent, 'id'>, at: number): boolean {
        if (!ctx) return false;
        const count = entry.files.length, pick = pickVariant(id, count);
        for (let k = 0; k < count; k++) {
            const path = entry.files[(pick + k) % count];
            const buffer = bufferFor(path);
            if (buffer) return startVoice(id, entry, path, buffer, opts, at);
        }
        // Nothing decoded. A stinger (its bytes are kept) or a voice line can wait a moment for its file.
        const row = clipRows.get(entry.files[pick]);
        const onDemand = row && !row.failed && (row.policy === 'stinger' || (row.policy === 'resident' && (entry.bus === 'voice' || entry.bus === 'music')));
        if (!row || !onDemand) return false;
        const path = row.path;
        void loadRow(row).then(decoded => { safely('late start', () => {
            if (!ctx) return;
            const when = Math.max(at, ctx.currentTime);
            if (decoded && when - at <= LATE_START_LIMIT) { startVoice(id, entry, path, decoded, opts, when); return; }
            if (decoded && row.policy === 'stinger' && !bufferBusy(decoded)) row.buffer = null;
            if (!decoded) playChain(entry.fallback, opts, when, opts.legacy);
        }); });
        return true;
    }
    /**
     * The entry, then its fallback ids, then the legacy SoundName (event override first). Never throws.
     * The event's `legacy` replaces a legacy name the chain already has, and labels lastSound. It never adds a
     * recorded fallback to an id whose manifest fallback is null: null means silent (a missing body fall must not
     * play the medium punch, a missing swing must not play a whole atk_* clip).
     */
    function playChain(start: SoundId | undefined, opts: Omit<SoundEvent, 'id'>, at: number, legacyOverride?: SoundName): boolean {
        let chainLegacy: SoundName | undefined, synthOnly: SoundName | undefined;
        let hops = 0;
        for (let id = start; id && hops < MAX_FALLBACK_HOPS; id = catalog[id]?.fallback, hops++) {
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
            if (!sfx || masterLevel() * volume.sfx <= 0) return true;
            playSynth(synthOnly, at, Math.max(0, Math.min(1.5, opts.volume ?? 1)), opts.pan);
            played++; lastSound = label ?? synthOnly;
            return true;
        }
        if (legacy && ctx) {
            play(legacy, { volume: opts.volume, pan: opts.pan, delay: Math.max(0, at - ctx.currentTime) || undefined, fighterId: opts.fighterId });
            lastSound = legacy;
            return true;
        }
        if (label) lastSound = label;
        if (start && !silentLogged.has(start) && !catalog[start]?.planned && dev) {
            silentLogged.add(start);
            console.debug(`audio: ${start} has no decoded clip yet and no fallback (scope ${catalog[start]?.scope})`);
        }
        return false;
    }
    /** Play a catalog sound. Returns true when something was (or will be, for a loading stinger or line) heard. */
    function playId(id: SoundId, opts: Omit<SoundEvent, 'id'> = {}): boolean {
        const entry = catalog[id];
        if (!entry || entry.engine || !ctx || ctx.state !== 'running' || masterLevel() <= 0) return false;
        const at = ctx.currentTime + Math.max(0, opts.delay ?? 0);
        // The same sound twice inside the repeat gap (both fighters trading) is one sound.
        if (!opts.delay && at - (lastIdAt.get(id) ?? -1) < REPEAT_GAP_SECONDS) return false;
        lastIdAt.set(id, at);
        // The K.O. gate lets the killing blow ring.
        if (entry.bus === 'sfx' && entry.priority < KO_GATE.priority && at < koGateUntil) return false;
        lastId = id;
        return playChain(id, opts, at, opts.legacy);
    }
    function playEvents(events: readonly SoundEvent[]): void {
        for (let i = 0; i < events.length; i++) { const event = events[i]; try { playId(event.id, event); } catch { /* presentation only */ } }
    }

    // ----- Ducks: keyed, the deepest active one wins (AUDIO_SPEC §9) -----
    type DuckKind = DuckRequest['node'] | 'stinger';
    let sceneDuckDb = 0, ambienceDuckDb = 0, lowpassHz = 20000, lowpassApplied: number | null = null;
    /**
     * Dip (or, on ambience with a positive db, swell) under one key: attack, hold, release. `db` is the absolute level
     * that key asks for: under a deeper duck on the same node it changes nothing. `release: 'bar'` holds until the
     * next bed bar. Voice and impact ducks act on the beds and the stingers; scene and stinger ducks on the beds.
     */
    function duck(kind: DuckKind, db: number, attack: number, hold: number, release: number | 'bar', start?: number): void {
        if (!ctx) return;
        const now = ctx.currentTime, from = Math.max(now, start ?? now);
        const rise = Math.max(.001, attack);
        let until = from + rise + Math.max(0, hold), fall = .3;
        if (release === 'bar') { const clock = clockNow(); if (clock) until = Math.max(until, nextBedBar(clock, until, 0).at); }
        else fall = Math.max(.005, release);
        const gain = dbToGain(db);
        if (kind === 'ambience') ambDuck.duck('oneshot', gain, from, rise, until, fall, now);
        else {
            // A cut never lifts a node: a positive request on the music path is ignored.
            const cut = Math.min(1, gain);
            bedDuck.duck(kind, cut, from, rise, until, fall, now);
            if (kind === 'voice' || kind === 'impact') stingerDuck.duck(kind, cut, from, rise, until, fall, now);
        }
        log(null, db, `duck:${kind}`);
        // The K.O. near-silence: let the killing blow ring alone.
        if (kind === 'scene' && db <= -24) koGateUntil = Math.max(koGateUntil, from + KO_GATE.seconds);
    }
    /** The director's sustained levels: the scene duck on the beds, the ambience duck. Written only when they change. */
    function setSustained(scene: number, amb: number): void {
        if (!ctx) { sceneDuckDb = scene; ambienceDuckDb = amb; return; }
        const now = ctx.currentTime;
        if (scene !== sceneDuckDb || !sustainedWritten) {
            bedDuck.level('sustained', dbToGain(Math.min(0, scene)), scene < sceneDuckDb || !sustainedWritten ? SUSTAIN_RAMP.down : SUSTAIN_RAMP.up, now);
            log(sceneDuckDb, scene, 'duck:scene.sustained');
        }
        if (amb !== ambienceDuckDb || !sustainedWritten) {
            ambDuck.level('sustained', dbToGain(Math.min(0, amb)), amb < ambienceDuckDb || !sustainedWritten ? SUSTAIN_RAMP.down * 3 : SUSTAIN_RAMP.up, now);
            log(ambienceDuckDb, amb, 'duck:ambience.sustained');
        }
        sceneDuckDb = scene; ambienceDuckDb = amb; sustainedWritten = true;
    }
    let sustainedWritten = false;
    function applyLowpass(): void {
        if (!ctx || !bedLowpass || lowpassApplied === lowpassHz) return;
        const down = lowpassApplied === null || lowpassHz < lowpassApplied;
        bedLowpass.frequency.setTargetAtTime(Math.max(40, Math.min(lowpassHz, 20000, ctx.sampleRate / 2)), ctx.currentTime, down ? .15 : .3);
        log(lowpassApplied, lowpassHz, 'lowpass');
        lowpassApplied = lowpassHz;
    }

    // ----- Loops: ambience, intensity layer, story map, heartbeat -----
    interface LoopVoice { id: SoundId; source: AudioBufferSourceNode; fade: GainNode; buffer: AudioBuffer }
    const stoppingLoops = new Set<LoopVoice>();
    function startLoop(id: SoundId, out: AudioNode, fadeIn: number, level: number, at?: number, offset = 0, rate = 1): LoopVoice | null {
        const entry = catalog[id];
        if (!ctx || !entry || entry.planned) return null;
        let buffer: AudioBuffer | null = null;
        for (const path of entry.files) { buffer = bufferFor(path); if (buffer) break; }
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
        voice.source.onended = () => { safely('loop end', () => { stoppingLoops.delete(voice); syncClips(); }); };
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
    /** The loop slots, reused (no array per call). */
    const loopList: (LoopVoice | null)[] = [null, null, null, null, null, null];
    function loopSlots(): readonly (LoopVoice | null)[] {
        loopList[0] = ambience.bed.voice; loopList[1] = ambience.crowd.voice; loopList[2] = ambience.weather.voice;
        loopList[3] = layerVoice; loopList[4] = storyVoice; loopList[5] = heartbeatVoice;
        return loopList;
    }
    const running = () => !!ctx && ctx.state === 'running';
    /** The bed clock for internal timing: no copy. */
    const clockNow = (): BedClock | null => fightPlaying() ? fightClock : null;
    function bedClock(): BedClock | null {
        const clock = clockNow();
        return clock ? { ...clock } : null;
    }
    function applyAmbience(): void {
        for (let i = 0; i < AMBIENCE_SLOTS.length; i++) {
            const name = AMBIENCE_SLOTS[i], state = ambience[name];
            if (state.voice && state.voice.id !== state.want) { log(state.voice.id, state.want, `loop:ambience.${name}`); stopLoop(state.voice, AMBIENCE_FADE_OUT); state.voice = null; }
            if (!state.voice && state.want && running() && ambienceBus) {
                state.voice = startLoop(state.want, ambienceBus, AMBIENCE_FADE_IN, dbToGain(catalog[state.want].gainDb));
                if (state.voice) log(null, state.want, `loop:ambience.${name}`);
            }
        }
    }
    /** Stop the layer now, or at the next bar of the bed it follows. */
    function stopLayer(fade: number, atBar = false): void {
        if (!layerVoice) return;
        const clock = atBar && ctx ? clockNow() : null;
        log(layerVoice.id, null, 'loop:layer');
        stopLoop(layerVoice, fade, clock && ctx ? nextBedBar(clock, ctx.currentTime).at : undefined);
        layerVoice = null;
    }
    function applyLayer(): void {
        const clock = clockNow();
        if (layerVoice && (layerVoice.id !== layerWant || !clock || layerVoice.bed !== fightBed)) stopLayer(LAYER_RAMP, !!clock && layerVoice.bed === fightBed);
        if (layerVoice || !layerWant || !clock || !running() || !layerLevel || !isRecordedBed(fightBed)) return;
        const entry = catalog[layerWant];
        if (!entry || entry.planned) return;
        const plan = layerEntry(clock, ctx!.currentTime, entry.loop?.bpm ?? BED_BPM[fightBed]);
        const voice = startLoop(layerWant, layerLevel, .01, dbToGain(entry.gainDb), plan.at, plan.offset, plan.rate);
        if (voice) { layerVoice = { ...voice, bed: fightBed }; log(null, layerWant, 'loop:layer'); }
    }
    /** The recorded story-map loop, once decoded, replaces the synthesised story song. Returns true while it plays. */
    function ensureStory(): boolean {
        if (track !== 'story') return false;
        if (storyVoice) return true;
        const entry = catalog[STORY_ID];
        if (!running() || !storyLevel || !entry || entry.planned) return false;
        storyVoice = startLoop(STORY_ID, storyLevel, FIGHT_FADE, dbToGain(entry.gainDb));
        if (!storyVoice) return false;
        log(null, STORY_ID, 'loop:story');
        if (timer) { clearInterval(timer); timer = undefined; playing = null; }
        return true;
    }
    function stopStory(fade: number): void { if (storyVoice) log(STORY_ID, null, 'loop:story'); stopLoop(storyVoice, fade); storyVoice = null; }
    function applyHeartbeat(): void {
        if (heartbeatRate <= 0) { if (heartbeatVoice) { log(heartbeatApplied, 0, 'loop:heartbeat'); stopLoop(heartbeatVoice, .3); heartbeatVoice = null; } return; }
        if (!heartbeatVoice) {
            const entry = catalog[HEARTBEAT_ID];
            if (!running() || !sfx || !entry || entry.planned) return;
            heartbeatVoice = startLoop(HEARTBEAT_ID, sfx, .2, dbToGain(entry.gainDb + HEARTBEAT_TRIM_DB), undefined, 0, heartbeatRate);
            if (heartbeatVoice) log(0, heartbeatRate, 'loop:heartbeat');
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
        applyAmbience(); applyLayer(); applyHeartbeat(); applyLowpass();
        if (track === 'story') ensureStory();
    }

    /** One frame of the music director's output. Track and bed go through music() and fightBed() exactly as before. */
    let directive: MusicDirective | null = null;
    /** The ids the directive wants decoded, in fixed slots: compared each frame without building anything. */
    const wantSlots: (SoundId | null)[] = [null, null, null, null, null, null];
    function setWant(index: number, id: SoundId | null): boolean {
        if (wantSlots[index] === id) return false;
        wantSlots[index] = id;
        return true;
    }
    function direct(d: MusicDirective): void {
        // The director hands back the same object while nothing changed: only the per-frame upkeep runs.
        if (d === directive) { fightBedSet(d.bed); music(d.track); applyLoops(); return; }
        const previous = directive;
        directive = d;
        if (previous?.state !== d.state) log(previous?.state ?? null, d.state, 'director');
        layerWant = d.layer;
        ambience.bed.want = d.ambience?.bed ?? null;
        ambience.crowd.want = d.ambience?.crowd ?? null;
        const weather = d.ambience?.weather ? WEATHER_IDS[d.ambience.weather] ?? null : null;
        ambience.weather.want = weather && catalog[weather] ? weather : null;
        heartbeatRate = d.heartbeat > 0 ? d.heartbeat : 0;
        let changed = setWant(0, layerWant);
        changed = setWant(1, ambience.bed.want) || changed;
        changed = setWant(2, ambience.crowd.want) || changed;
        changed = setWant(3, ambience.weather.want) || changed;
        changed = setWant(4, d.track === 'story' ? STORY_ID : null) || changed;
        changed = setWant(5, heartbeatRate > 0 ? HEARTBEAT_ID : null) || changed;
        if (changed) {
            wantedIds.clear();
            for (const id of wantSlots) if (id) wantedIds.add(id);
            scopesDirty = true;
        }
        fightBedSet(d.bed);
        music(d.track);
        setSustained(Number.isFinite(d.sceneDuckDb) ? d.sceneDuckDb : 0, typeof d.ambienceDuckDb === 'number' && Number.isFinite(d.ambienceDuckDb) ? d.ambienceDuckDb : 0);
        lowpassHz = d.lowpassHz ?? 20000;
        requireScopes(d.scopes);
        if (scopesDirty) syncScopes();
        for (let i = 0; i < d.ducks.length; i++) { const r = d.ducks[i]; duck(r.node, r.db, r.attack, r.hold, r.release); }
        if (d.cues.length) playEvents(d.cues);
        applyLoops();
    }
    /** Hidden tab: fade the output out over 50 ms, then suspend. Shown: resume a context that has run, and fade in over 150 ms. Never unlocks early. */
    function setHidden(next: boolean): void {
        hidden = next;
        if (!ctx || !focus) return;
        const context = ctx, param = focus.gain, now = context.currentTime;
        clearTimeout(hideTimer); hideTimer = undefined;
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
        if (next) {
            log('visible', 'hidden', 'visibility');
            param.linearRampToValueAtTime(0, now + HIDE_FADE_SECONDS);
            if (context.state !== 'running') { fightStream?.element.pause(); return; }
            hideTimer = setTimeout(() => safely('hide', () => {
                hideTimer = undefined;
                // A media element would play on without the context; followStream resumes it.
                if (hidden) fightStream?.element.pause();
                if (hidden && context.state === 'running') void context.suspend().catch(noop);
            }), HIDE_FADE_SECONDS * 1000 + 10);
            return;
        }
        log('hidden', 'visible', 'visibility');
        const fadeIn = () => {
            const at = context.currentTime;
            param.cancelScheduledValues(at);
            param.setValueAtTime(0, at);
            param.linearRampToValueAtTime(1, at + SHOW_FADE_SECONDS);
        };
        if (context.state === 'running') { param.linearRampToValueAtTime(1, now + SHOW_FADE_SECONDS); return; }
        if (!everRan) { param.setValueAtTime(1, now); return; }
        void context.resume().then(() => safely('show', () => { if (!hidden) { fadeIn(); onRunning(); } }), noop);
    }
    const pcmMB = (buffers: readonly (AudioBuffer | null)[]) => Math.round(buffers.reduce((sum, buffer) => sum + (buffer ? buffer.length * buffer.numberOfChannels * 4 : 0), 0) / 1e4) / 100;
    const clipStats = () => {
        let decoded = 0, bytes = 0, failed = 0;
        for (const row of clipRows.values()) {
            if (row.buffer) { decoded++; bytes += row.buffer.length * row.buffer.numberOfChannels * 4; }
            if (row.failed) failed++;
        }
        return { decoded, mb: Math.round(bytes / 1e4) / 100, failed };
    };

    function setVolume(next: Partial<Volume>): void {
        const over = (from: Volume): Volume => {
            const muted = typeof next.muted === 'boolean' ? next.muted : !!from.muted;
            return { master: clamp01(next.master, from.master), sfx: clamp01(next.sfx, from.sfx), music: clamp01(next.music, from.music), ...(muted ? { muted: true } : {}) };
        };
        volume = over(volume);
        try {
            // Another tab may have saved since: only the settings changed here are written over what is stored now.
            const raw = storage?.getItem(AUDIO_SETTINGS_KEY), kept = raw ? over(readVolume(raw)) : volume;
            storage?.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ master: kept.master, sfx: kept.sfx, music: kept.music, muted: !!kept.muted, mix: AUDIO_MIX_VERSION }));
        } catch { /* not saved */ }
        applyVolume();
    }
    const currentVolume = (): Required<Volume> => ({ master: volume.master, sfx: volume.sfx, music: volume.music, muted: !!volume.muted });
    /** Read-only state for QA and the browser smoke check. */
    function statusNow() {
        const now = ctx?.currentTime ?? 0, stats = clipStats();
        const fightLoop = fightSource && playingBuffer ? { start: fightSource.loopStart, end: fightSource.loopEnd, rate: playingBuffer.sampleRate, samples: playingBuffer.length }
            : fightStream ? { start: fightStream.loopStart, end: fightStream.loopEnd, rate: GROOVE_MUSIC_RATE, samples: Math.round(fightStream.loopEnd * GROOVE_MUSIC_RATE) } : null;
        return {
            context: ctx?.state ?? 'none', unlocked: ctx?.state === 'running', track, played, lastSound, menuStarts,
            menuLoop: menuSource ? { start: menuSource.loopStart, end: menuSource.loopEnd } : null,
            combatReady: combatBuffers.size, combatClips: clipsRequested.size,
            combatShared: sharedClipPaths().filter(path => combatBuffers.has(path)).length, combatSharedClips: sharedClipPaths().length,
            fightBedLoaded: isRecordedBed(fightBed) ? !!slot(fightBed).bytes || !!slot(fightBed).buffer || streams.has(fightBed) : false,
            bedsHeld: RECORDED_BEDS.filter(bed => slot(bed).bytes || slot(bed).buffer || streams.has(bed)).length,
            bedStreaming: streamBeds, filesHeld,
            // Decoded sound held, in MB: the theme, the arena bed, the combat clips and the catalog clips.
            pcmMB: { menu: pcmMB([menuBuffer]), bed: pcmMB(RECORDED_BEDS.map(bed => slot(bed).buffer)), combat: pcmMB([uiBuffer, ...combatBuffers.values()]), clips: stats.mb },
            fightBed, fightStarts,
            fightMusic: fightLevel && fightPlaying() ? fightLevel.gain.value : null,
            fightLoop,
            // Engine v2. clipMB is the decoded catalog-clip PCM only (not the beds, the menu theme or the combat clips).
            scopes: [...requiredScopes].sort(), clipsDecoded: stats.decoded, clipMB: stats.mb, clipsFailed: stats.failed,
            layer: layerVoice?.id ?? null, ambience: ambience.bed.voice?.id ?? null, crowd: ambience.crowd.voice?.id ?? null,
            weather: ambience.weather.voice?.id ?? null, storyLoop: !!storyVoice, heartbeat: heartbeatVoice ? heartbeatRate : 0,
            director: directive?.state ?? null, hidden, muted: !!volume.muted,
            // Per key, plus `bed` and `stinger`: what each music node actually applies (the deepest key wins).
            duckDb: {
                scene: gainToDb(Math.min(bedDuck.keyGain('sustained', now), bedDuck.keyGain('scene', now))), voice: gainToDb(bedDuck.keyGain('voice', now)),
                impact: gainToDb(bedDuck.keyGain('impact', now)), stinger: gainToDb(bedDuck.keyGain('stinger', now)),
                bed: gainToDb(bedDuck.gainAt(now)), stingerPath: gainToDb(stingerDuck.gainAt(now)), ambience: gainToDb(ambDuck.gainAt(now)),
            },
            lowpassHz: bedLowpass ? Math.round(bedLowpass.frequency.value) : lowpassHz, voices: voices.length, lastId,
            chainsCreated: pool?.created ?? 0, chainsActive: pool?.active ?? 0,
        };
    }
    let lastStatus = statusNow();
    if (typeof window !== 'undefined') { if (!filesHeld) requestSamples(); syncScopes(); }
    /** The menu's art is in: load the held sound files, unless the player is saving data (then the first gesture does). */
    function preload(): void { if (!hints.saveData) releaseFiles(); }
    const api = {
        unlock, preload, play, music, setVolume, prepareFighters, prepareBed,
        fightBed: fightBedSet,
        playId, playEvents, direct, requireScopes, bedClock, setHidden,
        volume: currentVolume,
        status: () => (lastStatus = statusNow()),
        /** The `?audiolog=1` entries (empty when the log is off). */
        log: (): readonly AudioLogEntry[] => audioLog,
    };
    // Nothing here may throw into gameplay: each method catches, logs once, and answers with a safe default.
    return guardApi(api, {
        unlock: () => false, playId: () => false, bedClock: () => null, volume: currentVolume, status: () => lastStatus, log: () => audioLog,
    }, (method, error) => console.warn(`audio: ${method}() failed; audio carries on`, error));
}
export type GameAudio = ReturnType<typeof createAudio>;
