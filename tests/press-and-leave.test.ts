// The half second in which nothing is pressed after a screen has changed, and the browser's question before a live
// online fight is closed.
import { describe, expect, it } from 'vitest';
import { createLeaveWarning } from '../src/leaveWarning';
import { createPressGuard, HOLD_MS } from '../src/pressGuard';

describe('press guard', () => {
  function setup() {
    let now = 1000;
    const target = new EventTarget(), guard = createPressGuard(target, () => now), heard: string[] = [];
    for (const type of ['click', 'submit', 'keydown']) target.addEventListener(type, event => heard.push(type + ((event as KeyboardEvent).code ?? '')));
    const send = (type: string, code?: string) => { const event = Object.assign(new Event(type, { cancelable: true }), code ? { code } : {}); target.dispatchEvent(event); return event.defaultPrevented; };
    return { guard, heard, send, pass: (ms: number) => { now += ms; } };
  }
  it('can be ended early, but not when another screen has come since', () => {
    let now = 0;
    const guard = createPressGuard(new EventTarget(), () => now);
    const free = guard.hold();
    expect(guard.held()).toBe(true);
    free();
    expect(guard.held()).toBe(false);
    const first = guard.hold();
    now = 100;
    guard.hold();
    first();
    expect(guard.held()).toBe(true);
    now = 100 + HOLD_MS;
    expect(guard.held()).toBe(false);
  });
  it('swallows a press right after a change and lets the next one through', () => {
    const { guard, heard, send, pass } = setup();
    // Hooked in at the first hold, so that it hears before the page's own listeners in the capture phase.
    send('click');
    expect(heard).toEqual(['click']);
    guard.hold();
    expect(['click', 'submit'].map(type => send(type))).toEqual([true, true]);
    expect(['Enter', 'NumpadEnter', 'Space'].map(code => send('keydown', code))).toEqual([true, true, true]);
    pass(HOLD_MS);
    expect(send('click')).toBe(false);
    expect(guard.held()).toBe(false);
  });
  it('leaves moving about and typing alone', () => {
    const { guard, send } = setup();
    guard.hold();
    for (const code of ['ArrowDown', 'Tab', 'KeyA', 'Escape']) expect(send('keydown', code)).toBe(false);
  });
  it('is not cut short by a shorter hold', () => {
    const { guard, pass } = setup();
    guard.hold(1000); guard.hold(10); pass(500);
    expect(guard.held()).toBe(true);
  });
});

describe('leave warning', () => {
  it('is there only while a fight is live', () => {
    const page = new EventTarget();
    let live = false, listeners = 0;
    const target = { addEventListener: (...args: Parameters<EventTarget['addEventListener']>) => { listeners++; page.addEventListener(...args); }, removeEventListener: (...args: Parameters<EventTarget['removeEventListener']>) => { listeners--; page.removeEventListener(...args); } };
    const warning = createLeaveWarning(() => live, target as never);
    const close = () => { const event = new Event('beforeunload', { cancelable: true }); page.dispatchEvent(event); return event.defaultPrevented; };
    warning.update();
    expect([close(), listeners]).toEqual([false, 0]);
    live = true;
    warning.update(); warning.update();
    expect([close(), listeners]).toEqual([true, 1]);
    // The fight has ended, and nobody has said so yet.
    live = false;
    expect(close()).toBe(false);
    warning.update();
    expect(listeners).toBe(0);
    // The player said yes to the page's own question: not asked twice.
    live = true;
    warning.update(); warning.stop();
    expect([close(), listeners]).toEqual([false, 0]);
  });
});
