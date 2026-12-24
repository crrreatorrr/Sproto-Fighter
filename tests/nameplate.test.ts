import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { LocalNameplate } from '../src/nameplate';

type Call = [name: string, args: unknown[], at: { x: number; y: number; mirrored: boolean }, style: string];
/** A canvas that writes down what is drawn, and where. */
function recorder() {
  const calls: Call[] = [], stack: { x: number; y: number; mirrored: boolean }[] = [];
  let at = { x: 0, y: 0, mirrored: false };
  const own: Record<string, unknown> = {
    fillStyle: '', font: '',
    save: () => { stack.push({ ...at }); }, restore: () => { at = stack.pop() ?? at; },
    translate: (x: number, y: number) => { at.x += at.mirrored ? -x : x; at.y += y; }, scale: (x: number) => { if (x < 0) at.mirrored = !at.mirrored; },
    measureText: (text: string) => ({ width: text.length * 10 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  };
  const canvas = new Proxy(own, { get: (o, k: string) => k in o ? o[k] : (...args: unknown[]) => { calls.push([k, args, { ...at }, String(o.fillStyle)]); }, set: (o, k: string, v) => { o[k] = v; return true; } });
  return { canvas: canvas as unknown as CanvasRenderingContext2D, calls };
}
let draw: (nameplate?: LocalNameplate, mode?: 'cpu' | 'versus') => Call[], drawNameplateItem: typeof import('../src/nameplate').drawNameplateItem;
beforeAll(async () => {
  vi.stubGlobal('Image', class { set src(_: string) { /* never loads */ } });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => recorder().canvas }) });
  const { createState } = await import('../src/core'), { render } = await import('../src/render');
  ({ drawNameplateItem } = await import('../src/nameplate'));
  draw = (nameplate, mode = 'cpu') => {
    const state = createState('highsproto', mode, 'vela');
    const { canvas, calls } = recorder();
    render(canvas, state, undefined, 0, undefined, undefined, undefined, undefined, undefined, nameplate);
    return calls;
  };
});
const texts = (calls: Call[]) => calls.filter(c => c[0] === 'fillText').map(c => c[1]);
const extra = (nameplate: LocalNameplate, mode?: 'cpu' | 'versus') => {
  const plain = draw(undefined, mode).map(c => JSON.stringify(c)), rest = [...plain];
  const added = draw(nameplate, mode).filter(c => { const i = rest.indexOf(JSON.stringify(c)); if (i < 0) return true; rest.splice(i, 1); return false; });
  return { added, missing: rest };
};

describe('what the account wears, at the local player’s name', () => {
  it('adds to the picture and takes nothing away, on the side the player is on', () => {
    for (const [seat, side] of [[0, 'left'], [1, 'right']] as const) {
      const { added, missing } = extra({ seat, item: 'pb_gavel', title: 'Duelist' }, 'versus');
      expect(missing, side).toEqual([]);
      expect(added.length).toBeGreaterThan(5);
      const title = texts(added);
      expect(title).toHaveLength(1);
      expect(title[0][0]).toContain('Duelist');
      const inside = seat ? (x: number) => x > 765 && x < 1225 : (x: number) => x > 55 && x < 515;
      expect(inside(title[0][1] as number), `title on the ${side}`).toBe(true);
      for (const c of added.filter(c => c[0] === 'fill')) { expect(inside(c[2].x), `gavel on the ${side}`).toBe(true); expect(c[2].mirrored).toBe(seat === 1 ? true : false); }
    }
  });

  it('draws nothing for nobody, and only what there is', () => {
    expect(extra({ seat: 0, item: null, title: null }).added).toEqual([]);
    expect(texts(extra({ seat: 0, item: 'pb_gavel', title: null }).added)).toEqual([]);
    expect(extra({ seat: 0, item: null, title: 'Duelist' }).added.filter(c => c[0] === 'fill')).toEqual([]);
  });

  it('has its own drawing for each item the hub lets a player wear here, and one for any later item', () => {
    const picture = (id: string) => { const { canvas, calls } = recorder(); drawNameplateItem(canvas, id, 100, 47, false); return JSON.stringify(calls); };
    const known = ['pb_gavel', 'hpos_speed_trail', 'duel_warlock_robe'].map(picture);
    expect(new Set([...known, picture('something_new')]).size).toBe(4);
    for (const id of ['constructor', 'toString', '__proto__']) expect(picture(id)).toBe(picture('something_new'));
  });

  it('stays clear of the round clock with the longest name, and above the health bar', async () => {
    const { ROSTER, PLAYABLE_FIGHTERS } = await import('../src/core');
    // The names' font is at most 16 px a letter at this size; the drawing is up to 74 px wide, from the end of the name.
    const longest = Math.max(...PLAYABLE_FIGHTERS.map(id => [...ROSTER[id].name].length));
    expect(55 + longest * 16 + 8 + 74).toBeLessThan(640 - 40);
    const { canvas, calls } = recorder();
    for (const id of ['pb_gavel', 'hpos_speed_trail', 'duel_warlock_robe', 'new']) drawNameplateItem(canvas, id, 0, 47, false);
    for (const [name, args, at] of calls.filter(c => c[0] === 'moveTo' || c[0] === 'lineTo')) { expect(args[0], name).toBeLessThanOrEqual(74); expect(at.y + (args[1] as number)).toBeLessThan(70); }
  });

  it('stands on the player’s own side: the left one alone, the seat the hub gave online', async () => {
    const { nameplateAt } = await import('../src/nameplate'), worn = { item: 'pb_gavel', title: 'Duelist' };
    expect([null, undefined, { seat: 0 }, { seat: 1 }].map(start => nameplateAt(worn, start)?.seat)).toEqual([0, 0, 0, 1]);
    expect(nameplateAt(null, { seat: 1 })).toBeNull();
  });

  it('never touches the fight: a match drawn with it runs as one drawn without', async () => {
    const { createState, step } = await import('../src/core'), { render } = await import('../src/render');
    const run = (nameplate: LocalNameplate | null) => {
      const state = createState('highsproto', 'versus', 'vela');
      for (let frame = 0; frame < 240; frame++) { step(state, [frame % 50 < 25 ? 2 : 16, frame % 70 < 35 ? 1 : 32]); render(recorder().canvas, state, undefined, frame, undefined, undefined, undefined, undefined, undefined, nameplate); }
      return JSON.stringify(state);
    };
    const plain = run(null);
    expect(run({ seat: 0, item: 'pb_gavel', title: 'Duelist' })).toBe(plain);
    expect(run({ seat: 1, item: 'constructor', title: null })).toBe(plain);
  });
});
