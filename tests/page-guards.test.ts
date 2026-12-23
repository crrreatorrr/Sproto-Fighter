import { describe, expect, it, vi } from 'vitest';
import type { DeviceHints } from '../src/deviceProfile';
import { installPageGuards, isPinch, isTyping, type GuardWindow } from '../src/pageGuards';

const phone: DeviceHints = { touchFirst: true, shortSide: 390, memory: null, cores: 6, saveData: false };
const desktop: DeviceHints = { ...phone, touchFirst: false, shortSide: 900 };
/** A node that matches the first word of each part of a selector list. */
const node = (...tags: string[]) => ({ closest: (selector: string) => selector.split(',').some(part => tags.includes(part.trim().split(/[:[]/)[0])) || null });

function page(hints: DeviceHints) {
  const listeners = new Map<string, { run: (e: unknown) => void; options?: { passive?: boolean } }[]>();
  const target = (name: string) => ({ addEventListener: (type: string, run: (e: unknown) => void, options?: { passive?: boolean }) => { const key = `${name}:${type}`; listeners.set(key, [...listeners.get(key) ?? [], { run, options }]); } });
  const fight = target('fight'), timers: (() => void)[] = [];
  const doc = { ...target('document'), activeElement: null as unknown, getElementById: (id: string) => id === 'fight-view' ? fight : null };
  const win = { ...target('window'), document: doc, scrollX: 0, scrollY: 0, scrollTo: vi.fn((x: number, y: number) => { win.scrollX = x; win.scrollY = y; }), setTimeout: (run: () => void) => timers.push(run) };
  installPageGuards(win as unknown as GuardWindow, hints);
  /** Whether the browser's default was stopped. */
  const send = (key: string, event: object = {}) => { let stopped = false; for (const { run } of listeners.get(key) ?? []) run({ preventDefault: () => { stopped = true; }, ...event }); return stopped; };
  return { win, doc, send, listeners, timers };
}

describe('page guards', () => {
  it('stop pinch zoom on a touch device, and leave a trackpad pinch on a desktop alone', () => {
    const touch = page(phone), mouse = page(desktop);
    for (const type of ['gesturestart', 'gesturechange']) {
      expect(touch.send(`document:${type}`)).toBe(true);
      expect(touch.listeners.get(`document:${type}`)![0].options?.passive).toBe(false);
      expect(mouse.listeners.has(`document:${type}`)).toBe(false);
    }
    for (const type of ['scroll', 'resize', 'orientationchange']) expect(mouse.listeners.has(`window:${type}`)).toBe(false);
  });

  it('hold two fingers on the fight, never one, so the pause menu still scrolls', () => {
    const { send, listeners } = page(phone);
    expect(send('fight:touchmove', { touches: { length: 2 } })).toBe(true);
    expect(send('fight:touchmove', { touches: { length: 1 } })).toBe(false);
    expect(listeners.get('fight:touchmove')![0].options?.passive).toBe(false);
    expect(isPinch({ touches: { length: 2 }, cancelable: false })).toBe(false);
    expect(isPinch({})).toBe(false);
  });

  it('drop the long-press menu on the fight but keep a mouse right click and text fields', () => {
    const touch = page(phone), mouse = page(desktop);
    expect(touch.send('fight:contextmenu', { target: node('canvas') })).toBe(true);
    expect(touch.send('fight:contextmenu', { target: node('textarea') })).toBe(false);
    expect(mouse.send('fight:contextmenu', { target: node('canvas'), pointerType: 'mouse' })).toBe(false);
    expect(mouse.send('fight:contextmenu', { target: node('canvas'), pointerType: 'touch' })).toBe(true);
  });

  it('put a page back that the browser left scrolled, but not while the keyboard is up', () => {
    const { win, doc, send, timers } = page(phone);
    send('window:scroll');
    expect(win.scrollTo).not.toHaveBeenCalled();
    doc.activeElement = node('textarea'); win.scrollY = 180;
    send('window:scroll');
    expect(win.scrollY).toBe(180);
    doc.activeElement = node('button');
    send('document:focusout');
    expect(win.scrollY).toBe(0);
    win.scrollY = 40;
    timers.at(-1)!();
    expect(win.scrollY).toBe(0);
    expect([isTyping(null), isTyping(node('button')), isTyping(node('textarea'))]).toEqual([false, false, true]);
  });

  it('does nothing without a fight view', () => {
    const win = { ...page(phone).win };
    expect(() => installPageGuards({ ...win, document: { addEventListener: () => undefined, getElementById: () => null } } as unknown as GuardWindow, phone)).not.toThrow();
  });
});
