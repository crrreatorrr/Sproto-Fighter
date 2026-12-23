// Runs main.ts's own stepTo and device rules, not a copy of them: how fingers join the keys and controllers, and
// who plays whom in local versus when player 1 is a finger.
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { A, type Action } from '../src/core';
import { PadInput } from '../src/gamepad';
import { DoubleTapDash, HeldInputs, P2_KEYS, PAD_DEFAULTS, keyboardMask, padMask } from '../src/localInput';
import { bossFightInput, bossKeyInput } from '../src/storyBoss';

const text = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const file = ts.createSourceFile('main.ts', text, ts.ScriptTarget.Latest, true);
/** The source of main.ts's top-level functions and constants of these names, as JavaScript. */
const cut = (...names: string[]) => names.map(name => {
  const node = file.statements.find(n => (ts.isFunctionDeclaration(n) && n.name?.text === name)
    || (ts.isVariableStatement(n) && n.declarationList.declarations.some(d => d.name.getText(file) === name)));
  if (!node) throw new Error(`main.ts has no ${name}`);
  return ts.transpileModule(node.getText(file), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
}).join('\n');

const KEYS = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', light: 'KeyJ', medium: 'KeyK', heavy: 'KeyL', launcher: 'KeyU', bolt: 'KeyI', grab: 'KeyO', special: 'KeyP', dash: '', block: 'ShiftLeft' } as Record<Action, string>;
const button = (action: Action) => ({ axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === PAD_DEFAULTS[action] })) });

interface Setup { online?: object | null; touchFirst?: boolean; fingerFights?: boolean; fingers?: number[]; pad?: number; padP2?: ReturnType<typeof button> | null; mode?: string; lastDevice?: string; boss?: boolean; keys?: string[] }
/** The masks the simulation is given for `steps` steps of one frame. */
function drive({ online = null, touchFirst = true, fingerFights = false, fingers = [], pad = 0, padP2 = null, mode = 'cpu', lastDevice = 'touch', boss = false, keys = [] }: Setup, steps = 1): (readonly [number, number | undefined])[] {
  const given: [number, number | undefined][] = [], held = new HeldInputs(keys);
  const scope: Record<string, unknown> = {
    A, bossFightInput, bossKeyInput, padMask, keyboardMask, withoutP1Keys: (k: unknown) => k, keys: KEYS, keys2: { ...P2_KEYS }, padKeys2: { ...PAD_DEFAULTS },
    online, touchFirst, fingerFights, fingerRest: 0, presentation: { phase: 'fight' }, running: true, started: true, selection: { isOpen: false }, dialog: { open: false }, story: { isOpen: false }, partnerPicker: { isOpen: false },
    storyAnimation: { active: null }, storyBoss: boss ? {} : null, state: { fighters: [{ hp: 1 }, { hp: 1 }] }, qaFrozen: false, qaSingleStep: false, feedbackHold: false,
    pollPad: () => pad, padP2, mode, lastDevice, held, queued: 0, queued2: 0, koSlow: 0, koSeen: false, KO_SLOW_RATE: 1, KO_SLOW_FRAMES: 20,
    doubleTapP1: new DoubleTapDash(), doubleTapP2: new DoubleTapDash(), touch: { take: () => fingers.shift() ?? 0 },
    advanceRoundFrame: (p1: number, p2?: number) => { given.push([p1, p2]); },
  };
  const step = new Function('scope', `let {${Object.keys(scope).join(',')}} = scope; let lastTime = 0, accumulator = 0, visualFrame = 0; ${cut('touchPlaysP1', 'rivalHasPad', 'stepTo')}; return stepTo;`)(scope) as (now: number) => number;
  step(steps * 1000 / 60 + 1);
  return given;
}

describe('fingers in the step loop', () => {
  it('gives the simulation the same bits as a key or a controller, one mask per step', () => {
    expect(drive({ fingers: [A.down | A.light, A.down] }, 2)).toEqual([[A.down | A.light, undefined], [A.down, undefined]]);
  });
  it('adds up with a held key and a controller', () => {
    expect(drive({ fingers: [A.light], keys: ['KeyD'], pad: A.block })).toEqual([[A.light | A.right | A.block, undefined]]);
  });
  it('drives a story-boss form with the fight buttons', () => {
    const [[mask]] = drive({ fingers: [A.light | A.launcher | A.right], boss: true });
    expect(mask).toBe(bossFightInput(A.light | A.launcher | A.right));
  });
  it('dashes on a double-tap', () => {
    const masks = drive({ fingers: [A.right, 0, A.right, A.right] }, 4).map(([p1]) => p1);
    expect(masks).toEqual([A.right, 0, A.right | A.dash, A.right | A.dash]);
  });
});

describe('local versus with player 1 on touch', () => {
  it('gives the only controller to player 2', () => {
    expect(drive({ fingerFights: true, fingers: [A.light], pad: A.heavy, mode: 'versus' })).toEqual([[A.light, A.heavy]]);
  });
  it('keeps an online player\'s controller theirs after a touch', () => {
    // An online match runs as local versus too, and there player 2's bits are thrown away.
    for (const lastDevice of ['touch', 'pad'])
      expect(drive({ online: {}, fingers: [A.light], pad: A.heavy, mode: 'versus', lastDevice })[0][0]).toBe(A.light | A.heavy);
  });
  it('waits, on every device, until a finger has used a fight control', () => {
    for (const touchFirst of [false, true]) expect(drive({ touchFirst, pad: A.heavy, mode: 'versus' })).toEqual([[A.heavy, 0]]);
    expect(drive({ touchFirst: false, fingerFights: true, fingers: [A.light], pad: A.heavy, mode: 'versus' })).toEqual([[A.light, A.heavy]]);
  });
  it('leaves two controllers as they were', () => {
    expect(drive({ pad: A.heavy, padP2: button('medium'), mode: 'versus' })).toEqual([[A.heavy, A.medium]]);
  });
  it('leaves the first controller to player 1 when nobody plays by touch', () => {
    expect(drive({ pad: A.heavy, mode: 'versus', lastDevice: 'pad' })).toEqual([[A.heavy, 0]]);
  });
  it('keeps the touch controls while player 2 uses that controller', () => {
    const note = (padP2: unknown, lastDevice: string, device: string, mode = 'versus', online: object | null = null) => {
      const scope = { online, touchFirst: true, fingerFights: true, fingerRest: 0, FINGER_REST_STEPS: 180, mode, lastDevice, padP2, started: true, selection: { isOpen: false }, updatePrompts: vi.fn(), document: { body: { classList: { toggle: vi.fn() } } } };
      return new Function('scope', `let {${Object.keys(scope).join(',')}} = scope; ${cut('touchPlaysP1', 'rivalHasPad', 'fingerPlays', 'noteDevice')}; noteDevice(${JSON.stringify(device)}); return lastDevice;`)(scope);
    };
    expect(note(null, 'touch', 'pad')).toBe('touch');
    expect(note({}, 'touch', 'pad')).toBe('pad');
    expect(note(null, 'touch', 'pad', 'cpu')).toBe('pad');
    expect(note(null, 'touch', 'pad', 'versus', {})).toBe('pad');
    expect(note(null, 'pad', 'touch')).toBe('touch');
  });
});

// ---- One local versus match, driven through main.ts's own step loop, controller polling, device rules and restart ----

/** Stands in for everything of main.ts a test does not name: callable, and every property of it is the same again. */
const anything: unknown = new Proxy(() => undefined, { get: (_, key) => key === Symbol.toPrimitive ? () => 0 : anything, apply: () => anything, set: () => true });
const onlyMatch = (pattern: RegExp) => { const found = [...text.matchAll(pattern)]; if (found.length !== 1) throw new Error(`${found.length} matches in main.ts for ${pattern}`); return found[0][1]; };

function match({ touchFirst = false, pads = 1, touchMode = 'auto' } = {}) {
  const buttons = () => Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = Array.from({ length: pads }, (_, index) => ({ index, connected: true, axes: [0, 0, 0, 0], buttons: buttons() }));
  const listeners: ((event: object) => void)[] = [], given: [number, number][] = [];
  let finger: number | null = null, now = 0;
  const state: Record<string, unknown> = {
    A, bossFightInput, bossKeyInput, padMask, keyboardMask, withoutP1Keys: (k: unknown) => k, keys: { ...KEYS }, keys2: { ...P2_KEYS }, padKeys: { ...PAD_DEFAULTS }, padKeys2: { ...PAD_DEFAULTS },
    online: null, touchFirst, touchSettings: { mode: touchMode }, presentation: { phase: 'fight' }, running: true, started: true, dialog: { open: false }, story: { isOpen: false }, partnerPicker: { isOpen: false },
    selection: { isOpen: false, pollPad: () => undefined }, versus: { isOpen: false, show: () => undefined }, storyAnimation: { active: null, reset: () => undefined }, storyBoss: null, state: { fighters: [{ hp: 1 }, { hp: 1 }] },
    qaFrozen: false, qaSingleStep: false, feedbackHold: false, mode: 'versus', lastDevice: touchFirst ? 'touch' : 'pad', fingerFights: false, fingerRest: 0, FINGER_REST_STEPS: 180, hasPadP1: false,
    held: new HeldInputs(), queued: 0, queued2: 0, koSlow: 0, koSeen: false, KO_SLOW_RATE: 1, KO_SLOW_FRAMES: 20, doubleTapP1: new DoubleTapDash(), doubleTapP2: new DoubleTapDash(),
    padInput: new PadInput(), padP2: null, padNeedsRelease: false, previousPad: [], previousPad2: [], previousStart: false, remapping: null, PAD: { a: 0, b: 1, start: 9 }, menuDirection: () => 0, padAudioEdge: () => undefined,
    lastTime: 0, accumulator: 0, visualFrame: 0, frames: [], qaEvents: [], depthRoundStarts: [], bossStarts: [], godModeChanges: [], chosen: 'rivet', opponent: 'vela', matchDepthOptions: null, matchGodMode: false, training: null,
    createState: () => ({ fighters: [{ hp: 1 }, { hp: 1 }] }), createRoundPresentation: () => ({ phase: 'fight' }), updatePrompts: () => undefined,
    touch: { take: () => finger ?? 0, get touched() { return finger !== null; } }, document: { hidden: false, body: { classList: { toggle: () => undefined } }, querySelector: () => null }, navigator: { getGamepads: () => pad },
    window: { addEventListener: (_: string, run: (event: object) => void) => { listeners.push(run); } }, keyboardSeen: false, restingDevice: () => touchFirst ? 'touch' : 'key',
    advanceRoundFrame: (p1: number, p2: number) => { given.push([p1, p2]); },
  };
  const scope = new Proxy(state, { has: (own, key) => typeof key === 'string' && (key in own || !(key in globalThis)), get: (own, key) => typeof key !== 'string' ? undefined : key in own ? own[key] : anything });
  const names = ['touchPlaysP1', 'rivalHasPad', 'fingerPlays', 'noteDevice', 'pollPad', 'stepTo', 'restart', 'controllerNote'].filter(name => new RegExp(`^(function|const) ${name}\\b`, 'm').test(text));
  const live = new Function('scope', `with (scope) { ${cut(...names)}; ${onlyMatch(/^(window\.addEventListener\('keydown', event => \{ keyboardSeen = true;.*)$/gm)}; return { onTouch: ${onlyMatch(/onTouch:(\(\)=>\{[^}]*\})/g)}, ${names.join(', ')} }; }`)(scope) as { onTouch(): void; noteDevice(device: string): void; stepTo(now: number): void; restart(): void; controllerNote(): string };
  const run = (steps: number) => { for (let i = 0; i < steps; i++) live.stepTo(now += 1000 / 60 + .001); };
  run(2);
  return {
    run, restart: () => { live.restart(); run(1); }, note: () => live.controllerNote(),
    get device() { return state.lastDevice; },
    /** Lay a finger on a fight control, as the window's own listener and the touch controls report it. */
    down(mask: number) { live.noteDevice('touch'); finger = mask; live.onTouch(); run(2); },
    lift() { finger = null; run(1); },
    /** A finger on a menu, or anywhere that is not a fight control. */
    tapMenu() { live.noteDevice('touch'); run(1); },
    key(code: string) { for (const listener of listeners) listener({ code }); },
    /** Hold one of the controller's buttons down, or let it go. */
    hold(action: Action, pressed = true) { Object.assign(pad[0].buttons[PAD_DEFAULTS[action]!], { pressed, value: +pressed }); run(3); },
    /** Everything the two fighters are given while `act` runs. */
    during(act: () => void) { const from = given.length; act(); return given.slice(from).reduce(([a, b], [p1, p2]) => [a | p1, b | p2], [0, 0]); },
    /** Press and let go of one of the controller's buttons; what the two fighters were given meanwhile. */
    press(action: Action) { return this.during(() => { this.hold(action); this.hold(action, false); }); },
  };
}

describe('player 2 beside a finger on the same keyboard', () => {
  it('leaves the touch controls up when player 2 hits one of player 1\'s keys', () => {
    const fight = match({ touchFirst: true, pads: 0 });
    fight.down(A.block); fight.key('KeyL');
    expect(fight.device).toBe('touch');
    // The thumb is off the glass for a moment between two presses.
    fight.lift(); fight.run(20); fight.key('KeyP');
    expect(fight.device).toBe('touch');
  });
  it('still hands the screen to the keyboard once no finger plays', () => {
    const fight = match({ touchFirst: true, pads: 0 });
    fight.down(A.light); fight.lift(); fight.run(200); fight.key('KeyL');
    expect(fight.device).toBe('key');
  });
});

describe('a lone controller beside a finger', () => {
  it('is player 2\'s while a finger plays, also between two touches', () => {
    const fight = match();
    fight.down(A.block);
    expect(fight.press('heavy')).toEqual([A.block, A.heavy]);
    fight.lift(); fight.run(20);
    expect(fight.press('heavy')).toEqual([0, A.heavy]);
    expect(fight.device).toBe('touch');
  });
  it('is player 1\'s again after a stray touch, and stays so', () => {
    const fight = match();
    fight.down(A.light); fight.lift(); fight.run(200);
    expect(fight.press('heavy')).toEqual([A.heavy, 0]);
    expect(fight.device).toBe('pad');
    fight.tapMenu();
    expect(fight.press('medium')).toEqual([A.medium, 0]);
  });
  it('stays player 1\'s after that, with a button held through a tap on the screen', () => {
    const fight = match();
    fight.down(A.light); fight.lift(); fight.run(200); fight.press('heavy');
    fight.hold('block');
    expect(fight.during(() => fight.tapMenu())).toEqual([A.block, 0]);
  });
  it('is player 1\'s again in a rematch', () => {
    const fight = match();
    fight.down(A.light); fight.lift(); fight.restart(); fight.tapMenu();
    expect(fight.press('heavy')).toEqual([A.heavy, 0]);
  });
  it('is not handed over by a tap on a menu, on a phone or tablet either', () => {
    const fight = match({ touchFirst: true });
    fight.tapMenu();
    expect(fight.press('heavy')).toEqual([A.heavy, 0]);
    fight.down(A.light); fight.lift();
    expect(fight.press('heavy')).toEqual([0, A.heavy]);
  });
  it('is named on the versus card, with what changes it', () => {
    const tablet = match({ touchFirst: true });
    expect(tablet.note()).toMatch(/^Controller: player 1\b.*touch.*player 2/i);
    tablet.down(A.light);
    expect(tablet.note()).toMatch(/^Controller: player 2\b/);
    expect(match({ touchFirst: true, pads: 2 }).note()).toBe('Controllers: player 1 and player 2');
    expect(match({ touchFirst: true, touchMode: 'off' }).note()).toBe('Controller: player 1');
    // No controller, or a computer nobody has touched: the card keeps its usual line.
    expect(match({ touchFirst: true, pads: 0 }).note()).toBe('');
    expect(match().note()).toBe('');
  });
});

describe('dropping held input', () => {
  it('lets go of the touch controls whenever held keys are dropped', () => {
    const held = new HeldInputs(['KeyA']), release = vi.fn();
    held.onClear = release;
    held.clear();
    expect(held.size).toBe(0);
    expect(release).toHaveBeenCalledOnce();
  });
});
