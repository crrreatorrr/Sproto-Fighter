import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {artPatience, mountStoryCutscene} from '../src/storyCutscene';

class Fake {
    attributes = new Map<string, string>(); hidden = false; textContent = ''; children: unknown[] = []; onclick: (() => void) | null = null; innerHTML = ''; parts = new Map<string, Fake>();
    setAttribute(k: string, v: string) { this.attributes.set(k, v); } getAttribute(k: string) { return this.attributes.get(k) ?? null; } removeAttribute(k: string) { this.attributes.delete(k); }
    replaceChildren(...c: unknown[]) { this.children = c; } querySelector(s: string) { let part = this.parts.get(s); if (!part) this.parts.set(s, part = new Fake()); return part; }
}
class Picture { complete = false; naturalWidth = 0; hidden = false; alt = ''; fetchPriority = ''; src = ''; onload: (() => void) | null = null; onerror: (() => void) | null = null;
    arrive() { this.complete = true; this.naturalWidth = 10; this.onload?.(); } }

describe('cutscene art that does not arrive (V9)', () => {
    const pictures: Picture[] = [];
    beforeEach(() => {
        pictures.length = 0;
        vi.useFakeTimers();
        vi.stubGlobal('document', Object.assign(new EventTarget(), {createElement: () => new Fake(), querySelector: () => null}));
        vi.stubGlobal('window', globalThis);
        vi.stubGlobal('matchMedia', () => ({matches: true}));
        vi.stubGlobal('Image', class extends Picture { constructor() { super(); pictures.push(this); } });
    });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
    function mount() {
        const parent = new Fake(), advance = new Fake(), finish = vi.fn();
        const stop = mountStoryCutscene(parent as never, advance as never, {folder: 'x', speaker: 'S', panels: [
            {art: 'a', description: 'First picture.', line: 'First line.'}, {art: 'b', description: 'Second picture.', line: 'Second line.'}]}, finish);
        const scene = parent.children[0] as Fake;
        return {advance, finish, stop, typed: scene.querySelector('.story-cutscene-typed'), status: scene.querySelector('.story-cutscene-status')};
    }

    it('shows the words after a short wait, keeps Next working, and still shows a late picture', () => {
        const {advance, finish, typed, status} = mount();
        vi.advanceTimersByTime(artPatience - 1);
        expect(typed.textContent).toBe('');
        vi.advanceTimersByTime(1);
        expect(typed.textContent).toBe('First line.');
        expect(status.textContent).toBe('First picture.');
        expect(advance.getAttribute('aria-disabled')).toBeNull();
        pictures[0].arrive();
        expect(pictures[0].hidden).toBe(false);
        expect(status.hidden).toBe(true);
        expect(typed.textContent).toBe('First line.');
        advance.onclick!();
        vi.advanceTimersByTime(artPatience);
        expect(typed.textContent).toBe('Second line.');
        advance.onclick!();
        expect(finish).toHaveBeenCalledOnce();
    });

    it('starts at once when the picture arrives in time, and a late one cannot touch the next panel', () => {
        const first = mount();
        pictures[0].arrive();
        expect(first.typed.textContent).toBe('First line.');
        first.stop();
        const {advance, typed, status} = mount();
        const late = pictures[2];
        vi.advanceTimersByTime(artPatience);
        advance.onclick!();
        late.arrive();
        expect(typed.textContent).toBe('');
        expect(status.textContent).toBe('Loading artwork…');
        expect(status.hidden).toBe(false);
    });
});
