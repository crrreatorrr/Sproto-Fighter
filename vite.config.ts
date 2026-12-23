import {execSync} from 'node:child_process';
import {existsSync, readFileSync, readdirSync, rmSync, statSync} from 'node:fs';
import {isAbsolute, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Plugin} from 'vite';
import {defineConfig} from 'vitest/config';

const ATLAS = fileURLToPath(new URL('./public/fighters/pose-atlas.json', import.meta.url));

/**
 * public/fighters/pose-atlas.json stays the single source of truth (installers
 * and checks read and write it), but it is several MB. The game only needs the
 * bodies in the current match, so this publishes it split: an index with every
 * body id, and one small file per body, at /fighters/pose-atlas/<id>.json.
 * The dev server derives them on request; builds emit them next to the full file.
 */
function poseAtlasSplit(): Plugin {
  let cache: {mtime: number; files: Map<string, string>} | null = null;
  const split = () => {
    const mtime = statSync(ATLAS).mtimeMs;
    if (cache?.mtime === mtime) return cache.files;
    const manifest = JSON.parse(readFileSync(ATLAS, 'utf8'));
    const head = {version: manifest.version, revision: manifest.revision};
    const files = new Map<string, string>();
    // Each index entry carries the body's standing pose, so the selection menu can
    // preview a fighter from one small image before its full body is requested.
    const standing = (f: any) => typeof f === 'string' ? f : Object.fromEntries(['url', 'width', 'height', 'anchor', 'bounds'].filter(k => f[k] !== undefined).map(k => [k, f[k]]));
    const preview = (cfg: any) => ({frame: standing(cfg.frames[0]), width: cfg.width, height: cfg.height, anchor: cfg.anchor, ...(cfg.facing === undefined ? {} : {facing: cfg.facing})});
    files.set('index.json', JSON.stringify({...head, fighters: Object.fromEntries(Object.entries(manifest.fighters).map(([id, cfg]) => [id, {preview: preview(cfg)}]))}));
    for (const [id, cfg] of Object.entries(manifest.fighters)) files.set(`${id}.json`, JSON.stringify({...head, fighters: {[id]: cfg}}));
    cache = {mtime, files};
    return files;
  };
  return {
    name: 'pose-atlas-split',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /\/fighters\/pose-atlas\/([^/?]+\.json)(?:\?|$)/.exec(req.url ?? '');
        const body = match && split().get(decodeURIComponent(match[1]));
        if (!body) return next();
        res.setHeader('Content-Type', 'application/json');
        res.end(body);
      });
    },
    generateBundle() {
      for (const [name, source] of split()) this.emitFile({type: 'asset', fileName: `fighters/pose-atlas/${name}`, source});
    },
  };
}

/**
 * Files under public/ that checks and authoring scripts read but the game never
 * requests. They stay in the repository; this keeps Vite's public-folder copy
 * from shipping them in dist/. Paths are relative to public/; a trailing `*.ext`
 * matches every file with that extension directly in the folder. A folder's path
 * leaves out the whole folder.
 * scripts/dist-content-check.mjs proves the build still has every runtime file.
 */
export const DIST_EXCLUDE = [
  // Early versions of the separate Sproto Arcade game. Nothing in the game links to them.
  'arcade',
  // Superseded campaign maps; src/campaignMap.ts loads only campaign-map-250.webp.
  // campaign-map-smoke keeps the originals in the repository.
  'story/campaign-map.webp',
  'story/campaign-map-expanded.webp',
  // Story panels no cutscene in src/storyCutsceneCatalog.ts shows any more. docs/cutscene-art/ uses them as
  // style references. tests/dist-exclude.test.ts keeps this list equal to the unused panels.
  'story/artchick/01-witness.webp', 'story/artchick/02-price.webp', 'story/artchick/03-aftershock.webp', 'story/artchick/04-makers.webp', 'story/artchick/07-over-the-switch.webp', 'story/artchick/08-eggshell-confession.webp',
  'story/morelight/01-the-horizon.webp', 'story/morelight/02-the-truth.webp', 'story/morelight/04-stand-your-ground.webp',
  'story/morelight-mecha/01-disabled.webp', 'story/morelight-mecha/02-the-maker.webp', 'story/morelight-mecha/04-core-failing.webp',
  'story/nick-juicy/01-projections.webp', 'story/nick-juicy/02-choice.webp', 'story/nick-juicy/03-after-the-fight.webp', 'story/nick-juicy/04-morelight.webp', 'story/nick-juicy/07-red-glove.webp', 'story/nick-juicy/08-observatory-from-above.webp',
  'story/trenches/01-wake.webp', 'story/trenches/02-reflection.webp', 'story/trenches/03-march.webp', 'story/trenches/05-choice.webp', 'story/trenches/06-signal-under-the-relay.webp',
  'story/vmu/01-the-guard.webp', 'story/vmu/02-the-creator.webp', 'story/vmu/03-the-last-order.webp',
  'story/vmu-after/01-the-silence.webp', 'story/vmu-after/02-the-look.webp', 'story/vmu-after/03-the-gate.webp',
  'story/yannix/01-awake.webp', 'story/yannix/03-makers.webp', 'story/yannix/04-rigged-market.webp',
  // Shipped but never played (src/combatSfx.ts), and the clip inventory tests read.
  'audio/sfx/combat/ko_02.mp3',
  'audio/sfx/combat/manifest.csv',
  // Loop metadata read by tests/audio-events.test.ts; the player has its own constants.
  'audio/music/*.json',
  // Source hashes and approval lists read by the image and stage checks.
  'portraits/manifest.json',
  'stages/previews/manifest.json',
  'stages/nov04/manifest.json',
  'stages/variations-v2/manifest.json',
  // Originals of the WebP/WOFF2 copies the game loads (scripts/build-images.py,
  // scripts/manifests/media-copies.json): fight backgrounds and story sceneries,
  // story animation sheets, menu frames and buttons, power sprites and the font.
  'stages/higgsfield/*.png',
  'stages/nov04/*.png',
  'stages/variations-v2/*/*.png',
  'story-animations/*.png',
  'cutscenes/*.png', // Story panel masters have runtime WebP copies under story/.
  'menu/higgsfield/*.png',
  'menu/higgsfield/mystic/*.png',
  'fighters/powers/*.png',
  'fonts/PixelifySans.ttf',
];

/** Expand a public-relative pattern whose segments may contain `*` (within one segment). */
function expandPattern(out: string, pattern: string): string[] {
  let paths = [''];
  for (const segment of pattern.split('/')) {
    if (!segment.includes('*')) { paths = paths.map(p => join(p, segment)); continue; }
    const re = new RegExp('^' + segment.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
    paths = paths.flatMap(p => {
      const dir = join(out, p);
      return existsSync(dir) && statSync(dir).isDirectory() ? readdirSync(dir).filter(name => re.test(name)).map(name => join(p, name)) : [];
    });
  }
  return paths;
}

function distExclude(patterns: readonly string[]): Plugin {
  let outDir = 'dist';
  return {
    name: 'dist-exclude',
    apply: 'build',
    configResolved(config) { outDir = config.build.outDir; },
    closeBundle() {
      const root = fileURLToPath(new URL('.', import.meta.url));
      const out = isAbsolute(outDir) ? outDir : join(root, outDir);
      for (const pattern of patterns) for (const target of expandPattern(out, pattern)) rmSync(join(out, target), {recursive: true, force: true});
    },
  };
}

/**
 * Development credentials that metaverse-hub's deploy/scripts/check-dist-secrets.sh (DEV_VALUES)
 * refuses anywhere in a published build. Keep the two lists equal.
 */
const DEV_VALUES = [
  'defaultkey', 'localdb', 'localhttpkey', 'defaulthttpkey', 'defaultencryptionkey',
  'defaultrefreshencryptionkey', 'dev-ticket-hmac-key', 'dev-recovery-pepper', 'dev-audit-key',
];
/** nakama-js names Nakama's stock key once, as the default of a parameter this game always passes. */
const NAKAMA_DEFAULT_KEY = 'DEFAULT_SERVER_KEY = "defaultkey"';

/**
 * Keeps development credentials out of a build that is given VITE_NAKAMA_SERVER_KEY: every build blanks
 * nakama-js's default key, and a keyed build fails if any of its files still holds one of DEV_VALUES.
 * The message names files and values, never the key. tests/keyed-build.test.ts runs it in CI.
 */
function devKeyGuard(): Plugin {
  let keyed = false;
  return {
    name: 'dev-key-guard',
    apply: 'build',
    configResolved(config) { keyed = Boolean(config.env.VITE_NAKAMA_SERVER_KEY); },
    transform(code, id) {
      if (!id.includes('/node_modules/@heroiclabs/nakama-js/')) return;
      const parts = code.split(NAKAMA_DEFAULT_KEY);
      if (parts.length !== 2) this.error(`nakama-js no longer has exactly one \`${NAKAMA_DEFAULT_KEY}\`; update NAKAMA_DEFAULT_KEY in vite.config.ts`);
      return {code: parts.join('DEFAULT_SERVER_KEY = ""'), map: null};
    },
    writeBundle({dir}) {
      if (!keyed || !dir) return;
      const leaks = (readdirSync(dir, {recursive: true}) as string[]).filter(name => statSync(join(dir, name)).isFile()).flatMap(name => {
        const bytes = readFileSync(join(dir, name));
        const found = DEV_VALUES.filter(value => bytes.includes(value));
        return found.length ? [`${name}: ${found.join(', ')}`] : [];
      });
      if (leaks.length) this.error(`this build was given VITE_NAKAMA_SERVER_KEY but still contains development credentials:\n${leaks.join('\n')}`);
    },
  };
}

/** `<package version>+<short commit>` for feedback notes (src/feedback.ts): CI's GITHUB_SHA, else git, else `dev`. */
function buildId(): string {
  const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version as string;
  let commit = (process.env.GITHUB_SHA ?? '').slice(0, 7);
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short HEAD', {cwd: fileURLToPath(new URL('.', import.meta.url)), stdio: ['ignore', 'pipe', 'ignore']}).toString().trim();
    } catch {
      commit = '';
    }
  }
  return `${version}+${commit || 'dev'}`;
}

export default defineConfig({
  base: './',
  define: {__BUILD_ID__: JSON.stringify(buildId())},
  plugins: [poseAtlasSplit(), distExclude(DIST_EXCLUDE), devKeyGuard()],
  // Tests expect the local fallback key, also in a shell or .env that sets a real one.
  test: {include: ['tests/**/*.test.ts'], environment: 'node', env: {VITE_NAKAMA_SERVER_KEY: ''}},
  optimizeDeps: {entries: ['index.html']},
  server: {
    // The retained art sources, QA evidence and runtime frame library contain
    // tens of thousands of files. Watch application code, not this static
    // archive. Restart Vite after adding public files so its public-file index
    // includes them; reload the page after changing existing sprite assets.
    watch: {ignored: ['**/art/**', '**/docs/**', '**/public/**']},
  },
});
