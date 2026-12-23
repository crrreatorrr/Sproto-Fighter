#!/usr/bin/env node
// Measures what a cold first visit downloads (not a pass/fail check).
//
//   node scripts/boot-payload.mjs dist                      a build folder, desktop window
//   node scripts/boot-payload.mjs http://127.0.0.1:5173/    a server that is already running
//     --phone          a phone: 844x390, touch, 3x pixels, no memory hint (as iPhones)
//     --memory <GB>    report this much device memory instead (4 = a small Android phone)
//     --save-data      the player asked the browser to use less data
//     --story          the first fight is the first story encounter, not a free fight
//     --settle <ms>    how long the network must be quiet to count as finished (6000)
//     --list <n>       how many of the largest files to list (25)
//     --out <file>     also write the result there
//
// Opens the game in Chromium with an empty cache and counts every response:
//   ready      up to the moment START FIGHT is enabled
//   untouched  until the network is quiet, with no key, click or tap yet (sound cannot play before one)
//   idle       until it is quiet again after a tap on nothing, which unlocks sound
//   fight      only what pressing START FIGHT adds (partner screen, versus card and the fight)
// The first three are running totals. Bytes are transfer sizes; `groups` are the top-level
// public folders and `folders` one level deeper. `repeated` lists files downloaded more than once.
// `held` is what stays decoded at the end: fighter art and sound, from the game's own counters.
// `decoded` adds up every sound decoded during the visit, whether it was kept or not.
//
// A development server sends the code as many unbundled modules (`src`, `node_modules`, `@vite`…)
// and each fighter frame as its own PNG. A release sends one script and one packed sheet per body,
// so compare the other folders, or measure a release build (docs/perf/README.md).
import { chromium } from 'playwright';
import http from 'node:http';
import { createReadStream, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';

const VALUED = new Set(['--out', '--settle', '--list', '--memory']), argv = process.argv.slice(2);
const flag = name => argv.includes(name);
const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const target = argv.find((value, i) => !value.startsWith('--') && !VALUED.has(argv[i - 1])) ?? 'dist';
const settle = Number(arg('--settle') ?? 6000), listed = Number(arg('--list') ?? 25);
const phone = flag('--phone'), story = flag('--story'), remote = /^https?:\/\//i.test(target);

let server, base = target.replace(/\/*$/, '/');
if (!remote) {
  const dir = resolve(target);
  if (!existsSync(join(dir, 'index.html'))) { console.error(`no build at ${dir}`); process.exit(2); }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  server = http.createServer((req, res) => {
    let path = decodeURIComponent(req.url.split('?')[0]); if (path.endsWith('/')) path += 'index.html';
    const file = join(dir, path);
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
    const size = statSync(file).size, range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
    res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    if (range) {
      const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.statusCode = 206; res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`); res.setHeader('Content-Length', end - start + 1);
      return createReadStream(file, { start, end }).pipe(res);
    }
    res.setHeader('Content-Length', size);
    createReadStream(file).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.on('listening', r));
  base = `http://127.0.0.1:${server.address().port}/`;
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const view = phone ? { width: 844, height: 390 } : { width: 1440, height: 900 };
const context = await browser.newContext(phone ? { viewport: view, screen: view, isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : { viewport: view });
// Chromium reports this computer's memory. A phone run hides it, as Safari does, unless --memory gives a number.
const memory = arg('--memory') !== undefined ? Number(arg('--memory')) : phone ? null : undefined;
await context.addInitScript(({ memory, saveData }) => {
  const decoded = window.__decodedSound = [], decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (...args) { return decode.apply(this, args).then(buffer => { decoded.push(buffer.length * buffer.numberOfChannels * 4); return buffer; }); };
  if (memory !== undefined) Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => memory ?? undefined });
  if (saveData) Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: true, effectiveType: '4g', addEventListener() {}, removeEventListener() {} }) });
}, { memory, saveData: flag('--save-data') });
const page = await context.newPage();
const pageErrors = []; page.on('pageerror', error => pageErrors.push(error.message));
const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable');
const requests = new Map(), log = []; let last = Date.now();
cdp.on('Network.requestWillBeSent', e => {
  if (/^(data|blob):/.test(e.request.url)) return;
  const entry = { url: e.request.url, media: e.type === 'Media', bytes: 0, at: null, failed: false };
  requests.set(e.requestId, entry); log.push(entry); last = Date.now();
});
// A streamed song is one long request the browser reads as it plays: count what has arrived, and never wait for its end.
cdp.on('Network.dataReceived', e => { const entry = requests.get(e.requestId); if (entry?.media) { entry.bytes += e.dataLength; entry.at ??= Date.now(); } });
const done = (e, failed) => {
  const entry = requests.get(e.requestId); if (!entry) return;
  entry.at = Date.now(); if (!entry.media) entry.bytes = failed ? 0 : e.encodedDataLength;
  // A media element cancels the request it no longer needs; that is not a failure.
  entry.failed = failed && !e.canceled; last = Date.now();
};
cdp.on('Network.loadingFinished', e => done(e, false));
cdp.on('Network.loadingFailed', e => done(e, true));

const mb = bytes => +(bytes / 1e6).toFixed(2);
const root = new URL(base).pathname;
const pathOf = entry => { const { pathname } = new URL(entry.url, base); return decodeURIComponent(pathname.startsWith(root) ? pathname.slice(root.length) : pathname.replace(/^\/+/, '')) || 'index.html'; };
const snapshot = () => log.filter(e => e.at !== null).map(e => ({ path: pathOf(e), bytes: e.bytes, failed: e.failed }));
const tally = (entries, depth) => {
  const sums = {};
  for (const e of entries) {
    const parts = e.path.split('/'), key = parts.length === 1 ? parts[0] : parts.slice(0, -1).slice(0, depth).join('/');
    sums[key] ??= { requests: 0, bytes: 0 }; sums[key].requests++; sums[key].bytes += e.bytes;
  }
  return Object.fromEntries(Object.entries(sums).sort((a, b) => b[1].bytes - a[1].bytes).map(([key, s]) => [key, { requests: s.requests, mb: mb(s.bytes) }]));
};
const summary = entries => {
  const seen = new Map();
  for (const e of entries) if (e.bytes) seen.set(e.path, [...(seen.get(e.path) ?? []), e.bytes]);
  return {
    requests: entries.length, mb: mb(entries.reduce((n, e) => n + e.bytes, 0)), failed: entries.filter(e => e.failed).length,
    groups: tally(entries, 1), folders: tally(entries, 2),
    largest: [...seen].map(([path, sizes]) => [path, sizes.reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1]).slice(0, listed).map(([path, bytes]) => `${mb(bytes).toFixed(2)} MB ${path}`),
    repeated: [...seen].filter(([, sizes]) => sizes.length > 1).map(([path, sizes]) => `${sizes.length}x ${path}`),
  };
};
const quiet = async () => {
  last = Date.now();
  for (const end = last + 90000; log.some(e => e.at === null && !e.media) || Date.now() - last < settle; await new Promise(r => setTimeout(r, 200)))
    if (Date.now() > end) return console.error(`Still not quiet after 90 s. Unfinished: ${log.filter(e => e.at === null && !e.media).map(pathOf).join(', ') || 'none'}`);
};
const press = selector => page.locator(selector).evaluate(button => button.click());

const t0 = Date.now();
await page.goto(base + '?perf', { waitUntil: 'commit' });
await page.waitForFunction(() => { const b = document.getElementById('start-fight'); return b && !b.disabled && b.textContent.includes('START'); }, null, { timeout: 120000, polling: 50 })
  .catch(async error => { console.error(`The menu never became ready at ${base}. Failed: ${log.filter(e => e.failed).map(e => e.url).join(', ') || 'no request'}. ${pageErrors.join(' ')}`); await browser.close(); server?.close(); throw error; });
const readyMs = Date.now() - t0, ready = summary(snapshot());
await quiet();
const untouched = summary(snapshot());
// A user gesture unlocks audio, as a real first click would.
// A browser moves a finger's tap to a control close by, so stay well clear of all of them.
const [tapX, tapY] = await page.evaluate(() => {
  const clear = (x, y) => !document.elementFromPoint(x, y)?.closest('a, button, input, select, label, summary, canvas, [tabindex], [role]');
  for (const reach of [28, 16, 8]) for (let y = reach; y < innerHeight - reach; y += 6) for (let x = reach; x < innerWidth - reach; x += 6)
    if ([-reach, -reach / 2, 0, reach / 2, reach].every(dy => [-reach, -reach / 2, 0, reach / 2, reach].every(dx => clear(x + dx, y + dy)))) return [x, y];
  return [1, 1];
});
if (phone) await page.touchscreen.tap(tapX, tapY); else await page.mouse.click(tapX, tapY);
await quiet();
const reloads = log.filter(e => pathOf(e) === 'index.html').length - 1;
if (reloads) console.error(`The page loaded ${reloads + 1} times: the tap at ${tapX},${tapY} left it.`);
const before = log.length, idle = summary(snapshot());
const pressed = Date.now();
await press(story ? '#story-worlds' : '#start-fight');
await press('#partner-confirm');
const shown = () => page.evaluate(() => !document.getElementById('fight-view').hidden && document.getElementById('selection-view').hidden && !document.querySelector('dialog[open]'));
if (story) {
  // The story map, then any opening scene: press on until the fight is on screen.
  for (const end = Date.now() + 120000; !(await shown()) && Date.now() < end; await page.waitForTimeout(150))
    await page.evaluate(() => {
      const visible = button => button.getClientRects().length > 0 && !button.disabled;
      const skip = [...document.querySelectorAll('button')].find(button => visible(button) && /^skip/i.test(button.textContent.trim()));
      (skip ?? [...document.querySelectorAll('#journey-actions button')].find(visible))?.click();
    });
}
await page.waitForFunction(() => !document.getElementById('fight-view')?.hidden, null, { timeout: 120000, polling: 50 });
const fightMs = Date.now() - pressed, fightPart = () => log.slice(before).filter(e => e.at !== null).map(e => ({ path: pathOf(e), bytes: e.bytes, failed: e.failed }));
const shownBytes = fightPart().reduce((n, e) => n + e.bytes, 0);
await quiet();
const fight = { ms: fightMs, mbWhenShown: mb(shownBytes), ...summary(fightPart()) };
const held = await page.evaluate(() => {
  const art = window.sprotoAtlasStatus?.(), sound = window.neonRelay?.audioStatus?.();
  return { artMB: art ? +(art.decodedBytes / 1e6).toFixed(1) : null, bodies: art?.ids ?? null, soundMB: sound?.pcmMB ?? null, clipMB: sound?.clipMB ?? null, bedStreaming: sound?.bedStreaming ?? null, context: sound?.context ?? null };
});
const decoded = await page.evaluate(() => { const mb = bytes => +(bytes / 1e6).toFixed(1), all = window.__decodedSound; return { soundMB: mb(all.reduce((a, b) => a + b, 0)), sounds: all.length, largestMB: mb(Math.max(0, ...all)) }; });
const result = {
  build: remote ? target : resolve(target), device: phone ? 'phone' : 'desktop', memory: memory === undefined ? 'this computer' : memory, saveData: flag('--save-data'), firstFight: story ? 'story' : 'free',
  readyMs, ready, untouched, idle, fight, held, decoded, failedUrls: log.filter(e => e.failed).map(e => e.url), pageErrors,
};
console.log(JSON.stringify(result, null, 1));
const out = arg('--out'); if (out) writeFileSync(out, JSON.stringify(result, null, 1) + '\n');
await browser.close(); server?.close();
