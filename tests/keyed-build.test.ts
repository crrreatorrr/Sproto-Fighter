// The hub refuses to publish a build that contains a development credential such as Nakama's stock key.
// CI's `web-build` artifact is built without a key, because the local hub downloads it and needs that stock
// key, so the keyed build is proved here: the real page and config, only without copying public/.
import {mkdtempSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const STOCK_KEY = 'defaultkey';
const MADE_UP_KEY = 'testkey-not-real-1234567890abcdef';
let outDir: string;

/** Builds the game with this server key and returns its scripts as one string. */
async function builtCode(serverKey: string): Promise<string> {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VITE_NAKAMA_SERVER_KEY', serverKey);
    await build({root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'silent', build: {outDir, emptyOutDir: true, copyPublicDir: false}});
    const assets = join(outDir, 'assets');
    return readdirSync(assets).filter(name => name.endsWith('.js')).map(name => readFileSync(join(assets, name), 'utf8')).join('\n');
}

describe('server key in a build', () => {
    beforeEach(() => { outDir = mkdtempSync(join(tmpdir(), 'fighter-keyed-build-')); });
    afterEach(() => { vi.unstubAllEnvs(); rmSync(outDir, {recursive: true, force: true}); });

    it('uses the key it is given and drops the stock key', async () => {
        const code = await builtCode(MADE_UP_KEY);
        expect(code.includes(MADE_UP_KEY)).toBe(true);
        expect(code.includes(STOCK_KEY)).toBe(false);
    }, 120_000);

    it('keeps the stock key once, for localhost, when it is given none', async () => {
        expect((await builtCode('')).split(STOCK_KEY).length - 1).toBe(1);
    }, 120_000);

    it('fails when a keyed build still holds a development credential', async () => {
        await expect(builtCode(STOCK_KEY)).rejects.toThrow(/assets\/index-[\w-]+\.js: defaultkey/);
    }, 120_000);
});
