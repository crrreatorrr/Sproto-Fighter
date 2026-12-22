import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {ROSTER} from '../src/core';

const file = (path: string) => readFileSync(new URL(`../public/arcade/${path}`, import.meta.url), 'utf8');
const GAMES = ['Campaign', 'Box Barrage', 'Tidebreak Marina'] as const;
const SAVE_KEY = 'sproto-long-way-home-v1';

class El {
    hidden = false; disabled = false; textContent = ''; value = 0; attributes = new Map<string, string>(); listeners = new Map<string, (event: unknown) => void>();
    width = 1280; height = 720; style = {}; classList = {toggle() {}, add() {}, remove() {}}; dataset = {};
    firstElementChild = {textContent: ''}; lastElementChild = {value: 0};
    addEventListener(type: string, run: (event: unknown) => void) { this.listeners.set(type, run); }
    querySelector() { return new El(); }
    focus() {} setAttribute() {} getContext() { return pen; }
}
/** A drawing context that accepts every call. */
const pen: unknown = new Proxy(function () {}, {get: (_, key) => key === Symbol.toPrimitive ? () => 0 : pen, set: () => true, apply: () => pen});

/** Runs one game's real script with a stub page, up to its title screen. */
async function boot(game: typeof GAMES[number], storage: Map<string, string> | null = new Map()) {
    const byId = new Map<string, El>(), frames: ((now: number) => void)[] = [];
    let clock = 1000;
    const get = (id: string) => { if (!byId.has(id)) byId.set(id, new El()); return byId.get(id)!; };
    const env = {
        document: {querySelector: get, getElementById: get, createElement: () => new El(), querySelectorAll: () => []},
        window: {addEventListener() {}}, performance: {now: () => clock}, requestAnimationFrame: (run: (now: number) => void) => { frames.push(run); return 0; },
        Image: class { src = ''; naturalWidth = 100; naturalHeight = 100; width = 100; height = 100; complete = true; decode() { return Promise.resolve(); } addEventListener() {} },
        localStorage: {
            getItem: (key: string) => { if (!storage) throw new Error('blocked'); return storage.get(key) ?? null; },
            setItem: (key: string, value: string) => { if (!storage) throw new Error('blocked'); storage.set(key, value); },
            removeItem: (key: string) => { if (!storage) throw new Error('blocked'); storage.delete(key); },
        },
    };
    const code = `${file(`${game}/original-art.js`)}\n${file(`${game}/assets.js`)}\n${file(`${game}/game.js`)}\nreturn {get mode(){return mode;},get time(){return time;},get player(){return player;},setOverlay,loop,ui,begin,`
        + (game === 'Campaign' ? 'names,update,STRIDE,get checkpoint(){return checkpoint;},clearRoute(){enemies=[];gate=null;}' : '') + '};';
    const api = new Function(...Object.keys(env), code)(...Object.values(env)) as Record<string, any>;
    for (let i = 0; i < 20 && api.mode === 'loading'; i++) await new Promise(done => setTimeout(done));
    expect(api.mode, game).toBe('title');
    const press = (id: string, detail = 0) => get(id).listeners.get('click')!({detail});
    return {api, get, press, wait: (ms: number) => { clock += ms; }};
}

describe('bundled arcade games', () => {
    it.each(GAMES)('%s: a jump press cannot skip the knockout or win screen (C14)', async game => {
        const {api, press, wait} = await boot(game);
        press('start');
        expect(api.mode).toBe('play');
        for (const screen of ['lost', 'won']) {
            api.setOverlay(screen, '', '', '', '');
            wait(100); press('start'); expect(api.mode).toBe(screen);
            wait(200); press('start'); expect(api.mode).toBe(screen);
            wait(400); press('start'); expect(api.mode).toBe('play');
            api.setOverlay(screen, '', '', '', '');
            press('start', 1); expect(api.mode).toBe('play');
        }
        api.setOverlay('paused', '', '', '', '');
        press('start'); expect(api.mode).toBe('play');
    });

    it.each(GAMES)('%s: runs at full speed at 10 frames a second and drops long stalls (C18)', async game => {
        const {api, press} = await boot(game);
        press('start');
        api.loop(10_000);
        const start = api.time;
        for (let i = 1; i <= 10; i++) api.loop(10_000 + i * 100);
        expect(api.time - start).toBeGreaterThanOrEqual(59);
        expect(api.time - start).toBeLessThanOrEqual(61);
        const before = api.time;
        api.loop(71_000);
        expect(api.time - before).toBeLessThanOrEqual(8);
    });

    it('keeps the last checkpoint of The Long Way Home across a reload (C15)', async () => {
        const storage = new Map<string, string>();
        const first = await boot('Campaign', storage);
        expect(first.get('fresh').hidden).toBe(true);
        first.press('start');
        first.api.clearRoute();
        first.api.player.x = 4 * first.api.STRIDE + 200;
        first.api.update();
        expect(first.api.checkpoint).toBe(4);
        const again = await boot('Campaign', storage);
        expect(again.get('start').textContent).toBe('Continue at backdrop 5');
        expect(again.get('fresh').hidden).toBe(false);
        again.press('start');
        expect(again.api.checkpoint).toBe(4);
        expect(again.get('fresh').hidden).toBe(true);
        const over = await boot('Campaign', storage);
        over.press('fresh');
        expect(over.api.checkpoint).toBe(0);
    });

    it('starts a new run from a missing, damaged or blocked save (C15)', async () => {
        for (const bad of ['', '{', 'null', '7', '[]', '{"version":2,"checkpoint":8}', ...['-4', '4.5', '99', '1e9', '"8"', 'null'].map(at => `{"version":1,"checkpoint":${at}}`)]) {
            const {api, get, press} = await boot('Campaign', new Map([[SAVE_KEY, bad]]));
            expect(get('start').textContent, bad).toBe('Start run');
            press('start');
            expect(api.checkpoint, bad).toBe(0);
        }
        const {api, press} = await boot('Campaign', null);
        press('start');
        api.clearRoute();
        api.player.x = 4 * api.STRIDE + 200;
        api.update();
        expect(api.checkpoint).toBe(4);
    });

    it('uses the main game\'s names for its bosses (C17) and the right titles (C16)', async () => {
        const {api} = await boot('Campaign');
        for (const [id, name] of Object.entries(api.names)) expect(name).toBe(ROSTER[id as keyof typeof ROSTER].name);
        const box = [...file('Box Barrage/game.js').matchAll(/\{id:'(\w+)',name:'([^']+)'/g)];
        expect(box).toHaveLength(4);
        // Bot Sales is the README's own name for this boss; Sproto Arcade uses it too, the roster says Sproto Sales.
        for (const [, id, name] of box) if (id !== 'sprotosales') expect(name).toBe(ROSTER[id as keyof typeof ROSTER].name);
        expect(file('Tidebreak Marina/index.html')).toContain('<title>Sproto • Tidebreak Marina</title>');
        for (const path of ['index.html', 'Tidebreak Marina/index.html', 'Tidebreak Marina/PLAY.txt']) expect(file(path)).not.toMatch(/loop test|this test/i);
    });
});
