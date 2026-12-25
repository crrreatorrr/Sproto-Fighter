import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { RoundPresentation } from '../src/animationEvents';
import type { CombatState } from '../src/core';
import type { TutorialView } from '../src/tutorial';

interface Words { text: string; size: number; left: number; right: number; y: number }
/** A canvas that writes down the words on it: how large, and from where to where. A letter is .6 of its size wide here. */
function recorder() {
  const words: Words[] = [], own: Record<string, unknown> = { font: '', textAlign: 'left' };
  const size = () => parseFloat(/([\d.]+)px/.exec(String(own.font))?.[1] ?? '0'), width = (text: string) => [...text].length * size() * .6;
  Object.assign(own, {
    measureText: (text: string) => ({ width: width(text) }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    fillText: (text: string, x: number, y: number, room = Infinity) => {
      const w = Math.min(width(text), room), left = own.textAlign === 'center' ? x - w / 2 : own.textAlign === 'right' ? x - w : x;
      words.push({ text, size: size(), left, right: left + w, y });
    },
  });
  const canvas = new Proxy(own, { get: (o, k: string) => k in o ? o[k] : () => {}, set: (o, k: string, v) => { o[k] = v; return true; } });
  return { canvas: canvas as unknown as CanvasRenderingContext2D, words };
}
let view: typeof import('../src/render'), core: typeof import('../src/core'), tutorial: typeof import('../src/tutorial');
beforeAll(async () => {
  vi.stubGlobal('Image', class { set src(_: string) { /* never loads */ } });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => recorder().canvas }) });
  [view, core, tutorial] = await Promise.all([import('../src/render'), import('../src/core'), import('../src/tutorial')]);
});
afterAll(() => { view.setSmallestText(0); vi.unstubAllGlobals(); });

const draw = (size: number, change: (s: CombatState) => void = () => {}, presentation?: RoundPresentation) => {
  view.setSmallestText(size);
  const state = core.createState('highsproto', 'cpu', 'vela'), { canvas, words } = recorder();
  change(state);
  view.render(canvas, state, presentation, 0);
  return words;
};
/** Two lines of words that share a place in the picture. */
const crossing = (words: Words[]) => words.flatMap((a, i) => words.slice(i + 1).filter(b => Math.abs(a.y - b.y) < Math.min(a.size, b.size) * .72 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1).map(b => `${a.text} / ${b.text}`));

describe('words in the fight picture of a phone held upright', () => {
  it('are large, inside the picture and clear of each other', () => {
    const busy = (s: CombatState) => {
      const [a, b] = s.fighters;
      a.pips = 3; a.combo = 4; a.comboDamage = 260; a.x = 80; b.combo = 2; b.comboDamage = 90;
      s.notice = 'CLEAN FINISH  /  +1 RELAY CHARGE'; s.noticeLife = 100;
    };
    for (const words of [draw(view.UPRIGHT_SMALLEST_TEXT), draw(view.UPRIGHT_SMALLEST_TEXT, busy), draw(view.UPRIGHT_SMALLEST_TEXT, s => { s.noticeLife = 0; }, { phase: 'intro', frame: 0 } as RoundPresentation)]) {
      expect(words.length).toBeGreaterThan(6);
      for (const w of words) { expect(w.size, w.text).toBeGreaterThanOrEqual(32); expect(w.left, w.text).toBeGreaterThanOrEqual(0); expect(w.right, w.text).toBeLessThanOrEqual(1280); }
      expect(crossing(words)).toEqual([]);
    }
  });

  it('leave every other screen as it was', () => {
    const place = (size: number) => draw(size).map(w => [w.text, w.y]);
    expect(place(view.PHONE_SMALLEST_TEXT)).toEqual(place(0));
    expect(draw(0).find(w => w.text.startsWith('HOLD AWAY'))).toMatchObject({ size: 13, y: 696 });
  });

  it('give the tutorial card room for each lesson, above the fighters', () => {
    for (const lesson of tutorial.TUTORIAL_LESSONS) {
      const { canvas, words } = recorder(), name = (action: string) => action, goals = lesson.goals.map(goal => ({ label: goal(name), done: false }));
      tutorial.drawTutorial(canvas, { index: 0, total: 6, title: lesson.title, hint: lesson.hint(name), goals, cleared: 0, complete: false } satisfies TutorialView, true);
      expect(words.map(w => w.text).join(' '), lesson.title).not.toContain('…');
      for (const w of words) { expect(w.size).toBeGreaterThanOrEqual(32); expect(w.right, w.text).toBeLessThanOrEqual(1260); expect(w.y).toBeLessThan(core.FLOOR - 150); }
      expect(crossing(words)).toEqual([]);
    }
  });
});
