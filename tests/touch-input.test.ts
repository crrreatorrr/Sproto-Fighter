import { describe, expect, it } from 'vitest';
import { A, FLOOR, createState, hashState, step, type Action, type CombatState } from '../src/core';
import { DOUBLE_TAP_FRAMES, DoubleTapDash } from '../src/localInput';
import { BUTTON_SPOTS, PAD_RADIUS } from '../src/touchControls';
import { ANGLE_HYSTERESIS, HORIZONTAL_MAX_DEGREES, PAD_FOLLOW, PAD_REACH, SLIDE_ACTIONS, TouchInput, VERTICAL_MIN_DEGREES, padDirection, type TouchAction, type TouchLayout } from '../src/touchInput';

/** The real button spots at 30px a unit, with the pad on the left. */
const UNIT = 30, PAD = { x: 100, y: 250, r: PAD_RADIUS * UNIT }, MIDDLE = { x: 700, y: 250 };
const LAYOUT: TouchLayout = { pad: PAD, buttons: (Object.keys(BUTTON_SPOTS) as TouchAction[]).map(action => ({ action, x: MIDDLE.x + BUTTON_SPOTS[action].x * UNIT, y: MIDDLE.y + BUTTON_SPOTS[action].y * UNIT, r: BUTTON_SPOTS[action].r * UNIT })) };
const at = (action: TouchAction): [number, number] => { const { x, y } = LAYOUT.buttons.find(b => b.action === action)!; return [x, y]; };
/** A point on the pad, most of the way out, in the direction of these bits. */
const toward = (bits: number, reach = .8): [number, number] => {
  const dx = (bits & A.right ? 1 : 0) - (bits & A.left ? 1 : 0), dy = (bits & A.down ? 1 : 0) - (bits & A.up ? 1 : 0), length = Math.hypot(dx, dy) || 1;
  return [PAD.x + dx / length * PAD.r * reach, PAD.y + dy / length * PAD.r * reach];
};
const degrees = (angle: number, reach = .8): [number, number] => [PAD.x + Math.cos(angle * Math.PI / 180) * PAD.r * reach, PAD.y - Math.sin(angle * Math.PI / 180) * PAD.r * reach];
const make = () => { const touch = new TouchInput(); touch.setLayout(LAYOUT); return touch; };
const BUTTONS = Object.keys(BUTTON_SPOTS) as TouchAction[];
const DIRECTIONS = [A.left, A.right, A.up, A.down, A.left | A.up, A.right | A.up, A.left | A.down, A.right | A.down];

describe('touch buttons and pad', () => {
  it('reaches every action the simulation knows', () => {
    const reached = new Set<number>();
    for (const action of BUTTONS) {
      const touch = make();
      expect(touch.down(1, ...at(action))).toBe(true);
      expect(touch.held(), action).toBe(A[action]);
      reached.add(touch.take()); touch.up(1);
      expect(touch.take()).toBe(0);
    }
    for (const bits of [A.left, A.right, A.up, A.down]) { const touch = make(); touch.down(1, ...toward(bits)); reached.add(touch.take()); }
    expect([...reached].sort((a, b) => a - b)).toEqual((Object.keys(A) as Action[]).map(a => A[a]).sort((a, b) => a - b));
  });

  it('makes every chord of a direction and a button with two thumbs', () => {
    for (const bits of DIRECTIONS) for (const action of BUTTONS) {
      const touch = make();
      touch.down(4, ...toward(bits)); touch.down(9, ...at(action));
      expect(touch.take()).toBe(bits | A[action]);
      touch.up(9); expect(touch.take()).toBe(bits);
      touch.up(4); expect(touch.take()).toBe(0);
    }
  });

  it('follows three and more fingers at once, each on its own', () => {
    const touch = make();
    touch.down(1, ...toward(A.right)); touch.down(2, ...at('block')); touch.down(3, ...at('light')); touch.down(4, ...at('dash')); touch.down(5, ...at('grab'));
    expect(touch.held()).toBe(A.right | A.block | A.light | A.dash | A.grab);
    touch.up(3); touch.up(1); touch.take();
    expect(touch.held()).toBe(A.block | A.dash | A.grab);
    touch.cancel(2); touch.up(5); touch.up(4);
    expect(touch.held()).toBe(0); expect(touch.touched).toBe(false);
  });

  it('keeps a button held under two fingers until both have left', () => {
    const touch = make(), [x, y] = at('heavy');
    touch.down(1, x, y); touch.down(2, x + 5, y); touch.take();
    touch.up(1); expect(touch.take()).toBe(A.heavy);
    touch.up(2); expect(touch.take()).toBe(0);
  });

  it('takes a finger just outside a control, gives an overlap to the nearer one, and ignores the rest of the screen', () => {
    const touch = make(), [x, y] = at('heavy');
    expect(touch.down(1, x + UNIT * 1.25, y)).toBe(true); expect(touch.take()).toBe(A.heavy); touch.up(1);
    expect(touch.down(1, x + UNIT * 1.35, y)).toBe(false);
    const [lx, ly] = at('light'), [mx, my] = at('medium');
    touch.down(1, lx + (mx - lx) * .45, ly + (my - ly) * .45); expect(touch.take()).toBe(A.light); touch.up(1);
    touch.down(1, lx + (mx - lx) * .55, ly + (my - ly) * .55); expect(touch.take()).toBe(A.medium); touch.up(1);
    expect(touch.down(1, 400, 100)).toBe(false);
    touch.move(1, ...at('light')); expect(touch.take()).toBe(0);
    expect(touch.down(1, PAD.x, PAD.y - PAD.r * 1.45)).toBe(true); expect(touch.take()).toBe(A.up); touch.up(1);
    expect(touch.down(1, PAD.x, PAD.y - PAD.r * 1.55)).toBe(false);
  });

  it('does nothing before it has a layout', () => {
    const touch = new TouchInput();
    expect(touch.down(1, 10, 10)).toBe(false); touch.move(1, 20, 20); touch.up(1); touch.releaseAll();
    expect(touch.take()).toBe(0);
  });
});

describe('sliding', () => {
  /** Move a finger along a curve through the points, a few pixels at a time; one mask per move. */
  const sweep = (touch: TouchInput, id: number, points: [number, number][], steps = 12) => {
    const masks: number[] = [];
    for (let i = 1; i < points.length; i++) for (let k = 1; k <= steps; k++) {
      const t = k / steps; touch.move(id, points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t);
      masks.push(touch.take());
    }
    return masks;
  };
  const changes = (masks: number[]) => masks.filter((mask, i) => mask !== masks[i - 1]);

  it('plays Light, Medium, Finisher in one thumb sweep, straight or bulging outward', () => {
    for (const bulge of [0, 12, 24]) {
      const touch = make(), corner = (a: TouchAction, b: TouchAction, sign: number): [number, number] => [(at(a)[0] + at(b)[0]) / 2 + sign * bulge * .7, (at(a)[1] + at(b)[1]) / 2 - bulge * .7];
      touch.down(1, ...at('light'));
      const masks = [touch.take(), ...sweep(touch, 1, [at('light'), corner('light', 'medium', -1), at('medium'), corner('medium', 'heavy', 1), at('heavy')])];
      // The frame of a change can hold both: the press is new, and the release shows one frame later at most.
      expect(changes(masks).filter(Boolean).map(mask => mask & -mask), `bulge ${bulge}`).toEqual([A.light, A.medium, A.heavy]);
      touch.up(1); expect(touch.take()).toBe(0);
    }
  });

  it('releases a finger that slides off every attack button and presses again when it comes back', () => {
    const touch = make(), [x, y] = at('heavy');
    touch.down(1, x, y); touch.take();
    touch.move(1, x + UNIT * 2, y); expect(touch.take()).toBe(0);
    touch.move(1, x, y); expect(touch.take()).toBe(A.heavy);
  });

  it('does not flicker between two buttons for a thumb resting on their border', () => {
    const touch = make(), [lx, ly] = at('light'), [mx, my] = at('medium');
    touch.down(1, lx, ly); touch.take();
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) { const t = .5 + (i % 2 ? .02 : -.02); touch.move(1, lx + (mx - lx) * t, ly + (my - ly) * t); seen.add(touch.take()); }
    expect([...seen]).toEqual([A.light]);
  });

  it('keeps Block and Dash with their finger wherever it goes, and never presses them by sliding', () => {
    for (const action of ['block', 'dash'] as const) {
      const touch = make();
      touch.down(1, ...at(action)); touch.take();
      for (const other of BUTTONS) { touch.move(1, ...at(other)); expect(touch.take()).toBe(A[action]); }
      touch.move(1, 0, 0); expect(touch.take()).toBe(A[action]);
      touch.up(1); expect(touch.take()).toBe(0);
      touch.down(2, ...at('medium')); touch.take();
      touch.move(2, ...at(action)); expect(touch.take() & A[action]).toBe(0);
    }
    expect([...SLIDE_ACTIONS].sort()).toEqual(BUTTONS.filter(a => a !== 'block' && a !== 'dash').sort());
  });
});

describe('short taps', () => {
  it('never loses a tap that begins and ends between two frames', () => {
    for (const action of BUTTONS) { const touch = make(); touch.down(1, ...at(action)); touch.up(1); expect(touch.held()).toBe(0); expect(touch.take()).toBe(A[action]); expect(touch.take()).toBe(0); }
    for (const bits of DIRECTIONS) { const touch = make(); touch.down(1, ...toward(bits)); touch.up(1); expect(touch.take()).toBe(bits); expect(touch.take()).toBe(0); }
  });

  it('counts a flick that starts in the middle of the pad', () => {
    const touch = make();
    touch.down(1, PAD.x, PAD.y); touch.move(1, ...toward(A.right)); touch.up(1);
    expect(touch.take()).toBe(A.right); expect(touch.take()).toBe(0);
  });

  it('does not add a frame to a direction that was already seen', () => {
    const touch = make();
    touch.down(1, ...toward(A.left)); expect(touch.take()).toBe(A.left);
    touch.up(1); expect(touch.take()).toBe(0);
  });

  it('does not jump when a quick reversal brushes the top of the pad between two frames', () => {
    const touch = make();
    touch.down(1, ...toward(A.right)); touch.take();
    touch.move(1, ...toward(A.up)); touch.move(1, ...toward(A.left));
    expect(touch.take()).toBe(A.left);
  });

  it('never gives left with right or up with down, however fast the taps', () => {
    const touch = make();
    touch.down(1, ...toward(A.left)); touch.up(1); touch.down(2, ...toward(A.right));
    expect(touch.take()).toBe(A.right);
    touch.up(2); touch.down(3, ...toward(A.up)); touch.up(3); touch.down(4, ...toward(A.down)); touch.up(4);
    expect(touch.take()).toBe(A.down);
    // A long random mash with four fingers, some lost without a lift.
    const clashes: number[] = [], clash = (mask: number) => (mask & (A.left | A.right)) === (A.left | A.right) || (mask & (A.up | A.down)) === (A.up | A.down);
    let seed = 7; const random = (n: number) => (seed = seed * 48271 % 2147483647) % n;
    for (let i = 0; i < 4000; i++) {
      const id = random(4), x = random(260), y = 120 + random(260);
      [() => touch.down(id, x, y), () => touch.move(id, x, y), () => touch.move(id, x, y), () => touch.up(id), () => touch.cancel(id), () => { if (!random(9)) touch.releaseAll(); }][random(6)]();
      clashes.push(...(random(3) ? [touch.held()] : [touch.held(), touch.take()]).filter(clash));
    }
    expect(clashes).toEqual([]);
    for (let id = 0; id < 4; id++) touch.up(id);
    touch.take(); expect(touch.take()).toBe(0); expect(touch.touched).toBe(false);
  });
});

describe('movement pad', () => {
  it('has a dead middle and eight directions with diagonals between 32 and 62 degrees', () => {
    const touch = make(); touch.down(1, PAD.x + PAD.r * .1, PAD.y); expect(touch.take()).toBe(0); touch.up(1);
    const bitsAt = (angle: number) => { const t = make(); t.down(1, ...degrees(angle)); return t.take(); };
    expect([0, 25, VERTICAL_MIN_DEGREES - 1].map(bitsAt)).toEqual([A.right, A.right, A.right]);
    expect([VERTICAL_MIN_DEGREES + 1, 45, HORIZONTAL_MAX_DEGREES - 1].map(bitsAt)).toEqual([A.right | A.up, A.right | A.up, A.right | A.up]);
    expect([HORIZONTAL_MAX_DEGREES + 1, 90, 180, 225, 270, 315].map(bitsAt)).toEqual([A.up, A.up, A.left, A.left | A.down, A.down, A.right | A.down]);
  });

  it('holds a direction a few degrees past its border', () => {
    const touch = make(), edge = VERTICAL_MIN_DEGREES;
    touch.down(1, ...degrees(edge + 3)); expect(touch.take()).toBe(A.right | A.up);
    touch.move(1, ...degrees(edge - ANGLE_HYSTERESIS + 1)); expect(touch.take()).toBe(A.right | A.up);
    touch.move(1, ...degrees(edge - ANGLE_HYSTERESIS - 1)); expect(touch.take()).toBe(A.right);
    touch.move(1, ...degrees(edge - 1)); expect(touch.take()).toBe(A.right);
    const given = new Set<number>();
    for (let angle = 0; angle < 360; angle++) for (let held = 0; held < 16; held++) given.add(padDirection(Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180), 1, held));
    expect([...given].sort((a, b) => a - b)).toEqual([...DIRECTIONS].sort((a, b) => a - b));
  });

  it('follows a thumb that drifts away, so turning back is a short move, and starts from the middle again next time', () => {
    const touch = make();
    touch.down(1, ...toward(A.right)); touch.move(1, PAD.x + PAD.r * 4, PAD.y); expect(touch.take()).toBe(A.right);
    // Its own middle is now PAD_FOLLOW radii behind the thumb.
    touch.move(1, PAD.x + PAD.r * (4 - PAD_FOLLOW - .3), PAD.y); expect(touch.take()).toBe(A.left);
    expect(Math.abs(touch.knob.x)).toBeLessThanOrEqual(1);
    touch.up(1); expect(touch.knob).toEqual({ x: 0, y: 0 });
    touch.down(1, ...toward(A.left)); expect(touch.take()).toBe(A.left);
  });

  it('gives the pad to the newest finger and back to the older one when it lifts', () => {
    const touch = make();
    touch.down(1, ...toward(A.right)); touch.down(2, ...toward(A.left)); expect(touch.take()).toBe(A.left);
    touch.move(1, ...toward(A.right, .7)); expect(touch.take()).toBe(A.left);
    touch.up(2); expect(touch.take()).toBe(0);
    touch.move(1, ...toward(A.right)); expect(touch.take()).toBe(A.right);
  });

  it('dashes on a double-tap of one side, through the same detector as the stick', () => {
    for (const [bits, other] of [[A.left, A.right], [A.right, A.left]]) {
      const touch = make(), dash = new DoubleTapDash(), frames = (n: number) => Array.from({ length: n }, () => dash.apply(touch.take()));
      const tap = (id: number, where: number, held = 4) => { touch.down(id, ...toward(where, .6)); const seen = frames(held); touch.up(id); return seen; };
      expect(tap(1, bits)).toEqual([bits, bits, bits, bits]); expect(frames(4)).toEqual([0, 0, 0, 0]);
      expect(tap(2, bits)).toEqual(Array(4).fill(bits | A.dash)); frames(DOUBLE_TAP_FRAMES + 1);
      tap(3, bits); frames(3); expect(tap(4, other)).toEqual(Array(4).fill(other)); frames(DOUBLE_TAP_FRAMES + 1);
      // Both taps shorter than a frame.
      touch.down(5, ...toward(bits)); touch.up(5); expect(frames(2)).toEqual([bits, 0]);
      touch.down(6, ...toward(bits)); touch.up(6); expect(frames(2)).toEqual([bits | A.dash, 0]);
    }
  });
});

describe('letting go', () => {
  it('drops held and pending input, resumes the pad on its next move and keeps a held attack off until it is pressed again', () => {
    const touch = make();
    touch.down(1, ...toward(A.right)); touch.down(2, ...at('light')); touch.down(3, ...at('block'));
    touch.releaseAll();
    expect(touch.held()).toBe(0); expect(touch.take()).toBe(0); expect(touch.knob).toEqual({ x: 0, y: 0 });
    touch.move(1, ...toward(A.right, .75)); touch.move(2, ...at('medium')); touch.move(2, ...at('light')); touch.move(3, ...at('block'));
    expect(touch.take()).toBe(A.right);
    touch.up(2); touch.down(2, ...at('light')); expect(touch.take()).toBe(A.right | A.light);
    touch.up(1); touch.up(2); touch.up(3); expect(touch.take()).toBe(0);
  });

  it('gives no direction back to a finger that lifted meanwhile', () => {
    const touch = make();
    touch.down(1, ...toward(A.left)); touch.releaseAll(); touch.up(1); touch.move(1, ...toward(A.left));
    expect(touch.take()).toBe(0); expect(touch.touched).toBe(false);
  });

  it('forgets ids on lift and cancel, also ones it never saw land, and an id that lands again starts over', () => {
    const touch = make();
    touch.up(77); touch.cancel(78); touch.move(79, ...at('light')); expect(touch.take()).toBe(0);
    touch.down(1, ...at('light')); touch.cancel(1); touch.move(1, ...at('light')); touch.take(); expect(touch.take()).toBe(0);
    // The lift of finger 1 got lost; the browser reuses the id.
    touch.down(1, ...at('block')); touch.take(); touch.down(1, ...toward(A.up)); expect(touch.take()).toBe(A.up);
    touch.up(1); expect(touch.take()).toBe(0);
  });

  it('lets go of everything when the layout changes, and gives the pad back to the thumb that moves on it but no button to its finger', () => {
    // A boss form: other buttons, the same pad.
    const touch = make();
    touch.down(1, ...toward(A.right)); touch.down(2, ...at('light')); touch.down(3, ...at('block')); touch.setLayout({ ...LAYOUT, buttons: LAYOUT.buttons.slice(1) });
    expect(touch.held()).toBe(0); expect(touch.take()).toBe(0);
    touch.move(2, ...at('medium')); touch.move(3, ...at('block')); expect(touch.take()).toBe(0);
    touch.move(1, ...toward(A.right, .75)); expect(touch.take()).toBe(A.right);
    touch.up(2); touch.down(2, ...at('medium')); expect(touch.take()).toBe(A.right | A.medium);
    touch.up(1); touch.up(2); touch.up(3); expect(touch.take()).toBe(0); expect(touch.touched).toBe(false);
  });

  it('steers from the middle of a pad that went elsewhere, once the thumb is over it', () => {
    const touch = make(), away = { x: PAD.x + PAD.r * 1.2, y: PAD.y, r: PAD.r };
    // Dragged far to the right, so the old centre came along; the new pad has its own.
    touch.down(1, ...toward(A.right)); touch.move(1, PAD.x + PAD.r * 2.4, PAD.y); touch.setLayout({ ...LAYOUT, pad: away });
    touch.move(1, away.x - PAD.r * .6, away.y); expect(touch.take()).toBe(A.left);
    touch.setLayout({ ...LAYOUT, pad: { ...PAD, x: PAD.x + 9999 } }); touch.releaseAll();
    touch.move(1, ...toward(A.left)); expect(touch.take()).toBe(0);
    touch.setLayout(LAYOUT); touch.move(1, ...toward(A.up)); expect(touch.take()).toBe(A.up);
  });
});

describe('a finger that was there before the controls', () => {
  it('steers as soon as it moves over the pad, until it lifts', () => {
    const touch = make();
    expect(touch.adopt(1, PAD.x + PAD.r * PAD_REACH + 1, PAD.y)).toBe(false); expect(touch.touched).toBe(false);
    expect(touch.adopt(1, ...toward(A.right))).toBe(true); expect(touch.take()).toBe(A.right);
    touch.move(1, ...toward(A.down)); expect(touch.take()).toBe(A.down); touch.up(1); expect(touch.take()).toBe(0); expect(touch.touched).toBe(false);
  });

  it('never presses a button, never takes the pad from another thumb and never changes what a known finger does', () => {
    const touch = make();
    for (const action of BUTTONS) expect(touch.adopt(1, ...at(action)), action).toBe(false);
    touch.down(1, ...toward(A.left)); expect(touch.adopt(2, ...toward(A.right))).toBe(false); expect(touch.take()).toBe(A.left); touch.up(1);
    touch.down(3, ...at('light')); touch.releaseAll(); expect(touch.adopt(3, ...toward(A.right))).toBe(false); expect(touch.take()).toBe(0);
    expect(new TouchInput().adopt(1, ...toward(A.right))).toBe(false);
  });
});

/** Drives the real simulation the way main.ts does: one take() per step, then the double-tap detector. */
describe('touch in a real fight', () => {
  const fight = () => createState('rivet', 'versus', 'bront');
  class Player {
    readonly touch = make(); readonly dash = new DoubleTapDash(); readonly masks: number[] = [];
    constructor(readonly state: CombatState = fight(), readonly rival = 0) {}
    run(frames = 1) { for (let i = 0; i < frames; i++) { const mask = this.dash.apply(this.touch.take()); this.masks.push(mask); step(this.state, [mask, this.rival]); } return this; }
    get me() { return this.state.fighters[0]; }
  }

  it('gives the same state, frame by frame, as the same masks written by hand', () => {
    const p = new Player(), byHand = fight(), touch = p.touch, hashes: string[] = [];
    const script: [number, () => void][] = [
      [0, () => touch.down(1, ...toward(A.right))], [30, () => touch.down(2, ...at('light'))], [33, () => touch.move(2, ...at('medium'))], [38, () => touch.move(2, ...at('heavy'))],
      [44, () => touch.up(2)], [60, () => touch.move(1, ...toward(A.down))], [70, () => { touch.down(3, ...at('light')); touch.up(3); }], [110, () => touch.up(1)],
      [120, () => touch.down(4, ...toward(A.right))], [123, () => touch.up(4)], [127, () => touch.down(5, ...toward(A.right))], [160, () => touch.up(5)], [170, () => touch.down(6, ...at('bolt'))], [175, () => touch.up(6)],
    ];
    for (let frame = 0; frame < 240; frame++) { for (const [when, act] of script) if (when === frame) act(); p.run(); hashes.push(String(hashState(p.state))); }
    const R = A.right, D = A.down, hold = (mask: number, n: number) => Array<number>(n).fill(mask);
    const written = [...hold(R, 30), ...hold(R | A.light, 3), ...hold(R | A.medium, 5), ...hold(R | A.heavy, 6), ...hold(R, 16), ...hold(D, 10), D | A.light, ...hold(D, 39), ...hold(0, 10),
      ...hold(R, 3), ...hold(0, 4), ...hold(R | A.dash, 33), ...hold(0, 10), ...hold(A.bolt, 5), ...hold(0, 65)];
    expect(p.masks).toEqual(written);
    written.forEach((mask, i) => { step(byHand, [mask, 0]); expect(String(hashState(byHand))).toBe(hashes[i]); });
  });

  it('brings out the moves that need a direction: low jab, low medium, sweep, launcher and diagonal', () => {
    const chord = (bits: number, action: TouchAction, state = fight()) => { const p = new Player(state); if (bits) p.touch.down(1, ...toward(bits)); p.touch.down(2, ...at(action)); return p.run(2).me; };
    expect(chord(0, 'light').move?.id).toBe('light');
    expect(chord(A.down, 'light').move?.id).toBe('low');
    expect(chord(A.down, 'medium').move).toMatchObject({ id: 'medium', aim: 'down' });
    expect(chord(A.down, 'heavy').move?.id).toBe('sweep');
    expect(chord(0, 'heavy').move?.id).toBe('heavy');
    expect(chord(0, 'launcher').move?.id).toBe('launcher');
    expect(chord(A.up, 'light').move?.id).toBe('launcher');
    expect(chord(A.up | A.right, 'medium').move).toMatchObject({ id: 'medium', aim: 'upForward' });
    // An aimed ranged power follows the pad; one that travels level is fired from a jump instead.
    const aimed = () => createState('bront', 'versus', 'rivet');
    expect(chord(A.up, 'bolt', aimed()).move).toMatchObject({ id: 'bolt', aim: 'up' });
    expect(chord(A.down, 'bolt', aimed()).move).toMatchObject({ id: 'bolt', aim: 'down' });
    const level = new Player(); level.touch.down(1, ...toward(A.up)); level.touch.down(2, ...at('bolt')); level.run(6);
    expect(level.me.y).toBeLessThan(FLOOR); expect(level.me.move?.id).toBe('bolt');
  });

  it('allows the thumbs of an up chord to land a frame apart', () => {
    const p = new Player(); p.touch.down(1, ...toward(A.up | A.right)); p.run(); p.touch.down(2, ...at('medium')); p.run();
    expect(p.me.y).toBe(FLOOR); expect(p.me.move).toMatchObject({ id: 'medium', aim: 'upForward' });
  });

  it('throws in all four directions', () => {
    for (const [bits, direction] of [[0, 'forward'], [A.right, 'forward'], [A.left, 'back'], [A.up, 'up'], [A.down, 'down']] as const) {
      const p = new Player(); p.state.fighters[1].x = p.me.x + 60;
      if (bits) p.touch.down(1, ...toward(bits)); p.touch.down(2, ...at('grab')); p.run(12);
      expect(p.state.throwState?.direction, direction).toBe(direction);
    }
  });

  it('attacks in the air, dives, dashes both ways and runs', () => {
    for (const [action, move] of [['light', 'airLight'], ['medium', 'airMedium'], ['heavy', 'airHeavy']] as const) {
      const p = new Player(); p.touch.down(1, ...toward(A.up)); p.run(3); p.touch.up(1); p.run(5); p.touch.down(2, ...at(action)); p.run(2);
      expect(p.me.y).toBeLessThan(FLOOR); expect(p.me.move?.id).toBe(move);
    }
    const dive = new Player(); dive.touch.down(1, ...toward(A.up)); dive.run(8); dive.touch.move(1, ...toward(A.down)); dive.touch.down(2, ...at('heavy')); dive.run(2);
    expect(dive.me.move).toMatchObject({ id: 'airHeavy', aim: 'down' });
    for (const bits of [A.right, A.left]) {
      const button = new Player(), from = button.me.x; button.touch.down(1, ...toward(bits)); button.touch.down(2, ...at('dash')); button.run(2);
      expect(button.me.dash).toBeGreaterThan(0); expect(Math.sign(button.me.x - from)).toBe(bits === A.right ? 1 : -1);
      const tapped = new Player(); tapped.touch.down(1, ...toward(bits)); tapped.run(3); tapped.touch.up(1); tapped.run(3); tapped.touch.down(2, ...toward(bits)); tapped.run(2);
      expect(tapped.me.dash).toBeGreaterThan(0);
    }
    const distance = (dash: boolean) => { const p = new Player(); p.state.fighters[1].x = 1190; p.touch.down(1, ...toward(A.right)); if (dash) p.touch.down(2, ...at('dash')); p.run(20); const from = p.me.x; p.run(12); return p.me.x - from; };
    expect(distance(true)).toBeGreaterThan(distance(false) * 1.2);
  });

  it('blocks standing and crouching with the Block button', () => {
    const attack = (rival: number, bits: number, block: boolean) => {
      const p = new Player(fight(), 0); p.state.fighters[1].x = p.me.x + 60;
      if (bits) p.touch.down(1, ...toward(bits)); if (block) p.touch.down(2, ...at('block'));
      p.run(2); step(p.state, [p.touch.take(), rival]); let blocked = false;
      for (let i = 0; i < 20; i++) { step(p.state, [p.touch.take(), rival]); blocked ||= p.me.blockstun > 0; }
      return { blocked, hurt: p.me.stun > 0 || p.me.reaction !== null };
    };
    expect(attack(A.light, 0, true)).toEqual({ blocked: true, hurt: false });
    expect(attack(A.light, 0, false).blocked).toBe(false);
    expect(attack(A.down | A.light, 0, true).blocked).toBe(false);
    expect(attack(A.down | A.light, A.down, true)).toEqual({ blocked: true, hurt: false });
  });

  /** Run until `done`, for at most two seconds. */
  const until = (p: Player, done: () => boolean) => { for (let i = 0; i < 120 && !done(); i++) p.run(); expect(done()).toBe(true); };
  const near = (rival = 0) => { const p = new Player(fight(), rival); p.state.fighters[1].x = p.me.x + 60; return p; };

  it('earns a relay charge with one thumb sweep: Light, Medium, Finisher', () => {
    const p = near();
    p.touch.down(2, ...at('light')); until(p, () => p.me.combo === 1);
    p.touch.move(2, ...at('medium')); until(p, () => p.me.combo === 2);
    p.touch.move(2, ...at('heavy')); until(p, () => p.me.combo === 3);
    p.touch.up(2); until(p, () => p.me.combo === 0); expect(p.me.pips).toBe(1);
  });

  it('cancels a hit into a dash, by double-tap or by the button, and a launcher or medium into a jump', () => {
    const tapped = near(); tapped.touch.down(2, ...at('medium')); until(tapped, () => tapped.me.combo === 1); tapped.touch.up(2);
    tapped.touch.down(1, ...toward(A.right)); tapped.run(3); tapped.touch.up(1); tapped.run(2); tapped.touch.down(1, ...toward(A.right)); until(tapped, () => tapped.me.dashCanceled);
    const button = near(); button.touch.down(2, ...at('medium')); until(button, () => button.me.combo === 1); button.touch.up(2);
    button.touch.down(1, ...toward(A.right)); button.touch.down(3, ...at('dash')); until(button, () => button.me.dashCanceled);
    for (const action of ['launcher', 'medium'] as const) {
      const p = near(); p.touch.down(2, ...at(action)); until(p, () => p.me.combo === 1); p.touch.up(2);
      p.touch.down(1, ...toward(A.up)); until(p, () => p.me.y < FLOOR); expect(p.me.combo).toBe(1);
    }
  });

  it('blocks by holding away, and chooses how long to stay down', () => {
    const guard = near(); guard.touch.down(1, ...toward(A.left)); guard.run(1); let blocked = false;
    for (let i = 0; i < 20; i++) { step(guard.state, [guard.touch.take(), A.medium]); blocked ||= guard.me.blockstun > 0; }
    expect(blocked).toBe(true);
    const onTheFloor = (bits: number) => {
      const p = near(); step(p.state, [0, A.heavy]); if (bits) p.touch.down(1, ...toward(bits)); let frames = 0;
      for (let i = 0; i < 200; i++) { p.run(); if (p.me.reaction && p.me.reaction.phase !== 'flight') frames++; }
      return frames;
    };
    const plain = onTheFloor(0);
    expect(plain).toBeGreaterThan(0); expect(onTheFloor(A.down)).toBeLessThan(plain); expect(onTheFloor(A.up)).toBeGreaterThan(plain);
  });

  it('breaks a throw and fires a ready Team Special', () => {
    const p = new Player(fight(), A.grab); p.state.fighters[1].x = p.me.x + 60;
    for (let i = 0; i < 30 && !p.state.throwState; i++) p.run();
    expect(p.state.throwState?.victim).toBe(0);
    p.touch.down(1, ...at('grab')); p.run(); expect(p.state.throwState).toBeNull(); expect(p.state.notice).toBe('THROW BREAK');
    const special = new Player(); special.me.pips = 3; special.touch.down(1, ...at('special')); special.run(2); expect(special.me.move?.id).toBe('special');
  });
});
