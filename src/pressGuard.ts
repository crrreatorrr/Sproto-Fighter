/** How long a screen that has just changed ignores presses, so that a double tap never presses what comes next. */
export const HOLD_MS = 500;
const PRESS_KEYS = ['Enter', 'NumpadEnter', 'Space'];

/**
 * After hold(), clicks and the keys that press a button do nothing for half a second. It listens before everything else
 * on the page. A controller's A counts as a click (main.ts). Moving about, typing and the fight itself go on.
 */
export function createPressGuard(target: EventTarget, now: () => number = () => performance.now()) {
  let until = -Infinity, listening = false;
  const held = () => now() < until;
  const swallow = (event: Event) => {
    if (!held() || (event.type === 'keydown' && !PRESS_KEYS.includes((event as KeyboardEvent).code))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  return {
    held,
    hold(ms = HOLD_MS) {
      until = Math.max(until, now() + ms);
      if (listening) return;
      listening = true;
      for (const type of ['click', 'submit', 'keydown']) target.addEventListener(type, swallow, { capture: true });
    },
  };
}
