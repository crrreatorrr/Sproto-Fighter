// One press, one menu sound, however long the device takes over it. Runs main.ts's own sound rules, pause(), start(),
// showOverlay(), the online result, the Settings dialog's Back and the way to the story map, not copies of them.
// scripts/audio-smoke.mjs checks the same in a real browser.
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const text = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const file = ts.createSourceFile('main.ts', text, ts.ScriptTarget.Latest, true);
const declares = (node: ts.Statement, name: string) => (ts.isFunctionDeclaration(node) && node.name?.text === name)
  || (ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.getText(file) === name));
const at = (name: string) => { const index = file.statements.findIndex(node => declares(node, name)); if (index < 0) throw new Error(`main.ts has no ${name}`); return index; };
/** Everything main.ts decides about menu sounds stands together, from the time of the last one to the music's own state. */
const rules = file.statements.slice(at('lastMenuSound'), at('audioEncounter'));
const actions = ['showOverlay', 'start', 'resultShowing', 'pause', 'onlineCues', 'onlineCue', 'showOnlineOverlay', 'onlineOutcomeText', 'showOnlineResult', 'showSettingsPage', 'controlsBack', 'closeSettings', 'story'];
const code = ts.transpileModule([...rules, ...actions.map(name => file.statements[at(name)])].map(node => node.getText(file)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

/** What storyMode.ts does when Story worlds is pressed: it needs the story's `hooks` and `selector`, which opens the map. */
const storyText = readFileSync(new URL('../src/storyMode.ts', import.meta.url), 'utf8');
const storyFile = ts.createSourceFile('storyMode.ts', storyText, ts.ScriptTarget.Latest, true);
let storyWorlds = '';
(function find(node: ts.Node) {
  if (ts.isBinaryExpression(node) && node.left.getText(storyFile) === "$('story-worlds').onclick") storyWorlds = node.right.getText(storyFile);
  ts.forEachChild(node, find);
})(storyFile);
if (!storyWorlds) throw new Error("storyMode.ts no longer sets $('story-worlds').onclick");
const storyWorldsCode = ts.transpileModule(`(${storyWorlds})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

/** Stands in for everything of main.ts this test does not name: callable, and every property of it is the same again. */
const anything: unknown = new Proxy(() => undefined, { get: (_, key) => key === Symbol.toPrimitive ? () => '' : anything, apply: () => anything, set: () => true });
/** Lets the microtasks run, as a browser does once the script it called has returned. */
const settle = () => new Promise<void>(resolve => { setImmediate(resolve); });

/** `slow`: how many milliseconds the work between a cue and the focus it moves takes on this device. */
function game(slow: number) {
  let clock = 1000;
  const work = () => { clock += slow; };
  const heard: string[] = [], listeners: { type: string; run: (event: object) => void; capture: boolean }[] = [];
  const along = (type: string, capture: boolean) => listeners.filter(l => l.type === type && l.capture === capture).map(l => l.run);
  class Control {
    onclick: (() => void) | null = null;
    disabled = false;
    matches() { return true; }
    closest() { return this; }
    /** As in a browser: the page hears of the new focus before focus() returns. */
    focus() {
      if (page.activeElement === this || this.disabled) return;
      page.activeElement = this;
      for (const run of [...along('focusin', true), ...along('focusin', false)]) run({ target: this });
    }
    /** A click made by code, inside whatever is already running. */
    click() { for (const run of [...along('click', true), () => this.onclick?.(), ...along('click', false)]) run({ target: this }); }
  }
  const page = {
    activeElement: null as unknown, hidden: false, getElementById: () => null,
    addEventListener: (type: string, run: (event: object) => void, capture: unknown) => { listeners.push({ type, run, capture: capture === true }); },
  };
  const partnerContinue = new Control(), mapContinue = new Control(), openMap = () => { work(); mapContinue.focus(); };
  const start = new Control(), other = new Control(), controls: Record<string, Control> = { start, 'settings-controls': new Control() };
  let uiSound = (_id: string) => {}, storyHooks: unknown;
  const scope: Record<string, unknown> = {
    document: page, performance: { now: () => clock }, window: { addEventListener: () => undefined },
    Element: Control, HTMLElement: Control, HTMLSelectElement: class {}, HTMLInputElement: class {},
    audio: { playId: (id: string) => { heard.push(id); }, unlock: () => undefined },
    installUiSounds: (_: unknown, gate: () => boolean) => { uiSound = id => { if (gate()) heard.push(id); }; },
    feedbackHold: false, started: true, running: true, online: null, storyBoss: null, training: null, tutorialCoach: {}, overlayAction: null,
    presentation: { phase: 'fight' }, storyAnimation: { active: null }, selection: { isOpen: false, getSetup: () => ({ fighter: 'highsproto' }), setSetup: () => undefined }, story: { isOpen: false, roundOver: null, openMap: () => openMap() },
    state: { winner: 0, matchDepth: null }, controlsBackTo: 'close', remapping: null, resumeAfterSettings: false,
    versus: { suspend: work }, updateControls: work, canvas: { focus: () => { page.activeElement = null; } },
    // Closing a dialog gives the focus back to the button that opened it.
    dialog: { open: false, dataset: {}, close: () => { work(); other.focus(); } },
    $: (id: string) => controls[id] ?? anything,
    createStoryMode: (hooks: unknown) => { storyHooks = hooks; return scope.story; },
    // src/partnerPicker.ts: Continue plays its cue, gives the focus back and only then tells who was chosen.
    partnerPicker: { isOpen: false, choose: () => new Promise(resolve => { partnerContinue.onclick = () => { uiSound('ui_lock_in'); resolve('bront'); }; }) },
  };
  const main = new Function('scope', `with (scope) { ${code}; return { menuSound, uiCue, pause, start, showOverlay, showOnlineResult, controlsBack, closeSettings }; }`)(
    new Proxy(scope, { has: (own, key) => typeof key === 'string' && (key in own || !(key in globalThis)), get: (own, key) => typeof key !== 'string' ? undefined : key in own ? own[key] : anything }),
  ) as Record<'pause' | 'start' | 'showOnlineResult', () => void> & Record<'controlsBack' | 'closeSettings', (fromCancel: boolean) => void> & { uiCue(id: string): void; showOverlay(title: string, copy: string, button: string): void };
  return {
    main, scope, page, resume: start, other, control: () => new Control(), work, uiSound: (id: string) => uiSound(id),
    /** Story worlds has been pressed: the partner screen is up, and its Continue leads to the map's own Continue. */
    async partnerScreen() {
      (new Function('hooks', 'selector', `return ${storyWorldsCode}`)(storyHooks, openMap) as () => void)();
      await settle();
      return { partnerContinue, mapContinue };
    },
    /** What one action played, once the page has come to rest again. */
    async sounds(act: () => unknown) { heard.length = 0; await act(); await settle(); return [...heard]; },
    /** The player's own click. The browser is out of script, and runs the microtasks, after every listener. */
    async press(control: Control) {
      for (const run of [...along('click', true), () => control.onclick?.(), ...along('click', false)]) { run({ target: control }); await settle(); }
    },
  };
}

describe.each([['fast', 1], ['slow', 40]])('one menu sound for one press on a %s device', (_, slow) => {
  it('pausing plays its own cue once, although the overlay then focuses Resume', async () => {
    const { main, sounds, resume, scope } = game(slow);
    expect(await sounds(() => main.pause())).toEqual(['ui_pause_open']);
    expect((scope.document as { activeElement: unknown }).activeElement).toBe(resume);
  });
  it('so do pausing and resuming with a button', async () => {
    const { main, sounds, press, resume, control } = game(slow), button = control();
    button.onclick = main.pause; resume.onclick = main.start;
    expect(await sounds(() => press(button))).toEqual(['ui_pause_open']);
    expect(await sounds(() => press(resume))).toEqual(['ui_pause_close']);
  });
  it('a result screen plays only its tally', async () => {
    const { main, sounds } = game(slow);
    expect(await sounds(() => { main.uiCue('ui_result_tally'); main.showOverlay('YOU WIN', '', 'Fight again'); })).toEqual(['ui_result_tally']);
  });
  it('so does an online result', async () => {
    const { main, sounds, scope } = game(slow);
    scope.online = { start: { seat: 0, wager: false }, outcome: null };
    expect(await sounds(() => main.showOnlineResult())).toEqual(['ui_result_tally']);
  });
  it.each([['a ranked', true], ['every other', false]])('%s duel goes on only after the hub’s verdict, which is drawn without another sound', async (_, ranked) => {
    const { main, sounds, scope, resume } = game(slow), online = { start: { seat: 0, wager: false }, outcome: null as object | null, ranked };
    scope.online = online;
    main.showOnlineResult();
    expect([resume.disabled, scope.overlayAction]).toEqual([true, null]);
    online.outcome = { status: 'settled', winnerSeat: 0, reason: 'verified' };
    expect(await sounds(() => main.showOnlineResult())).toEqual([]);
    expect(resume.disabled).toBe(false);
    expect(scope.overlayAction).not.toBe(null);
    expect((scope.document as { activeElement: unknown }).activeElement).toBe(resume);
  });
  it('Escape in Settings plays only Back, to the page before it or out of the dialog', async () => {
    const { main, sounds, scope } = game(slow);
    scope.controlsBackTo = 'settings';
    expect(await sounds(() => main.controlsBack(true))).toEqual(['ui_back']);
    expect(await sounds(() => main.closeSettings(true))).toEqual(['ui_back']);
  });
  it('a menu file’s cue covers the focus it moves', async () => {
    const { sounds, uiSound, work, other } = game(slow);
    expect(await sounds(() => { uiSound('ui_map_node_select'); work(); other.focus(); })).toEqual(['ui_map_node_select']);
  });
  it.each(['a click', 'a controller'])('Continue on the partner screen, by %s, plays only its own cue, although the story map then opens and takes the focus', async how => {
    const { sounds, press, page, partnerScreen } = game(slow), { partnerContinue, mapContinue } = await partnerScreen();
    expect(await sounds(() => how === 'a click' ? press(partnerContinue) : partnerContinue.click())).toEqual(['ui_lock_in']);
    expect(page.activeElement).toBe(mapContinue);
  });
  it('a button that presses another one is still one press', async () => {
    const { sounds, press, uiSound, work, control } = game(slow), inner = control(), outer = control();
    inner.onclick = work;
    outer.onclick = () => { uiSound('ui_back'); inner.click(); work(); };
    expect(await sounds(() => press(outer))).toEqual(['ui_back']);
  });
});

describe('the press after it', () => {
  it('still sounds: a cursor move and a click right after a slow pause', async () => {
    const { main, sounds, press, other, control, work } = game(40), plain = control();
    await sounds(() => main.pause());
    expect(await sounds(() => other.focus())).toEqual(['ui_select']);
    work();
    expect(await sounds(() => press(plain))).toEqual(['ui_confirm']);
  });
  it('still sounds: a cursor move and a click right after the story map opened', async () => {
    const { sounds, press, other, control, work, partnerScreen } = game(40), plain = control(), { partnerContinue } = await partnerScreen();
    await sounds(() => press(partnerContinue));
    expect(await sounds(() => other.focus())).toEqual(['ui_select']);
    work();
    expect(await sounds(() => press(plain))).toEqual(['ui_confirm']);
  });
  it('still sounds when the pause threw half way', async () => {
    const { main, sounds, scope, other, work } = game(40);
    scope.versus = { suspend: () => { throw new Error('overlay broke'); } };
    expect(await sounds(() => expect(() => main.pause()).toThrow('overlay broke'))).toEqual(['ui_pause_open']);
    work();
    expect(await sounds(() => other.focus())).toEqual(['ui_select']);
  });
  it('a click without a cue of its own keeps the generic one, however slow its work is', async () => {
    const { sounds, press, control, work } = game(40), button = control();
    button.onclick = work;
    expect(await sounds(() => press(button))).toEqual(['ui_confirm']);
    work();
    expect(await sounds(() => press(button))).toEqual(['ui_confirm']);
  });
});
