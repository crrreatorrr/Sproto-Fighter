/**
 * First-gesture unlock. Browsers start an AudioContext only inside a user gesture, and iOS Safari counts
 * `touchend` (not `touchstart`) as one. The engine's `unlock()` is idempotent and returns at once when the
 * context is already running, so it is safe on every event below and on every frame a gamepad button is held.
 *
 * Gamepads: a button press is not an activation event, so main.ts calls `audio.unlock()` from its pad poll
 * when any button is down (Chrome accepts it once the page has had a gesture; otherwise it returns false and
 * the "press a key or click" hint stays useful).
 */

/** AUDIO_SPEC §9 lists pointerdown, keydown, touchend and click; pointerup and mousedown cover older touch and mouse paths. */
export const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'click', 'keydown'] as const;

type Listenable = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/** Call `unlock` on every gesture that can start audio. Capture phase and passive, so no handler can block it. Returns a remover. */
export function bindAudioUnlock(target: Listenable, unlock: () => unknown): () => void {
    const handler = () => { try { unlock(); } catch { /* audio never throws into input handling */ } };
    const options: AddEventListenerOptions = { capture: true, passive: true };
    for (const type of UNLOCK_EVENTS) target.addEventListener(type, handler, options);
    return () => { for (const type of UNLOCK_EVENTS) target.removeEventListener(type, handler, options); };
}
