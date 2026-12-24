// Runs main.ts's own stepTo and device rules, not a copy of them: how fingers join the keys and controllers, and
// who plays whom in local versus when player 1 is a finger.
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { A, type Action } from '../src/core';
import { PadInput } from '../src/gamepad';
import { PadOwner } from '../src/padOwner';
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

interface Setup { online?: object | null; swapped?: boolean; fingers?: number[]; pad?: number; padP2?: ReturnType<typeof button> | null; mode?: string; boss?: boolean; keys?: string[] }
/** The masks the simulation is given for `steps` steps of one frame. */
function drive({ online = null, swapped = false, fingers = [], pad = 0, padP2 = null, mode = 'cpu', boss = false, keys = [] }: Setup, steps = 1): (readonly [number, number | undefined])[] {
  const given: [number, number | undefined][] = [], held = new HeldInputs(keys);
  const scope: Record<string, unknown> = {
    A, bossFightInput, bossKeyInput, padMask, keyboardMask, withoutP1Keys: (k: unknown) => k, keys: KEYS, keys2: { ...P2_KEYS }, padKeys: { ...PAD_DEFAULTS }, padKeys2: { ...PAD_DEFAULTS },
    online, padOwner: { swapped }, presentation: { phase: 'fight' }, started: true, running: true, selection: { isOpen: false }, dialog: { open: false }, story: { isOpen: false }, partnerPicker: { isOpen: false },
    storyAnimation: { active: null }, storyBoss: boss ? {} : null, state: { fighters: [{ hp: 1 }, { hp: 1 }] }, qaFrozen: false, qaSingleStep: false, feedbackHold: false,
    pollPad: () => pad, padP2, mode, held, queued: 0, queued2: 0, koSlow: 0, koSeen: false, KO_SLOW_RATE: 1, KO_SLOW_FRAMES: 20,
    doubleTapP1: new DoubleTapDash(), doubleTapP2: new DoubleTapDash(), touch: { take: () => fingers.shift() ?? 0 },
    advanceRoundFrame: (p1: number, p2?: number) => { given.push([p1, p2]); },
  };
  const step = new Function('scope', `let {${Object.keys(scope).join(',')}} = scope; let lastTime = 0, accumulator = 0, visualFrame = 0; ${cut('localVersus', 'padsSwapped', 'stepTo')}; return stepTo;`)(scope) as (now: number) => number;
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

describe('which fighter a controller drives', () => {
  it('is player 1 for the first and player 2 for the second, or the other way round when swapped', () => {
    expect(drive({ pad: A.heavy, padP2: button('medium'), mode: 'versus' })).toEqual([[A.heavy, A.medium]]);
    expect(drive({ pad: A.heavy, padP2: button('medium'), mode: 'versus', swapped: true, fingers: [A.down] })).toEqual([[A.medium | A.down, A.heavy]]);
  });
  it('is always the player\'s own outside local versus', () => {
    // An online match runs as local versus too, and there player 2's bits are thrown away.
    expect(drive({ online: {}, fingers: [A.light], pad: A.heavy, mode: 'versus', swapped: true })[0][0]).toBe(A.light | A.heavy);
    expect(drive({ fingers: [A.light], pad: A.heavy, swapped: true })).toEqual([[A.light | A.heavy, undefined]]);
  });
});

// ---- Whole local versus matches, driven through main.ts's own functions one frame at a time ----

/** Stands in for everything of main.ts a test does not name: callable, and every property of it is the same again. */
const anything: unknown = new Proxy(() => undefined, { get: (_, key) => key === Symbol.toPrimitive ? () => 0 : anything, apply: () => anything, set: () => true });
const onlyMatch = (pattern: RegExp) => { const found = [...text.matchAll(pattern)]; if (found.length !== 1) throw new Error(`${found.length} matches in main.ts for ${pattern}`); return found[0][1]; };
type MenuDevice = 'finger' | 'pad' | 'key';
const HEAVY_ON_P1 = 4, BLOCK_ON_P2 = 4; // One button, two meanings: player 1's Finisher and player 2's Block.

/** `by`: what the player used in the menus, the last thing before Start Fight. */
function match({ touchFirst = false, touchScreen = true, pads = 1, by = 'finger' as MenuDevice } = {}) {
  const connect = (index: number) => ({ index, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  const pad = Array.from({ length: pads }, (_, index) => connect(index));
  const listeners: ((event: object) => void)[] = [], given: [number, number][] = [];
  const sentence = { textContent: '' };
  let bound: number | null = null, finger: number | null = null, now = 0, shown = { visible: false, pauseOnly: false, canPause: false }, line = '';
  const versus = { isOpen: false, show: () => undefined, press: () => undefined, focus: () => undefined, controllers: (note: string) => { line = note; } };
  const state: Record<string, unknown> = {
    A, bossFightInput, bossKeyInput, padMask, keyboardMask, withoutP1Keys: (k: unknown) => k, keys: { ...KEYS }, keys2: { ...P2_KEYS },
    padKeys: { ...PAD_DEFAULTS, heavy: HEAVY_ON_P1, grab: 1 }, padKeys2: { ...PAD_DEFAULTS, block: BLOCK_ON_P2, grab: 6 }, padOwner: new PadOwner(),
    online: null, touchFirst, touchScreen, touchSettings: { mode: 'auto' }, presentation: { phase: 'fight' }, running: false, started: false, dialog: { open: false }, accountDialog: { open: false }, story: { isOpen: false }, partnerPicker: { isOpen: false },
    selection: { isOpen: true, pollPad: () => undefined }, versus, storyAnimation: { active: null, reset: () => undefined }, storyBoss: null, state: { fighters: [{ hp: 1, pips: 0 }, { hp: 1, pips: 0 }] },
    qaFrozen: false, qaSingleStep: false, feedbackHold: false, mode: 'versus', lastDevice: touchFirst ? 'touch' : 'key', hasPadP1: false,
    held: new HeldInputs(), queued: 0, queued2: 0, koSlow: 0, koSeen: false, KO_SLOW_RATE: 1, KO_SLOW_FRAMES: 20, doubleTapP1: new DoubleTapDash(), doubleTapP2: new DoubleTapDash(),
    padInput: new PadInput(), padP2: null, padNeedsRelease: false, previousPad: [], previousPad2: [], previousStart: false, remapping: null, PAD: { a: 0, b: 1, start: 9 }, menuDirection: () => '', padAudioEdge: () => undefined,
    lastTime: 0, accumulator: 0, visualFrame: 0, frames: [], qaEvents: [], depthRoundStarts: [], bossStarts: [], godModeChanges: [], chosen: 'rivet', opponent: 'vela', matchDepthOptions: null, matchGodMode: false, training: null, overlayAction: null,
    createState: () => ({ fighters: [{ hp: 1, pips: 0 }, { hp: 1, pips: 0 }] }), createRoundPresentation: () => ({ phase: 'fight' }), updatePrompts: () => undefined,
    touch: { take: () => state.running ? finger ?? 0 : 0, get touched() { return !!state.running && finger !== null; }, update: (view: typeof shown) => { shown = { ...view }; }, setSettings: () => undefined }, show: () => undefined, saveTouchSettings: () => undefined,
    document: { hidden: false, body: { classList: { toggle: () => undefined } }, querySelector: () => null, activeElement: null }, navigator: { getGamepads: () => pad },
    window: { addEventListener: (_: string, run: (event: object) => void) => { listeners.push(run); } }, keyboardSeen: false, restingDevice: () => touchFirst && (state.touchSettings as { mode: string }).mode !== 'off' ? 'touch' : 'key',
    start: () => { state.started = state.running = true; }, pause: () => { state.running = !state.running; },
    advanceRoundFrame: (p1: number, p2: number) => { given.push([p1, p2]); }, bind: (index: number) => { bound = index; state.remapping = null; },
    controlsPlayer: 1, $: (id: string) => id === 'controls-player-note' ? sentence : anything,
  };
  // main.ts's own one-line rules and plain starting values, so that `anything` stands in for the page and never for a rule.
  const rules: string[] = [];
  for (const node of file.statements) if (ts.isVariableStatement(node)) for (const { name, initializer: value } of node.declarationList.declarations) {
    const key = name.getText(file);
    if (key in state || !value) continue;
    if (ts.isArrowFunction(value) && !value.parameters.length && !ts.isBlock(value.body)) rules.push(key);
    else if (ts.isNumericLiteral(value) || value.kind === ts.SyntaxKind.TrueKeyword || value.kind === ts.SyntaxKind.FalseKeyword) state[key] = JSON.parse(String(Number(value.getText(file)) || value.getText(file)));
  }
  const scope = new Proxy(state, { has: (own, key) => typeof key === 'string' && (key in own || !(key in globalThis)), get: (own, key) => typeof key !== 'string' ? undefined : key in own ? own[key] : anything });
  const names = [...rules, ...['noteDevice', 'beginPads', 'swapPads', 'padsMoved', 'controllerNote', 'controllerHelp', 'showPadOwner', 'pollPad', 'stepTo', 'restart', 'updateTouchControls'].filter(name => text.includes(`\nfunction ${name}(`))];
  // `anything` would quietly stand in for a rule left out of this list.
  for (const node of file.statements) if (ts.isFunctionDeclaration(node) && /\bpadOwner\b/.test(node.getText(file)) && !names.includes(node.name!.text)) throw new Error(`the match needs main.ts's ${node.name!.text}`);
  const live = new Function('scope', `with (scope) { ${cut(...names)}; ${onlyMatch(/^(window\.addEventListener\('keydown', event => \{ keyboardSeen = true;.*)$/gm)}; ${ts.transpileModule(onlyMatch(/^( {4}const apply = \(next: TouchSettings\) => \{[\s\S]*?^ {4}\};)$/gm), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}; return { apply, endOnline() { ${onlyMatch(/^function showOnlineResult\(\) \{[\s\S]*?^ *(running = false; started = false;)$/gm)} }, launch() { ${onlyMatch(/^ *(started=false;(?:\w+\(\);)+)$/gm)} }, onTouch: ${onlyMatch(/onTouch:(\(\)=>[^,}]*(?:\}|\)))/g)}, ${names.join(', ')} }; }`)(scope) as
    { apply(next: object): void; endOnline(): void; controllerHelp(player: 1 | 2): string; launch(): void; onTouch(): void; noteDevice(device: string): void; stepTo(now: number): void; restart(): void; swapPads(): void; updateTouchControls(): void };
  let hiddenFrames = 0, pauseGone = 0;
  const run = (steps: number) => { for (let i = 0; i < steps; i++) { live.stepTo(now += 1000 / 60 + .001); live.updateTouchControls(); if (state.running) { if (!shown.visible || shown.pauseOnly) hiddenFrames++; if (!shown.visible || !shown.canPause) pauseGone++; } } };
  const fight = {
    run,
    get device() { return state.lastDevice; },
    /** Whether player 1 sees the fight controls, and can pause by touch. */
    get controls() { return shown.visible && !shown.pauseOnly; }, get pausable() { return shown.visible && shown.canPause; },
    /** How many frames in play had no fight controls, or no Pause, while `act` ran. */
    without(act: () => void) { hiddenFrames = pauseGone = 0; act(); return { controls: hiddenFrames, pause: pauseGone }; },
    /** Back in the menus, pick a match with this device, and stand on the versus card. */
    setup(device: MenuDevice) {
      state.selection = { isOpen: true, pollPad: () => undefined }; state.running = state.started = false; run(2);
      if (device === 'finger') fight.tap(); else if (device === 'key') fight.key('Enter'); else { fight.hold('light'); run(1); fight.hold('light', false); }
      (state.selection as { isOpen: boolean }).isOpen = false; live.launch(); (state.start as () => void)();
      versus.isOpen = true; line = ''; run(2); versus.isOpen = false; run(1);
      return line;
    },
    /** What the card says now. */
    card() { versus.isOpen = true; run(2); versus.isOpen = false; return line; },
    restart: () => { live.restart(); (state.start as () => void)(); run(1); },
    pause() { (state.pause as () => void)(); run(30); }, get running() { return state.running as boolean; },
    swap: () => { live.swapPads(); run(1); },
    /** The touch controls' own setting, changed in the pause menu. */
    touchOff() { live.apply({ mode: 'off' }); run(1); }, touchSize() { live.apply({ ...state.touchSettings as object, size: 'large' }); run(1); },
    /** An online match is over and its rematch did not come: its notice is up, over no match at all. */
    noRematch() { state.online = {}; fight.run(1); live.endOnline(); state.online = null; run(2); return line; },
    /** "Press a button…" for this player in the controller settings, then a press on each controller: which one it took. */
    remaps(player: 1 | 2) {
      (state.dialog as { open: boolean }).open = true; const took: number[] = [];
      pad.forEach((_, which) => { bound = null; state.remapping = { device: 'pad', player, action: 'light' }; run(1); fight.hold('light', true, which); fight.hold('light', false, which); if (bound !== null) took.push(which + 1); });
      state.remapping = null; (state.dialog as { open: boolean }).open = false; run(1);
      return took;
    },
    /** What the controller settings say about this player's controller, and what stands there now. */
    help: (player: 1 | 2) => live.controllerHelp(player), get sentence() { return sentence.textContent; },
    unplug(which: number) { pad[which].connected = false; run(2); }, plug() { pad.push(connect(pad.length)); run(2); }, replug(which: number) { pad[which].connected = true; run(2); },
    /** A finger on the glass that is not on a fight control. */
    tap() { live.noteDevice('touch'); run(1); },
    /** Lay a finger on a fight control, as the window's own listener and the touch controls report it. */
    down(mask: number) { live.noteDevice('touch'); finger = mask; live.onTouch(); run(2); },
    lift() { finger = null; run(1); },
    key(code: string, repeat = false) { for (const listener of listeners) listener({ code, repeat }); run(1); },
    /** Hold a button of a controller, or push its stick right, and let go again. */
    hold(action: Action, on = true, which = 0) { Object.assign(pad[which].buttons[PAD_DEFAULTS[action]!], { pressed: on, value: +on }); run(1); },
    stick(on = true, which = 0) { pad[which].axes[0] = +on; run(1); },
    /** Everything the two fighters are given while `act` runs. */
    given(act: () => void) { const from = given.length; act(); return given.slice(from).reduce(([a, b], [p1, p2]) => [a | p1, b | p2], [0, 0]); },
    /** Which fighter moves when this controller's stick is pushed. */
    moves(which = 0) { const [p1, p2] = fight.given(() => { fight.stick(true, which); fight.run(2); fight.stick(false, which); }); return [p1 & A.right ? 1 : 0, p2 & A.right ? 2 : 0].filter(Boolean); },
  };
  run(1);
  fight.setup(by);
  return fight;
}

describe('a lone controller on a phone or tablet', () => {
  it('is player 2\'s from the start, whatever started the match, and never hides player 1\'s controls', () => {
    for (const by of ['finger', 'pad'] as const) {
      const fight = match({ touchFirst: true, by });
      // Player 2 moves first and keeps the stick pushed; player 1 only then lays a finger down.
      expect(fight.without(() => { expect(fight.given(() => { fight.stick(); fight.run(60); })).toEqual([0, A.right]); }), by).toEqual({ controls: 0, pause: 0 });
      expect(fight.without(() => { expect(fight.given(() => { fight.down(A.light); fight.run(60); })).toEqual([A.light, A.right]); }), by).toEqual({ controls: 0, pause: 0 });
    }
  });
  it('stays player 2\'s when player 2 moves first after a Rematch or a Restart', () => {
    const fight = match({ touchFirst: true });
    for (let again = 0; again < 2; again++) {
      fight.down(A.light); fight.lift(); fight.restart();
      expect(fight.without(() => { expect(fight.given(() => { fight.stick(); for (let i = 0; i < 60; i++) fight.tap(); })).toEqual([0, A.right]); })).toEqual({ controls: 0, pause: 0 });
      fight.stick(false);
    }
  });
  it('drives nobody else in ten seconds without a finger, and no held button changes its meaning', () => {
    const fight = match({ touchFirst: true });
    fight.down(A.light); fight.lift(); fight.run(1);
    // Player 2's Block sits on the button that is player 1's Finisher.
    expect(fight.without(() => { expect(fight.given(() => { fight.stick(); fight.hold('grab'); fight.run(600); })).toEqual([0, A.right | A.block]); })).toEqual({ controls: 0, pause: 0 });
  });
  it('is player 1\'s when the touch controls are off, also when they are switched off in the match', () => {
    const fight = match({ touchFirst: true });
    expect(fight.moves()).toEqual([2]);
    fight.touchOff();
    expect(fight.moves()).toEqual([1]);
    expect(fight.setup('pad')).toMatch(/^Controller: player 1\b/);
    expect([fight.moves(), fight.pausable]).toEqual([[1], true]);
  });
});

describe('a thumb kept down through Restart', () => {
  it('leaves each player on their own fighter', () => {
    for (const touchFirst of [true, false]) {
      const fight = match({ touchFirst });
      fight.down(A.block); fight.restart();
      expect([fight.given(() => { fight.stick(); fight.run(5); }), fight.controls], `${touchFirst}`).toEqual([[A.block, A.right], true]);
    }
  });
});

describe('a computer with a touch screen', () => {
  it('leaves a lone controller with player 1 until a finger uses a fight control, then with player 2', () => {
    const fight = match({ by: 'pad' });
    fight.tap();
    expect(fight.moves()).toEqual([1]);
    fight.down(A.light); fight.lift();
    expect([fight.moves(), fight.controls]).toEqual([[2], true]);
    // Through a pause, a long time without a finger, and a rematch; a new match setup starts over.
    fight.pause(); fight.pause(); fight.run(600);
    expect([fight.moves(), fight.controls]).toEqual([[2], true]);
    fight.restart();
    expect([fight.moves(), fight.controls]).toEqual([[2], true]);
    fight.setup('pad');
    expect(fight.moves()).toEqual([1]);
  });
  it('gives player 1 the controls with one tap, while player 2 keeps the stick pushed', () => {
    const fight = match({ by: 'pad' });
    fight.stick(); fight.run(10); fight.tap();
    expect(fight.without(() => fight.run(60)).controls).toBe(0);
    fight.down(A.light);
    expect([fight.given(() => fight.run(10)), fight.controls]).toEqual([[A.light, A.right], true]);
  });
  it('keeps the controls up when player 2 plays on the keyboard, also after a rematch', () => {
    const fight = match({ pads: 0 });
    fight.key('ArrowLeft'); fight.down(A.light); fight.lift(); fight.restart(); fight.key('ArrowLeft');
    expect([fight.device, fight.controls]).toEqual(['touch', true]);
  });
  it('keeps the controls up when player 2 has the second of two controllers, also after a rematch', () => {
    const fight = match({ pads: 2 });
    fight.down(A.light); fight.lift(); fight.restart();
    expect([fight.moves(1), fight.controls]).toEqual([[2], true]);
    expect(fight.moves(0)).toEqual([1]);
  });
});

describe('player 1\'s keys hit by player 2', () => {
  it('do nothing to the controls while a finger is on one', () => {
    const fight = match({ touchFirst: true, pads: 0 });
    fight.down(A.block); fight.key('KeyL');
    expect(fight.controls).toBe(true);
  });
  it('are undone by one tap, also while the key is held down and repeating', () => {
    const fight = match({ touchFirst: true, pads: 0 });
    fight.key('KeyL');
    expect([fight.controls, fight.pausable]).toEqual([false, true]);
    fight.tap();
    expect(fight.without(() => { for (let i = 0; i < 60; i++) fight.key('KeyL', true); })).toEqual({ controls: 0, pause: 0 });
  });
});

describe('changing whose the controller is', () => {
  it('holds against a finger, a restart and the next match setups', () => {
    const fight = match({ touchFirst: true, by: 'pad' });
    expect(fight.card()).toBe('Controller: player 2.');
    fight.swap();
    expect([fight.card(), fight.moves()]).toEqual(['Controller: player 1.', [1]]);
    fight.down(A.light); fight.lift(); fight.restart();
    expect(fight.moves()).toEqual([1]);
    for (let again = 0; again < 2; again++) expect([fight.setup('pad'), fight.moves()]).toEqual(['Controller: player 1.', [1]]);
    fight.touchOff(); fight.swap();
    // Chosen by hand, so it stays even without the touch controls.
    expect([fight.card(), fight.moves()]).toEqual(['Controller: player 2.', [2]]);
  });
  it('holds when the touch controls are switched off', () => {
    const fight = match({ touchFirst: true });
    fight.swap(); fight.swap(); fight.touchOff();
    expect([fight.card(), fight.moves()]).toEqual(['Controller: player 2.', [2]]);
  });
  it('brings the touch controls up when player 1 gives the controller away', () => {
    const fight = match({ touchFirst: true, by: 'pad' });
    fight.swap(); fight.moves();
    expect([fight.controls, fight.pausable]).toEqual([false, true]);
    fight.swap();
    expect([fight.controls, fight.pausable, fight.moves(), fight.controls]).toEqual([true, true, [2], true]);
  });
  it('is forgotten when the number of controllers has changed by the next setup', () => {
    const fight = match({ touchFirst: true, by: 'pad' });
    fight.swap(); fight.plug();
    expect([fight.moves(0), fight.moves(1)]).toEqual([[1], [2]]);
    fight.unplug(1); if (!fight.running) fight.pause();
    fight.swap(); expect(fight.moves()).toEqual([2]);
    fight.plug();
    expect(fight.setup('pad')).toBe('Controllers: first player 1, second player 2.');
  });
  it('says nothing without a controller', () => {
    expect(match({ touchFirst: true, pads: 0 }).card()).toBe('');
  });
});

describe('controllers that come and go during a match', () => {
  it('leaves the first with player 1 when the second of two is lost', () => {
    const fight = match({ touchFirst: true, pads: 2, by: 'pad' });
    expect([fight.moves(0), fight.moves(1)]).toEqual([[1], [2]]);
    fight.unplug(1);
    expect(fight.running, 'the fight pauses').toBe(false);
    fight.pause(); fight.down(A.light); fight.lift(); fight.restart();
    expect([fight.card(), fight.moves(0)]).toEqual(['Controller: player 1.', [1]]);
  });
  it('leaves the first with player 1 on a computer too when a second one came and went', () => {
    const fight = match({ by: 'pad' });
    fight.plug(); fight.unplug(1); fight.pause(); fight.down(A.light); fight.lift();
    expect(fight.moves(0)).toEqual([1]);
  });
  it('gives a second one to player 1 while the first is player 2\'s', () => {
    const fight = match({ touchFirst: true });
    fight.down(A.light); fight.lift(); fight.plug();
    expect([fight.moves(0), fight.controls, fight.moves(1)]).toEqual([[2], true, [1]]);
    // Each with their own player's buttons: the one that is player 2's Block is player 1's Finisher.
    expect([fight.given(() => fight.hold('grab', true, 0)), fight.given(() => { fight.hold('grab', false, 0); fight.hold('grab', true, 1); })]).toEqual([[0, A.block], [A.heavy, 0]]);
    fight.hold('grab', false, 1);
    expect(fight.card()).toBe('Controllers: first player 2, second player 1.');
  });
});

describe('the second of two controllers, left alone', () => {
  const left = () => { const fight = match({ touchFirst: true, pads: 2 }); fight.unplug(0); expect(fight.running, 'the fight pauses').toBe(false); fight.pause(); return fight; };
  it('stays player 2\'s, and given to player 1 it is still player 1\'s in the next match', () => {
    const fight = left();
    expect([fight.card(), fight.moves(1)]).toEqual(['Controller: player 2.', [2]]);
    fight.swap();
    expect([fight.card(), fight.moves(1)]).toEqual(['Controller: player 1.', [1]]);
    // In the menus the only controller becomes the first one.
    expect([fight.setup('finger'), fight.moves(1)]).toEqual(['Controller: player 1.', [1]]);
  });
  it('stays there when the touch controls are switched off, on a phone and on a computer, until the first is back', () => {
    for (const device of [{ touchFirst: true }, { touchFirst: false }, { touchFirst: false, touchScreen: false, by: 'pad' as const }]) {
      const fight = match({ ...device, pads: 2 });
      fight.unplug(0); fight.pause(); fight.touchOff();
      expect(fight.moves(1), JSON.stringify(device)).toEqual([2]);
      fight.replug(0);
      expect([fight.moves(0), fight.moves(1)], JSON.stringify(device)).toEqual([[1], [2]]);
    }
  });
  it('changes hands only when they are switched off, not with another touch setting', () => {
    const fight = match({ touchFirst: true });
    fight.plug(); fight.touchOff(); fight.unplug(1); fight.pause();
    fight.touchSize();
    expect([fight.card(), fight.moves(0)]).toEqual(['Controller: player 2.', [2]]);
  });
});

describe('the controller settings during a match', () => {
  it('listen to the controller of the player whose button is changed, and name it', () => {
    const usual = match({ touchFirst: true, pads: 2 });
    expect([usual.remaps(1), usual.remaps(2)]).toEqual([[1], [2]]);
    expect([usual.help(1), usual.help(2)]).toEqual([expect.stringMatching(/first controller/), expect.stringMatching(/second controller/)]);
    usual.swap();
    expect([usual.remaps(1), usual.remaps(2)]).toEqual([[2], [1]]);
    expect([usual.help(1), usual.help(2)]).toEqual([expect.stringMatching(/with the second controller/), expect.stringMatching(/the first controller/)]);
    expect(usual.help(2)).not.toMatch(/second/);
  });
  it('take the only controller for either player, and say at once whose it is when the touch controls are switched off there', () => {
    const fight = match({ touchFirst: true });
    expect([fight.remaps(1), fight.remaps(2)]).toEqual([[1], [1]]);
    fight.touchSize(); expect(fight.sentence).toMatch(/with the second controller/);
    fight.touchOff(); expect(fight.sentence).toMatch(/with the first controller/);
  });
});

describe('the notice after an online match', () => {
  it('says nothing about controllers, because no local match is on', () => {
    const fight = match({ touchFirst: true });
    expect(fight.card()).toBe('Controller: player 2.');
    expect(fight.noRematch()).toBe('');
  });
});

describe('Pause on a phone or tablet', () => {
  it('is on the screen whatever player 1 plays with', () => {
    for (const by of ['finger', 'pad', 'key'] as const) for (const pads of [0, 1, 2]) {
      if (by === 'pad' && !pads) continue;
      const fight = match({ touchFirst: true, pads, by });
      expect(fight.without(() => { fight.key('KeyJ'); if (pads) { fight.moves(); fight.restart(); fight.moves(); } fight.card(); }).pause, `${by}, ${pads} controllers`).toBe(0);
    }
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
