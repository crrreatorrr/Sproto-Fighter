#!/usr/bin/env node
// Generate src/soundCatalog.ts from docs/audio/sound_manifest.json (npm run audio:catalog).
//
//   node scripts/build-sound-catalog.mjs --write   write src/soundCatalog.ts (npm run audio:catalog)
//   node scripts/build-sound-catalog.mjs           check only: exit 1 when src/soundCatalog.ts is out of date
//                                                  (scripts/run-all.mjs runs it this way)
//
// Rules (docs/audio/SOUND_ARCHITECTURE.md §7 and the lead's overrides):
// - Every manifest id except the synth_* placeholders becomes an entry. src/audioTypes.ts SOUND_IDS is the same list.
// - An entry whose file is missing under public/ (or whose status is `planned`) gets `planned: true`
//   and always falls back. Re-run this script after assets land.
// - Manifest `fallback` (AUDIO_SPEC §9 names): `legacy:<SoundName>` gives `legacy` (the old named sound,
//   recorded clip or synth), `synth:<SoundName>` gives `synth`: the synthesised voice of that name, never
//   its recorded clip (a missing swing must not play the whole atk_* swing-and-impact clip), a catalog id
//   gives `fallback`, and the synth_* placeholders give the legacy SoundName of that synth (synth_win → win,
//   synth_lose → lose, synth_round_start → roundStart, synth_menu → menuConfirm, or menuBack for a
//   back/close sound). A null fallback is silence. `synth:SONGS.*` and synth_song_* are the synthesised
//   songs: no legacy (the music engine owns them).
// - The menu theme and the zone fight themes (mus_menu, mus_zone_*) are owned by the bed engine in
//   src/audio.ts: they get `engine: 'bed'` and are never loaded as clips.
// - A file the build leaves out (vite.config.ts DIST_EXCLUDE, e.g. the unused ko_02) gets `engine: 'none'`:
//   kept in the repo, never fetched or played.
// - Loops: intensity layers are 8 bars (128 BPM for Trenches, 125 otherwise), zone ambience, crowd and
//   weather beds 28.5 s, the story map 28 bars at 125 BPM (53.76 s). Every file carries the 1105-sample
//   ffmpeg priming at 48 kHz.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const MANIFEST = new URL('docs/audio/sound_manifest.json', root);
const OUTPUT = new URL('src/soundCatalog.ts', root);

export const ENCODER_DELAY_SAMPLES = 1105;
export const AMBIENCE_LOOP_SECONDS = 28.5;
export const LAYER_BARS = 8;
export const STORY_MAP = { bpm: 125, bars: 28 };
/** BPM of each zone's fight bed. Only Trenches is 128. */
export const layerBpm = id => id === 'mus_layer_trenches' ? 128 : 125;
/** The bed engine's own loops (src/audio.ts FIGHT_BED_SPECS and the menu theme). */
export const BED_LOOPS = {
    mus_menu: { bpm: 125, bars: 30 },
    mus_zone_trenches: { bpm: 128, bars: 192 },
    mus_zone_city: { bpm: 125, bars: 192 },
    mus_zone_yacht: { bpm: 125, bars: 192 },
    mus_zone_castle: { bpm: 125, bars: 192 },
    mus_zone_bar: { bpm: 125, bars: 160 },
    mus_zone_verse: { bpm: 125, bars: 192 },
    mus_zone_hatchery: { bpm: 125, bars: 192 },
    mus_zone_ranch: { bpm: 125, bars: 192 },
};
const SYNTH_LEGACY = { synth_win: 'win', synth_lose: 'lose', synth_round_start: 'roundStart', synth_menu: 'menuConfirm' };
const SOUND_NAMES = new Set(['hitLight', 'hitMedium', 'hitHeavy', 'hitSpecial', 'block', 'justDefend', 'throw', 'tech', 'whooshLight', 'whooshMedium',
    'whooshHeavy', 'shot', 'shotImpact', 'ko', 'roundStart', 'win', 'lose', 'menuMove', 'menuConfirm', 'menuBack', 'dash', 'charge', 'teamSpecial']);
/** Heavy one-shots that dip the music for 250 ms (architecture §6). A manifest `duck` field wins. */
export const IMPACT_DUCKS = new Set(['sfx_ko_slowmo_boom', 'sfx_throw_slam', 'sfx_boss_transform_hit', 'sfx_boss_defeat_explosion']);
const SCOPE = /^(boot|story|boss|weather|zone:(trenches|circuit|yacht|throne|bar|verse|hatchery|ranch)|special:[a-z]+|projectile:[a-z]+|boss:[a-z]+|fighter:[a-z0-9_]+)$/;
const round = (value, digits = 6) => Number(value.toFixed(digits));

/**
 * Loops whose manifest entry carries no length (no loopSeconds, no generation duration): the decoded length of the
 * delivered file (ffmpeg, priming stripped). The shared-pack heartbeat is 289,920 samples at 48 kHz and loops whole.
 */
const MEASURED_LOOPS = { sfx_heartbeat_loop: 6.04 };

function loopFor(sound) {
    if (!sound.loop) return undefined;
    const id = sound.id;
    const explicit = sound.loopSeconds ?? sound.loop?.seconds;
    if (typeof explicit === 'number') return { seconds: explicit, encoderDelaySamples: ENCODER_DELAY_SAMPLES, ...(sound.bpm ? { bpm: sound.bpm } : {}), ...(sound.bars ? { bars: sound.bars } : {}) };
    if (BED_LOOPS[id]) {
        const { bpm, bars } = BED_LOOPS[id];
        return { seconds: round(bars * 240 / bpm), encoderDelaySamples: ENCODER_DELAY_SAMPLES, bpm, bars };
    }
    if (id.startsWith('mus_layer_')) {
        const bpm = layerBpm(id);
        return { seconds: round(LAYER_BARS * 240 / bpm), encoderDelaySamples: ENCODER_DELAY_SAMPLES, bpm, bars: LAYER_BARS };
    }
    if (id === 'mus_story_map') return { seconds: round(STORY_MAP.bars * 240 / STORY_MAP.bpm), encoderDelaySamples: ENCODER_DELAY_SAMPLES, ...STORY_MAP };
    if (id.startsWith('amb_')) return { seconds: AMBIENCE_LOOP_SECONDS, encoderDelaySamples: ENCODER_DELAY_SAMPLES };
    const generated = sound.source?.settings?.duration_seconds;
    if (typeof generated === 'number' && generated > 0) return { seconds: generated, encoderDelaySamples: ENCODER_DELAY_SAMPLES };
    if (MEASURED_LOOPS[id]) return { seconds: MEASURED_LOOPS[id], encoderDelaySamples: ENCODER_DELAY_SAMPLES };
    throw new Error(`${id}: loop with no known length (add loopSeconds to the manifest)`);
}

/** The exact paths in vite.config.ts DIST_EXCLUDE (globs are ignored: no catalog file matches one). */
export function distExcluded() {
    const config = readFileSync(new URL('vite.config.ts', root), 'utf8');
    const list = config.match(/export const DIST_EXCLUDE = \[([\s\S]*?)\];/)?.[1] ?? '';
    return new Set([...list.matchAll(/'([^'*]+)'/g)].map(match => match[1]));
}

/** Pure: manifest + a file-exists check (+ the files the build leaves out) → ordered [id, entry] pairs. */
export function buildCatalog(manifest, exists, excluded = new Set()) {
    const sounds = manifest.sounds.filter(sound => !sound.id.startsWith('synth_'));
    const ids = new Set(sounds.map(sound => sound.id));
    const entries = [];
    for (const sound of sounds) {
        const { id } = sound;
        if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`bad id ${id}`);
        if (!SCOPE.test(sound.scope)) throw new Error(`${id}: bad scope ${sound.scope}`);
        if (!['music', 'ambience', 'sfx', 'ui', 'voice'].includes(sound.bus)) throw new Error(`${id}: bad bus ${sound.bus}`);
        if (sound.variants !== sound.files.length) throw new Error(`${id}: variants ${sound.variants} but ${sound.files.length} files`);
        const entry = {
            files: [...sound.files],
            bus: sound.bus,
            priority: sound.priority,
            maxInstances: sound.maxInstances,
            gainDb: sound.gainDb,
            pitchJitter: sound.pitchJitter,
        };
        if (typeof sound.gainJitterDb === 'number') entry.gainJitterDb = sound.gainJitterDb;
        entry.scope = sound.scope;
        if (typeof sound.offset === 'number') entry.offset = sound.offset;
        const loop = loopFor(sound);
        if (loop) entry.loop = loop;
        const fallback = sound.fallback ?? null;
        if (typeof sound.legacy === 'string') entry.legacy = sound.legacy;
        if (fallback) {
            if (fallback.startsWith('synth:SONGS.')) { /* the synthesised song is the music engine's own fallback */
            } else if (fallback.startsWith('synth:')) {
                const name = fallback.slice('synth:'.length);
                if (!SOUND_NAMES.has(name)) throw new Error(`${id}: unknown synth voice ${fallback}`);
                entry.synth = name;
            } else if (fallback.startsWith('legacy:')) {
                const name = fallback.slice('legacy:'.length);
                if (!SOUND_NAMES.has(name)) throw new Error(`${id}: unknown legacy sound ${fallback}`);
                entry.legacy ??= name;
            } else if (fallback === 'synth_menu') entry.legacy ??= /back|close|lost/.test(id) ? 'menuBack' : 'menuConfirm';
            else if (SYNTH_LEGACY[fallback]) entry.legacy ??= SYNTH_LEGACY[fallback];
            else if (fallback.startsWith('synth_song_')) { /* the synthesised song is the music engine's own fallback */ }
            else if (ids.has(fallback)) entry.fallback = fallback;
            else throw new Error(`${id}: fallback ${fallback} is not a catalog id`);
        }
        if (sound.duck !== undefined && sound.duck !== null) entry.duck = sound.duck;
        else if (IMPACT_DUCKS.has(id)) entry.duck = 'impact';
        if (BED_LOOPS[id]) entry.engine = 'bed';
        else if (sound.files.length && sound.files.every(file => excluded.has(file))) entry.engine = 'none';
        if (sound.status === 'planned' || !sound.files.length || sound.files.some(file => !exists(file))) entry.planned = true;
        entries.push([id, entry]);
    }
    return entries;
}

/** A one-line TypeScript literal: bare keys, single-quoted strings. */
const literal = value => {
    if (Array.isArray(value)) return '[' + value.map(literal).join(', ') + ']';
    if (value && typeof value === 'object') return '{ ' + Object.entries(value).map(([key, item]) => `${key}: ${literal(item)}`).join(', ') + ' }';
    if (typeof value === 'string') return "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
    return String(value);
};

export function renderCatalog(entries) {
    const planned = entries.filter(([, entry]) => entry.planned).length;
    const lines = [
        '// GENERATED by scripts/build-sound-catalog.mjs from docs/audio/sound_manifest.json. Do not edit by hand:',
        '// change the manifest (or drop the files into public/) and run `npm run audio:catalog`.',
        `// ${entries.length} entries, ${planned} planned (file not delivered yet: they fall back).`,
        "import type { SoundName } from './audioEvents';",
        "import type { CatalogEntry, SoundId } from './audioTypes';",
        '',
        'export interface SoundCatalogEntry extends CatalogEntry {',
        "    /** 'bed': a long music bed played by the bed engine in audio.ts (menu theme, zone fight themes), never loaded as a clip.",
        "     *  'none': left out of the build (vite.config.ts DIST_EXCLUDE): never fetched or played. */",
        "    engine?: 'bed' | 'none';",
        '    /** Fallback to the synthesised voice of this name only, never its recorded clip (a missing swing must not play a whole atk_* clip). */',
        '    synth?: SoundName;',
        '}',
        '',
        'export const SOUND_CATALOG: Readonly<Record<SoundId, SoundCatalogEntry>> = {',
        ...entries.map(([id, entry]) => `    ${id}: ${literal(entry)},`),
        '};',
        '',
    ];
    return lines.join('\n');
}

export function generate() {
    const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
    const exists = file => existsSync(new URL('public/' + file.replace(/^\/+/, ''), root));
    return renderCatalog(buildCatalog(manifest, exists, distExcluded()));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const source = generate();
    if (!process.argv.includes('--write')) {
        const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : '';
        if (current !== source) { console.error('src/soundCatalog.ts is out of date (a file landed or the manifest changed): run npm run audio:catalog'); process.exit(1); }
        console.log('src/soundCatalog.ts is up to date');
    } else {
        writeFileSync(OUTPUT, source);
        const count = (source.match(/^ {4}\w+: \{/gm) ?? []).length, planned = (source.match(/planned: true/g) ?? []).length;
        console.log(`src/soundCatalog.ts: ${count} entries, ${planned} planned`);
    }
}
