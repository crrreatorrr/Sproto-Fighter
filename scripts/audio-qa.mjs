#!/usr/bin/env node
// Measure every delivered catalog sound against the asset targets (npm run audio:qa). Needs ffmpeg, so CI does not run it.
//
//   node scripts/audio-qa.mjs --run              report only; exit 1 when a file misses its target
//   node scripts/audio-qa.mjs --run --write      also store each result as the entry's `qa` block in docs/audio/sound_manifest.json
//   node scripts/audio-qa.mjs --run --id vo_ko   one id (repeatable)
// Without --run it only prints this note and exits 0, so scripts/run-all.mjs (which starts every script) skips it.
//
// Each file goes through `process-audio.mjs --check` from the audio-overhaul tools
// (AUDIO_OVERHAUL_DIR, default ~/games/audio-overhaul). The stored block is
// { lufs, truePeakDb, leadingSilenceMs, seamClick, checked } and tests/sound-catalog.test.ts holds it to the targets.
// Existing files (status `existing`: the combat clips, the zone themes, the menu theme) are not measured.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const manifestUrl = new URL('docs/audio/sound_manifest.json', root);
const tools = process.env.AUDIO_OVERHAUL_DIR ?? join(homedir(), 'games', 'audio-overhaul');
const processAudio = join(tools, 'scripts', 'process-audio.mjs');
const args = process.argv.slice(2);
const write = args.includes('--write');
const only = new Set(args.flatMap((arg, i) => arg === '--id' && args[i + 1] ? [args[i + 1]] : []));
if (!args.includes('--run')) { console.log('audio-qa: skipped (needs ffmpeg and the audio-overhaul tools; run npm run audio:qa)'); process.exit(0); }

if (!existsSync(processAudio)) { console.error(`audio-qa: ${processAudio} not found (set AUDIO_OVERHAUL_DIR)`); process.exit(2); }
if (spawnSync('ffmpeg', ['-version']).status !== 0) { console.error('audio-qa: ffmpeg is not installed'); process.exit(2); }

/**
 * The loop seam on the decoded PCM, the way the engine plays it: ffmpeg drops the priming, so sample 0 is the downbeat.
 * Same rule as src/audio.ts seamIsClick: a wrap step well above the clip's own sample-to-sample motion is a click.
 * (process-audio's own seam check seeks in the MP3 and misreads the priming, so it is not used.)
 */
function seamClick(path) {
    const run = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', '48000', '-'], { maxBuffer: 256 << 20 });
    if (run.status !== 0) return true;
    const data = new Float32Array(run.stdout.buffer, run.stdout.byteOffset, Math.floor(run.stdout.length / 4));
    if (data.length < 4096) return true;
    const jump = Math.abs(data[0] - data[data.length - 1]);
    const deltas = [];
    for (let i = data.length - 2000; i < data.length; i++) deltas.push(Math.abs(data[i] - data[i - 1]));
    deltas.sort((a, b) => a - b);
    const p95 = deltas[Math.floor(deltas.length * .95)] ?? 0;
    return jump > .02 && jump > p95 * 2.5 + 1e-4;
}

/** process-audio's target kinds. */
function kindOf(sound) {
    if (sound.bus === 'ambience') return 'ambience';
    if (sound.bus === 'ui') return 'ui';
    if (sound.bus === 'music') return sound.loop ? 'music' : 'stinger';
    return 'sfx';
}

const manifest = JSON.parse(readFileSync(manifestUrl, 'utf8'));
const rows = [];
let failed = 0;
for (const sound of manifest.sounds) {
    if (sound.status !== 'new' || !sound.files.length) continue;
    if (only.size && !only.has(sound.id)) continue;
    const paths = sound.files.map(file => fileURLToPath(new URL('public/' + file, root)));
    if (!paths.every(existsSync)) { rows.push([sound.id, 'not delivered']); continue; }
    const kind = kindOf(sound);
    const results = [];
    for (const path of paths) {
        const run = spawnSync('node', [processAudio, '--check', path, '--kind', kind], { encoding: 'utf8', maxBuffer: 16 << 20 });
        try { results.push(JSON.parse(run.stdout)); }
        catch { results.push({ ok: false, problems: [(run.stderr || 'no output').trim().split('\n').pop()] }); }
    }
    // The worst variant speaks for the id.
    const worst = (key, pick) => results.map(r => r[key]).filter(v => typeof v === 'number').reduce((a, b) => a === null ? b : pick(a, b), null);
    const qa = {
        lufs: worst('lufs', (a, b) => Math.abs(b + 20) > Math.abs(a + 20) ? b : a),
        truePeakDb: worst('truePeak', Math.max),
        leadingSilenceMs: (() => { const s = worst('leadingSilence', Math.max); return s === null ? null : Math.round(s * 1000); })(),
        seamClick: sound.loop ? paths.some(seamClick) : false,
        checked: new Date().toISOString().slice(0, 10),
    };
    const problems = results.flatMap(r => r.problems ?? []);
    if (qa.seamClick) problems.push('loop seam clicks');
    if (problems.length) failed++;
    rows.push([sound.id, problems.length ? 'FAIL ' + problems.join('; ') : 'ok', JSON.stringify(qa)]);
    if (write) sound.qa = qa;
}
for (const row of rows) console.log(row.join('  '));
if (write) { writeFileSync(manifestUrl, JSON.stringify(manifest, null, 1) + '\n'); console.log('audio-qa: qa blocks written to docs/audio/sound_manifest.json'); }
console.log(`audio-qa: ${rows.length} ids, ${failed} with problems`);
process.exit(failed ? 1 : 0);
