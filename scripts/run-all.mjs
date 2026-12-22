#!/usr/bin/env node
// Runs every standalone check under scripts/ in parallel and prints one summary.
//
//   node scripts/run-all.mjs            all checks
//   node scripts/run-all.mjs --fast     skip the slow roster-wide audits
//   node scripts/run-all.mjs -j 2       limit parallel processes (default: CPU count)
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

const args = process.argv.slice(2);
let jobs = availableParallelism();
const filters = [];
let fast = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--fast') fast = true;
  else if (args[i] === '-j' || args[i] === '--jobs') jobs = Math.max(1, Number(args[++i]) || 1);
  else filters.push(args[i]);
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
const checks = all.filter(f => !imported.has(f) && !(fast && SLOW.has(f)) && (!filters.length || filters.some(x => f.includes(x))));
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
