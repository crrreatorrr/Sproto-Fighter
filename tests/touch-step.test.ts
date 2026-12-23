// Runs main.ts's own stepTo and device rules, not a copy of them: how fingers join the keys and controllers, and
// who plays whom in local versus when player 1 is a finger.
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { A, type Action } from '../src/core';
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
    online, touchFirst, fingerFights, presentation: { phase: 'fight' }, running: true, started: true, selection: { isOpen: false }, dialog: { open: false }, story: { isOpen: false }, partnerPicker: { isOpen: false },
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
    expect(drive({ fingers: [A.light], pad: A.heavy, mode: 'versus' })).toEqual([[A.light, A.heavy]]);
  });
  it('keeps an online player\'s controller theirs after a touch', () => {
    // An online match runs as local versus too, and there player 2's bits are thrown away.
    for (const lastDevice of ['touch', 'pad'])
      expect(drive({ online: {}, fingers: [A.light], pad: A.heavy, mode: 'versus', lastDevice })[0][0]).toBe(A.light | A.heavy);
  });
  it('waits, on a computer with a touch screen, until a finger has used a fight control', () => {
    expect(drive({ touchFirst: false, pad: A.heavy, mode: 'versus' })).toEqual([[A.heavy, 0]]);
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
      const scope = { online, touchFirst: true, fingerFights: false, mode, lastDevice, padP2, started: true, selection: { isOpen: false }, updatePrompts: vi.fn(), document: { body: { classList: { toggle: vi.fn() } } } };
      return new Function('scope', `let {${Object.keys(scope).join(',')}} = scope; ${cut('touchPlaysP1', 'rivalHasPad', 'noteDevice')}; noteDevice(${JSON.stringify(device)}); return lastDevice;`)(scope);
    };
    expect(note(null, 'touch', 'pad')).toBe('touch');
    expect(note({}, 'touch', 'pad')).toBe('pad');
    expect(note(null, 'touch', 'pad', 'cpu')).toBe('pad');
    expect(note(null, 'touch', 'pad', 'versus', {})).toBe('pad');
    expect(note(null, 'pad', 'touch')).toBe('touch');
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
