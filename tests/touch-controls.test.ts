import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { A, type Action } from '../src/core';
import { bossFightInput } from '../src/storyBoss';
import { sharedTechniques, fighterMoves } from '../src/moveList';
import {
  BUTTONS_FAR, BUTTONS_NEAR, BUTTON_SPOTS, PAD_RADIUS, TOUCH_DEFAULTS, TOUCH_KEY, TOUCH_SIZES, controlMetrics, createTouchControls, loadTouchSettings, pictureBox,
  saveTouchSettings, touchPrompt, type TouchControlsView, type TouchSettings,
} from '../src/touchControls';
import { BUTTON_REACH, PAD_REACH, type TouchAction } from '../src/touchInput';

const css = readFileSync(new URL('../src/touchControls.css', import.meta.url), 'utf8');
const ACTIONS = Object.keys(BUTTON_SPOTS) as TouchAction[];
afterEach(() => vi.unstubAllGlobals());

describe('saved touch settings', () => {
  const store = (saved?: string) => { const map = new Map(saved === undefined ? [] : [[TOUCH_KEY, saved]]); return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } }; };

  it('round-trips every field under its own key', () => {
    const storage = store(), mine: TouchSettings = { mode: 'on', size: 'large', opacity: .45, mirrored: true };
    expect(saveTouchSettings(storage, mine)).toBe(true);
    expect([...storage.map.keys()]).toEqual(['sproto-arena-touch']);
    expect(loadTouchSettings(storage)).toEqual(mine);
  });

  it('replaces each bad value with its default and keeps the good ones', () => {
    for (const bad of ['', '{', 'null', '7', '"on"', '[]', '{"mode":"sometimes","size":3,"opacity":"1","mirrored":"yes"}', '{"mode":null,"opacity":null}', '{"opacity":1e999}'])
      expect(loadTouchSettings(store(bad)), bad).toEqual(TOUCH_DEFAULTS);
    expect(loadTouchSettings(store('{"mode":"off","size":"huge","opacity":0.5,"mirrored":1}'))).toEqual({ ...TOUCH_DEFAULTS, mode: 'off', opacity: .5 });
    expect(loadTouchSettings(store('{"opacity":0}')).opacity).toBe(.3);
    expect(loadTouchSettings(store('{"opacity":9}')).opacity).toBe(1);
  });

  it('never throws without storage or with storage that refuses', () => {
    const refuses = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(loadTouchSettings(null)).toEqual(TOUCH_DEFAULTS); expect(saveTouchSettings(null, TOUCH_DEFAULTS)).toBe(false);
    expect(loadTouchSettings(refuses)).toEqual(TOUCH_DEFAULTS); expect(saveTouchSettings(refuses, TOUCH_DEFAULTS)).toBe(false);
    const own = loadTouchSettings(null); own.size = 'large'; expect(TOUCH_DEFAULTS.size).toBe('medium');
  });
});

describe('names', () => {
  it('names every action, and the move list reads naturally with them', () => {
    expect((Object.keys(A) as Action[]).map(a => touchPrompt(a))).toEqual(['←', '→', '↑', '↓', 'Light', 'Medium', 'Finisher', 'Launcher', 'Ranged', 'Grab', 'Special', 'Dash', 'Block']);
    const rows = [...fighterMoves('rivet', touchPrompt), ...sharedTechniques(touchPrompt)];
    expect(rows.find(r => r.name === 'Low jab')?.input).toBe('↓ + Light'); expect(rows.find(r => r.name === 'Chain')?.input).toBe('Light → Medium → Finisher');
  });

  it('names what each button really does in a boss form', () => {
    const effect = (a: Action) => bossFightInput(A[a]);
    for (const [name, twin] of [['Beam', 'light'], ['Ball', 'medium'], ['Shield', 'heavy'], ['Jump', 'launcher']] as const)
      expect(ACTIONS.filter(a => touchPrompt(a, true) === name)).toEqual(ACTIONS.filter(a => effect(a) === effect(twin)));
    expect(effect('launcher')).toBe(A.up); expect(touchPrompt('dash', true)).toBe('Dash'); expect(touchPrompt('left', true)).toBe('←');
    expect(ACTIONS.filter(a => effect(a) === 0)).toEqual(ACTIONS.filter(a => touchPrompt(a, true) === '—'));
  });
});

// ---- Geometry ----

interface Spot { name: string; x: number; y: number; r: number }
/** What touchControls.css draws, from the same numbers (the Chromium run in the pull request measured the real thing). */
function place(width: number, height: number, size: TouchSettings['size'], below = 0, mirrored = false): { spots: Spot[]; unit: number } {
  const { unit, side, bottom } = controlMetrics(width, height, size, below), flip = mirrored ? -1 : 1, edge = (fromEdge: number) => mirrored ? fromEdge : width - fromEdge;
  const cx = edge(side + BUTTONS_NEAR * unit), cy = height - bottom - BUTTONS_NEAR * unit;
  const spots = ACTIONS.map(name => ({ name, x: cx + flip * BUTTON_SPOTS[name].x * unit, y: cy + BUTTON_SPOTS[name].y * unit, r: BUTTON_SPOTS[name].r * unit }));
  return { unit, spots: [{ name: 'pad', x: width - edge(side + PAD_RADIUS * unit), y: height - bottom - .53 * unit - PAD_RADIUS * unit, r: PAD_RADIUS * unit }, ...spots] };
}
const SCREENS = [
  { name: '568x320', w: 568, h: 320 }, { name: '667x375', w: 667, h: 375 }, { name: '640x360', w: 640, h: 360 }, { name: '844x390', w: 844, h: 390, side: 47, end: 21 }, { name: '932x430', w: 932, h: 430, side: 59, end: 21 },
  { name: '1024x768', w: 1024, h: 768 }, { name: '1366x1024', w: 1366, h: 1024 }, { name: '390x844', w: 390, h: 844, end: 34 }, { name: '320x568', w: 320, h: 568 }, { name: '360x640', w: 360, h: 640 }, { name: '768x1024', w: 768, h: 1024 },
];

describe('control sizes', () => {
  it('fit every phone and tablet at every size, apart from each other, on screen and big enough for a thumb', () => {
    for (const screen of SCREENS) for (const size of TOUCH_SIZES) for (const mirrored of [false, true]) {
      const { w, h, side = 0, end = 0 } = screen, tall = w < h, width = w - 2 * side, height = h - end, label = `${screen.name} ${size}${mirrored ? ' mirrored' : ''}`;
      const picture = pictureBox({ left: 0, top: 0, width: w, height: h }, tall ? '50% 0%' : '50% 50%');
      const { spots } = place(width, height, size, tall ? height - picture.height : 0, mirrored), least = Math.min(w, h) <= 320 ? 40 : 44;
      for (const [i, a] of spots.entries()) {
        expect(a.r * 2, `${label} ${a.name}`).toBeGreaterThanOrEqual(least);
        expect(a.x - a.r, `${label} ${a.name}`).toBeGreaterThanOrEqual(0); expect(a.x + a.r, `${label} ${a.name}`).toBeLessThanOrEqual(width); expect(a.y + a.r, `${label} ${a.name}`).toBeLessThanOrEqual(height);
        // Health bars on a wide screen, the whole picture on a tall one.
        expect(a.y - a.r, `${label} ${a.name}`).toBeGreaterThan(tall ? picture.height : picture.top + picture.height * .23);
        for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r, `${label} ${a.name}/${b.name}`).toBeGreaterThan(1);
        // The middle of the arena stays free on a wide screen.
        if (!tall) expect(Math.abs(a.x + side - w / 2) - a.r, `${label} ${a.name}`).toBeGreaterThan(w * .11);
      }
    }
  });

  it('gives three different sizes on ordinary phones and keeps the edges it promises', () => {
    for (const [w, h, below] of [[568, 320, 0], [667, 375, 0], [750, 369, 0], [390, 810, 590]]) { const units = TOUCH_SIZES.map(size => controlMetrics(w, h, size, below).unit); expect(units[0]).toBeLessThan(units[1]); expect(units[1]).toBeLessThan(units[2]); }
    const xs = ACTIONS.map(a => BUTTON_SPOTS[a]);
    expect(Math.max(...xs.map(s => s.x + s.r))).toBeCloseTo(BUTTONS_NEAR); expect(Math.min(...xs.map(s => s.x - s.r))).toBeCloseTo(-BUTTONS_FAR); expect(Math.max(...xs.map(s => Math.abs(s.y) + s.r))).toBeCloseTo(BUTTONS_NEAR);
  });

  it('keeps the numbers the stylesheet repeats', () => {
    expect(css).toContain(`--size: calc(${2 * PAD_RADIUS} * var(--tc-unit))`);
    expect(css.match(/calc\(var\(--tc-side\) \+ 2\.83 \* var\(--tc-unit\)\)/g)).toHaveLength(2); expect(BUTTONS_NEAR).toBe(2.83);
    expect(css).toContain('var(--tc-bottom) + .53 * var(--tc-unit)'); expect(BUTTONS_NEAR - PAD_RADIUS).toBeCloseTo(.53);
  });

  it('puts the diamond where the controller has it', () => {
    const { light, medium, heavy, launcher } = BUTTON_SPOTS;
    expect(light.x).toBeLessThan(0); expect(heavy.x).toBeGreaterThan(0); expect(medium.y).toBeLessThan(0); expect(launcher.y).toBeGreaterThan(0);
    expect([light.y, heavy.y, medium.x, launcher.x]).toEqual([0, 0, 0, 0]);
  });

  it('finds the drawn picture inside a letterboxed canvas', () => {
    expect(pictureBox({ left: 0, top: 0, width: 1280, height: 920 })).toEqual({ left: 0, top: 100, width: 1280, height: 720 });
    expect(pictureBox({ left: 10, top: 20, width: 640, height: 900 }, '50% 0%')).toEqual({ left: 10, top: 20, width: 640, height: 360 });
    expect(pictureBox({ left: 0, top: 0, width: 844, height: 360 }).left).toBe(102);
  });
});

// ---- The DOM layer, on a small fake ----

type Handler = (event: Record<string, unknown>) => void;
class Target {
  readonly handlers = new Map<string, Handler[]>();
  addEventListener(type: string, run: Handler) { this.handlers.set(type, [...this.handlers.get(type) ?? [], run]); }
  removeEventListener(type: string, run: Handler) { this.handlers.set(type, (this.handlers.get(type) ?? []).filter(h => h !== run)); }
  fire(type: string, event: Record<string, unknown> = {}) { const sent = { target: this, cancelable: true, preventDefault: vi.fn(), ...event }; for (const run of this.handlers.get(type) ?? []) run(sent); return sent; }
  get listening() { return [...this.handlers].filter(([, runs]) => runs.length).map(([type]) => type).sort(); }
}
class El extends Target {
  hidden = false; className = ''; textContent = ''; dataset: Record<string, string> = {}; children: El[] = []; parent: El | null = null; captured: number[] = [];
  readonly attributes = new Map<string, string>(); readonly vars = new Map<string, string>();
  readonly style: Record<string, unknown> & { setProperty(name: string, value: string): void } = { setProperty: (name, value) => { this.vars.set(name, value); } };
  readonly classList = {
    add: (...names: string[]) => { this.className = [...new Set([...this.className.split(' ').filter(Boolean), ...names])].join(' '); },
    remove: (...names: string[]) => { this.className = this.className.split(' ').filter(c => !names.includes(c)).join(' '); },
    toggle: (name: string, on: boolean) => { if (on) this.classList.add(name); else this.classList.remove(name); },
    contains: (name: string) => this.className.split(' ').includes(name),
  };
  constructor(readonly tag: string, readonly box?: () => Box) { super(); }
  append(...nodes: El[]) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  contains(node: unknown): boolean { return node === this || this.children.some(c => c.contains(node)); }
  all(): El[] { return [this, ...this.children.flatMap(c => c.all())]; }
  find(className: string) { return this.all().find(e => e.classList.contains(className))!; }
  querySelector(tag: string) { return this.all().find(e => e.tag === tag) ?? null; }
  setPointerCapture(id: number) { this.captured.push(id); }
  getBoundingClientRect() { const b = this.box?.() ?? { left: 0, top: 0, width: 0, height: 0 }; return { ...b, right: b.left + b.width, bottom: b.top + b.height }; }
}
interface Box { left: number; top: number; width: number; height: number }

const screen = { w: 844, h: 390 };
let win: Target & { innerWidth: number; innerHeight: number }, doc: Target & { hidden: boolean; createElement(tag: string): El }, observers: { run: () => void; seen: unknown[]; off: boolean }[];
beforeEach(() => {
  Object.assign(screen, { w: 844, h: 390 }); observers = [];
  win = Object.assign(new Target(), { get innerWidth() { return screen.w; }, get innerHeight() { return screen.h; } });
  // Each element's box comes from the same rules as the stylesheet.
  doc = Object.assign(new Target(), { hidden: false, createElement: (tag: string): El => { const element: El = new El(tag, () => stylesheet(element)); return element; } });
  vi.stubGlobal('window', win); vi.stubGlobal('document', doc); vi.stubGlobal('getComputedStyle', () => ({ objectPosition: '50% 50%' }));
  vi.stubGlobal('ResizeObserver', class { readonly me; constructor(run: () => void) { this.me = { run, seen: [] as unknown[], off: false }; observers.push(this.me); } observe(target: unknown) { this.me.seen.push(target); } disconnect() { this.me.off = true; } });
});
function stylesheet(element: El): Box {
  const root = element.classList.contains('touch-controls') ? element : (() => { let e: El | null = element; while (e && !e.classList.contains('touch-controls')) e = e.parent; return e; })();
  const full = { left: 0, top: 0, width: screen.w, height: screen.h };
  if (!root || root.hidden || element.classList.contains('tc-area')) return full;
  const px = (name: string) => parseFloat(root.vars.get(name) ?? '0'), unit = px('--tc-unit'), side = px('--tc-side'), bottom = px('--tc-bottom'), flip = parseFloat(root.vars.get('--tc-flip') ?? '1');
  const circle = (x: number, y: number, r: number) => ({ left: x - r, top: y - r, width: 2 * r, height: 2 * r }), edge = (d: number) => flip > 0 ? d : screen.w - d;
  if (element.classList.contains('tc-pad')) return circle(edge(side + PAD_RADIUS * unit), screen.h - bottom - .53 * unit - PAD_RADIUS * unit, PAD_RADIUS * unit);
  if (element.classList.contains('tc-button')) {
    const [x, y, r] = ['--x', '--y', '--r'].map(n => parseFloat(element.vars.get(n)!));
    return circle(screen.w - edge(side + BUTTONS_NEAR * unit) + flip * x * unit, screen.h - bottom - BUTTONS_NEAR * unit + y * unit, r * unit);
  }
  if (element.classList.contains('tc-pause')) { const s = element.style as Record<string, string>; return { left: parseFloat(s.left), top: parseFloat(s.top), width: parseFloat(s.width), height: parseFloat(s.height) }; }
  return full;
}

const SHOWN: TouchControlsView = { visible: true, boss: false, specialReady: false, canPause: true };
function mount(settings: Partial<TouchSettings> = {}) {
  const host = new El('section', () => ({ left: 0, top: 0, width: screen.w, height: screen.h })), onPause = vi.fn(), onTouch = vi.fn();
  host.append(new El('canvas', () => ({ left: 0, top: 0, width: screen.w, height: screen.h })));
  const controls = createTouchControls(host as unknown as HTMLElement, { onPause, onTouch, settings }), root = controls.element as unknown as El;
  const button = (action: string) => root.all().find(e => e.dataset.action === action)!;
  const middle = (e: El) => { const b = e.getBoundingClientRect(); return { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }; };
  const down = (id: number, on: El, extra = {}) => root.fire('pointerdown', { pointerId: id, pointerType: 'touch', button: 0, target: on, ...middle(on), ...extra });
  const up = (id: number, on: El = root) => win.fire('pointerup', { pointerId: id, pointerType: 'touch', target: on, ...middle(on) });
  const move = (id: number, on: El, extra = {}) => win.fire('pointermove', { pointerId: id, pointerType: 'touch', target: root, ...middle(on), ...extra });
  return { host, root, controls, onPause, onTouch, button, pad: root.find('tc-pad'), pause: root.find('tc-pause'), down, up, move };
}
/** A point near the pad's edge, to the right. */
const right = (pad: El) => { const b = pad.getBoundingClientRect(); return { clientX: b.left + b.width * .9, clientY: b.top + b.height / 2 }; };

describe('touch controls on the page', () => {
  it('does nothing until it is shown: hidden, no listeners on the page, no input', () => {
    const { host, root, controls, down, button } = mount();
    expect(root.hidden).toBe(true); expect(win.listening).toEqual([]); expect(doc.listening).toEqual([]); expect(host.className).toBe(''); expect(observers).toEqual([]);
    controls.update({ ...SHOWN, visible: false }); const event = down(1, button('light'));
    expect(event.preventDefault).not.toHaveBeenCalled(); expect(controls.take()).toBe(0); expect(win.listening).toEqual([]); expect(host.className).toBe('');
  });

  it('is a labelled group whose only control for a screen reader is Pause', () => {
    const { root, pause } = mount();
    expect(root.attributes.get('role')).toBe('group'); expect(root.attributes.get('aria-label')).toBeTruthy();
    expect(root.find('tc-pad').attributes.get('aria-hidden')).toBe('true'); expect(root.find('tc-buttons').attributes.get('aria-hidden')).toBe('true');
    expect(pause.tag).toBe('button'); expect(pause.attributes.get('aria-label')).toBe('Pause'); expect(root.all().filter(e => e.tag === 'button')).toHaveLength(1);
  });

  it('turns fingers on the drawn controls into input, captures them and reports the touch', () => {
    const { controls, root, button, pad, down, up, move, onTouch } = mount();
    controls.update(SHOWN);
    for (const action of ACTIONS) { down(5, button(action)); expect(controls.take(), action).toBe(A[action]); up(5); expect(controls.take()).toBe(0); }
    down(1, pad, right(pad)); down(2, button('light')); expect(controls.take()).toBe(A.right | A.light); expect(root.captured.slice(-2)).toEqual([1, 2]);
    move(2, button('medium')); expect(controls.take()).toBe(A.right | A.medium); expect(controls.touched).toBe(true);
    root.fire('lostpointercapture', { pointerId: 1 }); win.fire('pointercancel', { pointerId: 2 });
    expect(controls.take()).toBe(0); expect(controls.touched).toBe(false); expect(onTouch).toHaveBeenCalledTimes(ACTIONS.length + 2);
  });

  it('stops the browser’s own touch behavior on the controls only, and never Pause’s click before its release', () => {
    const { controls, root, button, pause } = mount(); controls.update(SHOWN);
    expect(root.fire('touchstart', { target: button('light') }).preventDefault).toHaveBeenCalled();
    expect(root.fire('touchstart', { target: pause }).preventDefault).not.toHaveBeenCalled();
    expect(root.fire('touchend', { target: pause, touches: [] }).preventDefault).toHaveBeenCalled();
    expect(root.fire('contextmenu').preventDefault).toHaveBeenCalled();
    expect(win.fire('pointerup', { pointerId: 9 }).preventDefault).not.toHaveBeenCalled();
    // Out on the page, a finger's scrolling is only stopped for a thumb that steers, and heard only while the controls show.
    expect([...win.listening, ...doc.listening].filter(type => /touch|contextmenu|pointerdown/.test(type))).toEqual(['touchmove']);
    expect(win.fire('touchmove').preventDefault).not.toHaveBeenCalled();
    controls.update({ ...SHOWN, visible: false }); expect(win.listening).not.toContain('touchmove');
  });

  it('ignores a mouse unless the controls are set to On', () => {
    const { controls, button, down } = mount(), mouse = { pointerType: 'mouse' }; controls.update(SHOWN);
    down(1, button('light'), mouse); expect(controls.take()).toBe(0);
    controls.setSettings({ mode: 'on' }); controls.update(SHOWN);
    down(1, button('light'), { ...mouse, button: 2 }); expect(controls.take()).toBe(0);
    down(1, button('light'), mouse); expect(controls.take()).toBe(A.light);
  });

  it('reports a finger on the controls, never a mouse or a pen', () => {
    const { controls, button, down, up, onTouch } = mount({ mode: 'on' }); controls.update(SHOWN);
    for (const pointerType of ['mouse', 'pen']) { down(1, button('light'), { pointerType }); expect(controls.take(), pointerType).toBe(A.light); up(1); }
    expect(onTouch).not.toHaveBeenCalled();
    down(1, button('light')); expect(onTouch).toHaveBeenCalledTimes(1);
  });

  it('pauses on release over the button, once, without any fight input', () => {
    const { controls, pause, button, down, up, onPause } = mount(); controls.update(SHOWN);
    down(1, pause); expect(onPause).not.toHaveBeenCalled(); expect(controls.take()).toBe(0); up(1, pause); expect(onPause).toHaveBeenCalledTimes(1);
    down(1, pause); up(1, button('light')); expect(onPause).toHaveBeenCalledTimes(1);
    down(1, pause); win.fire('pointercancel', { pointerId: 1 }); up(1, pause); expect(onPause).toHaveBeenCalledTimes(1);
    pause.fire('click'); expect(onPause).toHaveBeenCalledTimes(2); expect(controls.take()).toBe(0);
    controls.update({ ...SHOWN, canPause: false }); expect(pause.hidden).toBe(true); pause.fire('click'); down(1, pause); up(1, pause); expect(onPause).toHaveBeenCalledTimes(2);
  });

  it('lets go when hidden, and takes the thumb on the pad back when shown again but not a held button', () => {
    const { controls, root, host, pad, button, down, up, move } = mount(); controls.update(SHOWN);
    expect(host.classList.contains('touch-controls-on')).toBe(true);
    down(1, pad, right(pad)); down(2, button('heavy')); controls.update({ ...SHOWN, visible: false });
    expect(root.hidden).toBe(true); expect(host.classList.contains('touch-controls-on')).toBe(false); expect(controls.take()).toBe(0);
    move(1, pad, right(pad)); controls.update(SHOWN); expect(controls.take()).toBe(0);
    move(1, pad, right(pad)); move(2, button('heavy')); expect(controls.take()).toBe(A.right);
    controls.update({ ...SHOWN, visible: false }); up(1); up(2); controls.update(SHOWN);
    expect(controls.touched).toBe(false); expect(controls.take()).toBe(0);
  });

  it('forgets every finger when the window loses focus, hides, turns or leaves, and when no touch is left', () => {
    for (const leave of [() => win.fire('blur'), () => win.fire('pagehide'), () => win.fire('orientationchange'), () => { doc.hidden = true; doc.fire('visibilitychange'); doc.hidden = false; }]) {
      const { controls, root, pad, button, down, move } = mount(); controls.update(SHOWN);
      down(1, pad, right(pad)); down(2, button('block')); expect(controls.take()).toBe(A.right | A.block); leave();
      expect(controls.take()).toBe(0); expect(controls.touched).toBe(false); controls.update(SHOWN); expect(controls.take()).toBe(0);
      // Fingers that are really still there: the thumb steers again when it moves, the other one has to press again.
      move(2, button('block')); expect(controls.take()).toBe(0); move(1, pad, right(pad)); expect(controls.take()).toBe(A.right); expect(root.captured).toEqual([1, 2]);
    }
    const { controls, root, button, down } = mount(); controls.update(SHOWN);
    down(1, button('block')); down(2, button('light')); root.fire('touchend', { touches: [{}] }); expect(controls.take()).toBe(A.block | A.light);
    down(3, button('grab')); root.fire('touchend', { touches: [] }); expect(controls.take() & A.grab).toBe(A.grab); expect(controls.take()).toBe(0);
  });

  it('measures again after a resize and lets go only if a control moved', () => {
    const { controls, host, button, pad, down, move } = mount(); controls.update(SHOWN);
    expect(observers).toHaveLength(1); expect(observers[0].seen).toEqual([host, host.querySelector('canvas')]);
    down(1, button('block')); controls.take(); observers[0].run(); controls.update(SHOWN); expect(controls.take()).toBe(A.block);
    Object.assign(screen, { w: 667, h: 375 }); observers[0].run(); controls.update(SHOWN); expect(controls.take()).toBe(0);
    down(2, pad, right(pad)); down(3, button('grab')); expect(controls.take()).toBe(A.right | A.grab);
    // A small one, like a browser bar sliding away: the thumb steers on, the held button does not press itself.
    Object.assign(screen, { w: 667, h: 360 }); win.fire('resize'); controls.update(SHOWN); expect(controls.take()).toBe(0);
    move(3, button('grab')); expect(controls.take()).toBe(0); move(2, pad, right(pad)); expect(controls.take()).toBe(A.right);
    Object.assign(screen, { w: 390, h: 844 }); win.fire('resize'); controls.update(SHOWN); expect(host.classList.contains('touch-controls-tall')).toBe(true); expect(controls.take()).toBe(0);
  });

  it('keeps the thumb steering into and out of a boss form', () => {
    const { controls, button, pad, down, move } = mount(); controls.update(SHOWN);
    down(1, pad, right(pad)); down(2, button('light')); controls.take();
    for (const boss of [true, false]) { controls.update({ ...SHOWN, boss }); expect(controls.take()).toBe(0); move(2, button('light')); move(1, pad, right(pad)); expect(controls.take()).toBe(A.right); }
  });

  it('takes a thumb that was laid down before the controls came, but no early attack, mouse or pen', () => {
    const { controls, button, pad, down, up, move, onTouch } = mount();
    controls.update({ ...SHOWN, pauseOnly: true }); down(1, pad, right(pad)); down(2, button('light')); move(1, pad, right(pad)); expect(onTouch).not.toHaveBeenCalled();
    controls.update(SHOWN); expect(controls.take()).toBe(0);
    move(2, button('light')); move(3, pad, { ...right(pad), pointerType: 'mouse' }); move(4, pad, { ...right(pad), pointerType: 'pen' }); expect(controls.take()).toBe(0); expect(onTouch).not.toHaveBeenCalled();
    expect(win.fire('touchmove').preventDefault).not.toHaveBeenCalled();
    move(1, pad, right(pad)); expect(controls.take()).toBe(A.right); expect(onTouch).toHaveBeenCalledTimes(1); expect(controls.touched).toBe(true);
    // The browser must not scroll what the thumb first landed on, which would end the touch.
    expect(win.fire('touchmove').preventDefault).toHaveBeenCalled(); expect(win.fire('touchmove', { cancelable: false }).preventDefault).not.toHaveBeenCalled();
    move(1, pad); expect(controls.take()).toBe(0); move(1, pad, right(pad)); up(1); controls.take(); expect(controls.take()).toBe(0); expect(controls.touched).toBe(false); expect(onTouch).toHaveBeenCalledTimes(1);
    expect(win.fire('touchmove').preventDefault).not.toHaveBeenCalled();
  });

  it('can show the pause button alone, in the same place, with no input', () => {
    const { controls, root, host, pad, pause, button, down, up, move, onPause } = mount(), buttons = root.find('tc-buttons'), place = () => pause.getBoundingClientRect(), alone = { ...SHOWN, pauseOnly: true };
    controls.update(SHOWN); const fighting = place(); down(1, pad, right(pad)); down(2, button('heavy')); controls.update(SHOWN); expect(button('heavy').classList.contains('is-down')).toBe(true);
    controls.update(alone);
    expect([root.hidden, pause.hidden, pad.hidden, buttons.hidden]).toEqual([false, false, true, true]); expect(place()).toEqual(fighting); expect(host.classList.contains('touch-pause-only')).toBe(true);
    expect(controls.take()).toBe(0); expect(controls.touched).toBe(false); expect(button('heavy').classList.contains('is-down')).toBe(false);
    move(1, pad, right(pad)); down(3, pad, right(pad)); down(4, button('light')); expect(controls.take()).toBe(0);
    down(5, pause); up(5, pause); expect(onPause).toHaveBeenCalledTimes(1); pause.fire('click', { timeStamp: 9999 }); expect(onPause).toHaveBeenCalledTimes(2);
    // Leaving the field out means the whole set, as before.
    controls.update(SHOWN); expect([pad.hidden, buttons.hidden, host.classList.contains('touch-pause-only')]).toEqual([false, false, false]); expect(controls.take()).toBe(0);
    move(2, button('heavy')); move(1, pad, right(pad)); expect(controls.take()).toBe(A.right);
    controls.update({ ...alone, visible: false }); expect(root.hidden).toBe(true); expect(host.className).toBe('');
    // Shown alone from the start (controls switched off), also after a turn.
    const off = mount({ mode: 'off' }); off.controls.update(alone); const wide = off.pause.getBoundingClientRect(); expect(wide).toEqual(fighting);
    Object.assign(screen, { w: 390, h: 844 }); win.fire('resize'); off.controls.update(alone); expect(off.pause.getBoundingClientRect()).not.toEqual(wide); expect(off.host.classList.contains('touch-controls-tall')).toBe(true);
    off.controls.update({ ...alone, canPause: false }); expect(off.pause.hidden).toBe(true);
  });

  it('mirrors, resizes and fades by its settings', () => {
    const { controls, root, pad, button, down } = mount(); controls.update(SHOWN);
    const x = (e: El) => e.getBoundingClientRect().left, unit = () => parseFloat(root.vars.get('--tc-unit')!), before = unit();
    expect(x(pad)).toBeLessThan(200); expect(x(button('light'))).toBeGreaterThan(500);
    controls.setSettings({ mirrored: true, size: 'large', opacity: .4 }); controls.update(SHOWN);
    expect(x(pad)).toBeGreaterThan(500); expect(x(button('light'))).toBeLessThan(300); expect(unit()).toBeGreaterThan(before); expect(root.vars.get('--tc-opacity')).toBe('0.4');
    down(1, button('special')); expect(controls.take()).toBe(A.special);
    controls.setSettings({ size: 'nonsense' as 'small' }); controls.update(SHOWN); expect(unit()).toBeGreaterThan(before);
  });

  it('relabels for a boss form, hides what has no use there, and lights a ready Special', () => {
    const { controls, root, button, down } = mount(); controls.update(SHOWN);
    const label = (action: string) => button(action).find('tc-label').textContent;
    expect(ACTIONS.map(label)).toEqual(ACTIONS.map(a => touchPrompt(a)));
    controls.update({ ...SHOWN, specialReady: true }); expect(root.classList.contains('special-ready')).toBe(true);
    const spot = button('grab').getBoundingClientRect();
    controls.update({ ...SHOWN, boss: true }); expect(root.classList.contains('special-ready')).toBe(false);
    expect(ACTIONS.filter(a => button(a).hidden)).toEqual(['grab', 'special']); expect([label('light'), label('medium'), label('heavy'), label('launcher'), label('bolt'), label('block'), label('dash')]).toEqual(['Beam', 'Ball', 'Shield', 'Jump', 'Beam', 'Shield', 'Dash']);
    down(1, root, { clientX: spot.left + spot.width, clientY: spot.top + spot.height }); expect(controls.take()).toBe(0);
    controls.update(SHOWN); expect(button('grab').hidden).toBe(false); expect(label('light')).toBe('Light');
  });

  it('turns the pad clearer while the player’s own fighter stands behind it, on either side, and only then', () => {
    for (const mirrored of [false, true]) {
      const { controls, pad } = mount({ mirrored }), corner = mirrored ? 1200 : 80, over = (own?: { x: number; y: number }, view = SHOWN) => { controls.update({ ...view, own }); return pad.classList.contains('is-over'); };
      expect([over({ x: 640, y: 578 }), over({ x: corner, y: 578 }), over({ x: 1280 - corner, y: 578 }), over({ x: corner, y: 578 }), over({ x: corner, y: 200 }), over()]).toEqual([false, true, false, true, false, false]);
      over({ x: corner, y: 578 }); expect(over({ x: corner, y: 578 }, { ...SHOWN, pauseOnly: true })).toBe(false);
    }
    expect(css).toMatch(/\.tc-pad\.is-over \.tc-pad-face \{ opacity: min\(\.3, var\(--tc-opacity\)\); \}/);
  });

  it('shows a tap too short for any frame, then lets it go dark', () => {
    const { controls, button, down, up } = mount(); controls.update(SHOWN);
    down(1, button('light')); up(1); controls.update(SHOWN); expect(button('light').classList.contains('is-down')).toBe(true);
    for (let i = 0; i < 5; i++) controls.update(SHOWN);
    expect(button('light').classList.contains('is-down')).toBe(false);
  });

  it('takes everything back on destroy', () => {
    const { controls, host } = mount(); controls.update(SHOWN); controls.destroy();
    expect(win.listening).toEqual([]); expect(doc.listening).toEqual([]); expect(host.children).toHaveLength(1); expect(host.className).toBe(''); expect(observers[0].off).toBe(true);
  });

  it('draws the hit areas as far out as TouchInput takes a finger', () => {
    const { root } = mount();
    expect(root.vars.get('--tc-pad-spread')).toBe(`${-(PAD_REACH - 1) * 50}%`); expect(root.vars.get('--tc-button-spread')).toMatch(/^-15(\.0+\d)?%$/); expect(BUTTON_REACH).toBe(1.3);
  });
});
