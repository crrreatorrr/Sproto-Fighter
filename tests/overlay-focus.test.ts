import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLAYABLE_FIGHTERS, type Action } from '../src/core';
import { fighterMoves } from '../src/moveList';
import { keepTabInOverlay, scrollMoveList } from '../src/overlayFocus';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
afterEach(() => vi.unstubAllGlobals());

/** A box that scrolls between 0 and `max`, as the browser clamps it. */
function box(max: number, clientHeight: number, rect: { top: number; bottom: number }) {
  let top = 0;
  return { hidden: false, clientHeight, get scrollTop() { return top; }, set scrollTop(v: number) { top = Math.max(0, Math.min(max, v)); }, getBoundingClientRect: () => rect } as unknown as HTMLElement & { parentElement: HTMLElement };
}

describe('pause overlay', () => {
  it('is a labelled modal dialog, and its move list can take the focus', () => {
    const at = html.indexOf('<div id="overlay"'), overlay = html.slice(at, html.indexOf('class="arena-footer"', at));
    expect(overlay).toMatch(/role="dialog" aria-modal="true" aria-labelledby="overlay-title" aria-describedby="overlay-copy"/);
    expect(overlay).toMatch(/id="overlay-moves"[^>]*tabindex="0"[^>]*role="region"[^>]*aria-label="Move list"/);
    expect(html).not.toContain('LOCAL PROTOTYPE');
  });

  it('scrolls the focused move list to its end, then lets the direction move on', () => {
    const list = box(150, 200, { top: 100, bottom: 300 });
    Object.assign(list, { parentElement: box(0, 400, { top: 0, bottom: 400 }) });
    vi.stubGlobal('document', { activeElement: null });
    expect(scrollMoveList('down', list)).toBe(false);
    vi.stubGlobal('document', { activeElement: list });
    expect(scrollMoveList('left', list)).toBe(false);
    let steps = 0; while (scrollMoveList('down', list)) steps++;
    expect(list.scrollTop).toBe(150); expect(steps).toBeLessThan(5);
    while (scrollMoveList('up', list)) steps++;
    expect(list.scrollTop).toBe(0);
  });

  it('keeps Tab and Shift+Tab among the overlay’s usable controls', () => {
    const doc: { activeElement: unknown } = { activeElement: null };
    const stop = (extra = {}) => { const s = { disabled: false, getClientRects: () => [1], focus: () => { doc.activeElement = s; }, ...extra }; return s; };
    const first = stop(), hidden = stop({ getClientRects: () => [] }), off = stop({ disabled: true }), last = stop();
    const overlay = { hidden: false, querySelectorAll: () => [first, hidden, off, last] } as unknown as HTMLElement;
    vi.stubGlobal('document', doc);
    const preventDefault = vi.fn(), tab = (shiftKey = false, key = 'Tab') => keepTabInOverlay({ key, shiftKey, preventDefault }, overlay);
    expect(tab()).toBe(true); expect(doc.activeElement).toBe(first);
    tab(); expect(doc.activeElement).toBe(last);
    tab(); expect(doc.activeElement).toBe(first);
    tab(true); expect(doc.activeElement).toBe(last);
    expect(preventDefault).toHaveBeenCalledTimes(4);
    expect(tab(false, 'Enter')).toBe(false);
    (overlay as { hidden: boolean }).hidden = true;
    expect(tab()).toBe(false);
  });
});

describe('move list (C11)', () => {
  it('lists both directional Mediums with the player’s own bindings, for every fighter', () => {
    const prompt = (action: Action) => `<${action}>`;
    for (const id of PLAYABLE_FIGHTERS) {
      const rows = fighterMoves(id, prompt), find = (input: string) => rows.find(row => row.input === input);
      expect(find('<down> + <medium>')?.detail, id).toMatch(/ · low · must be blocked crouching/);
      expect(find('<up> + forward + <medium>')?.detail, id).toContain('launches');
      expect(find('<medium>')?.detail, id).not.toContain('low');
    }
  });
});
