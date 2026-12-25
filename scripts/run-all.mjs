#!/usr/bin/env node
// Runs every standalone check under scripts/ in parallel and prints one summary.
//
//   node scripts/run-all.mjs            all checks
//   node scripts/run-all.mjs --fast     skip the slow roster-wide audits
//   node scripts/run-all.mjs -j 2       limit parallel processes (default: CPU count)
//   node scripts/run-all.mjs --part 1/2 one half of the checks, about equally long (CI: one machine each)
//   node scripts/run-all.mjs throw duo  only checks whose file name contains a filter
//   QA_PORTS=5405,5415 node scripts/run-all.mjs -j 2   one fixed dev-server port per worker
//
// A check that exits 0 after saying it skipped itself (no hub, no build, no ffmpeg) is
// labelled SKIP and counted apart from the passes.
// Exit status is non-zero when any check fails. Each failing check's output is
// printed in full after the summary; passing output is kept quiet.
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// Over a minute each on a laptop. `--fast` leaves them out for quick local loops.
const SLOW = new Set(['game-qa.mjs', 'throw-smoke.mjs', 'sprite-scale-qa.mjs', 'sheet-render-qa.mjs']);
// Not checks: this runner and shared helpers.
// perf-baseline.mjs measures loading; it reports numbers rather than passing or failing.
const NOT_CHECKS = new Set(['run-all.mjs', 'prune-unreferenced-fighter-frames.mjs', 'boot-payload.mjs', 'build-sim-bundle.mjs', 'perf-baseline.mjs', 'balance-tournament.mjs', 'frame-data.mjs', 'hitbox-measurements.mjs', 'difficulty-curve.mjs']);

// Seconds on a CI machine, for `--part`: the long ones are dealt out first. Every other check counts as 15.
const LONG = {
  'game-qa.mjs': 940, 'sprite-scale-qa.mjs': 520, 'online-room-browser.mjs': 500, 'throw-smoke.mjs': 465, 'party-browser.mjs': 400,
  'ranked-browser.mjs': 400, 'sheet-render-qa.mjs': 325, 'account-browser.mjs': 195, 'campaign-expansion-browser.mjs': 185, 'story-animation-browser.mjs': 160,
};

const args = process.argv.slice(2);
let jobs = availableParallelism();
const filters = [];
let fast = false;
let part = [1, 1];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--fast') fast = true;
  else if (args[i] === '-j' || args[i] === '--jobs') jobs = Math.max(1, Number(args[++i]) || 1);
  else if (args[i] === '--part') {
    part = (args[++i] ?? '').split('/').map(Number);
    if (part.length !== 2 || !part.every(Number.isInteger) || part[0] < 1 || part[0] > part[1]) {
      console.error('--part needs a number like 1/2.');
      process.exit(2);
    }
  } else filters.push(args[i]);
}

// A file imported or spawned by an aggregate check (story-smoke.mjs,
// motion-fix-smoke.mjs) runs as part of that aggregate, so it is not started a
// second time.
const all = readdirSync(here).filter(f => f.endsWith('.mjs') && !NOT_CHECKS.has(f)).sort();
const imported = new Set();
for (const f of all) {
  const source = readFileSync(join(here, f), 'utf8');
  for (const m of source.matchAll(/import\(\s*['"]\.\/([\w.-]+\.mjs)['"]\s*\)/g)) imported.add(m[1]);
  for (const m of source.matchAll(/['"]scripts\/([\w.-]+\.mjs)['"]/g)) if (m[1] !== f) imported.add(m[1]);
}
const chosen = all.filter(f => !imported.has(f) && !(fast && SLOW.has(f)) && (!filters.length || filters.some(x => f.includes(x))));
// Each check goes to the part that has the least to do so far. The same files give the same parts everywhere.
const load = Array(part[1]).fill(0);
const partOf = new Map();
for (const f of [...chosen].sort((a, b) => (LONG[b] ?? 15) - (LONG[a] ?? 15))) {
  const least = load.indexOf(Math.min(...load));
  load[least] += LONG[f] ?? 15;
  partOf.set(f, least + 1);
}
const checks = chosen.filter(f => partOf.get(f) === part[0]);
if (!checks.length) {
  console.error('No checks match.');
  process.exit(2);
}

// A check that skips itself ends with "SKIP: reason" or "<check name>: skipped...". A check that only
// leaves out a part of its work ("SKIP webkit: not available") goes on and ends with its own result.
const SKIPPED = /^(?:SKIP: |[\w-]+: skipped\b)/;
const skipReason = r => {
  const last = r.code === 0 ? r.stdout.trimEnd().split('\n').at(-1) : '';
  return SKIPPED.test(last) ? last : null;
};

const started = Date.now();
const results = [];
let next = 0;
// QA_PORTS=5405,5415 gives each parallel worker its own fixed port (QA_PORT for the browser checks), so
// two checks never ask for the same one. Without it each check's dev server picks its own port.
const ports = (process.env.QA_PORTS ?? '').split(',').map(Number).filter(Boolean);
if (ports.length && ports.length < jobs) jobs = ports.length;
function run(file, worker) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const env = ports.length ? { ...process.env, QA_PORT: String(ports[worker]) } : process.env;
    const child = spawn(process.execPath, [join('scripts', file)], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '', stdout = '';
    child.stdout.on('data', d => { output += d; stdout += d; });
    child.stderr.on('data', d => { output += d; });
    child.on('close', code => {
      const seconds = (Date.now() - t0) / 1000;
      const result = { file, code, seconds, output, stdout };
      results.push(result);
      console.log(`${code !== 0 ? 'FAIL' : skipReason(result) ? 'SKIP' : 'PASS'}  ${seconds.toFixed(1).padStart(6)}s  ${file}`);
      resolve();
    });
  });
}
async function worker(index) {
  while (next < checks.length) await run(checks[next++], index);
}
console.log(`Running ${checks.length} checks with ${Math.min(jobs, checks.length)} parallel jobs${fast ? ' (--fast)' : ''}.`);
await Promise.all(Array.from({ length: Math.min(jobs, checks.length) }, (_, index) => worker(index)));

const failed = results.filter(r => r.code !== 0);
const skipped = results.filter(skipReason);
for (const r of failed) {
  console.log(`\n===== ${r.file} (exit ${r.code}) =====\n${r.output.trimEnd()}`);
}
console.log(`\n${results.length - failed.length - skipped.length}/${results.length} checks passed${skipped.length ? `, ${skipped.length} skipped` : ''} in ${((Date.now() - started) / 1000).toFixed(0)}s.`);
for (const r of skipped) console.log(`Skipped: ${r.file} (${skipReason(r)})`);
if (failed.length) {
  console.log('Failed: ' + failed.map(r => r.file).join(', '));
  process.exit(1);
}
