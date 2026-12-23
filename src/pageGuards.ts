import { deviceClass, readDeviceHints, type DeviceHints } from './deviceProfile';

/**
 * Keeps a phone's own gestures out of the game: no pinch zoom, no menu after a long press on the fight, and no page
 * left half scrolled when the keyboard closes or the phone turns. Double-tap zoom, pull to refresh and text
 * selection are handled by CSS (phone.css). A mouse or trackpad on a desktop keeps every browser gesture.
 */
interface GuardEvent { readonly target?: unknown; readonly touches?: { readonly length: number }; readonly pointerType?: string; readonly cancelable?: boolean; preventDefault(): void }
type Listener = (event: GuardEvent) => void;
interface GuardTarget { addEventListener(type: string, listener: Listener, options?: { passive?: boolean; capture?: boolean }): void }
interface GuardNode { closest?(selector: string): unknown }
export interface GuardDocument extends GuardTarget { getElementById(id: string): GuardTarget | null; readonly activeElement?: unknown }
export interface GuardWindow extends GuardTarget {
    readonly document: GuardDocument;
    readonly scrollX: number;
    readonly scrollY: number;
    scrollTo(x: number, y: number): void;
    setTimeout(run: () => void, ms: number): unknown;
}

const within = (node: unknown, selector: string): boolean => !!(node as GuardNode | null)?.closest?.(selector);
/** Places where the browser's own touch behavior is wanted: typing, and choosing from a list. */
const FIELDS = 'input, textarea, select, [contenteditable]';
/** Whether the on-screen keyboard may be up. The browser then scrolls the page to keep the field in view, and must be let. */
export const isTyping = (node: unknown): boolean => within(node, 'textarea, [contenteditable], input:not([type=range]):not([type=checkbox])');
/** A second finger on the fight is the other thumb, never a zoom. */
export const isPinch = (event: Pick<GuardEvent, 'touches' | 'cancelable'>): boolean => (event.touches?.length ?? 0) > 1 && event.cancelable !== false;

/** Call once at startup. Does nothing that a mouse, trackpad or keyboard could notice. */
export function installPageGuards(win: GuardWindow = window as unknown as GuardWindow, hints: DeviceHints = readDeviceHints()): void {
    const doc = win.document, fight = doc.getElementById('fight-view'), touchDevice = deviceClass(hints) !== 'desktop';
    // Safe on every device: only fingers send touch events, and only a long press sends a touch context menu.
    fight?.addEventListener('touchmove', event => { if (isPinch(event)) event.preventDefault(); }, { passive: false });
    fight?.addEventListener('contextmenu', event => {
        if ((touchDevice || event.pointerType === 'touch') && !within(event.target, FIELDS)) event.preventDefault();
    });
    if (!touchDevice) return;
    // Safari's own pinch events. On a Mac a trackpad sends them too, so they are only stopped on a touch device.
    for (const type of ['gesturestart', 'gesturechange']) doc.addEventListener(type, event => event.preventDefault(), { passive: false });
    const settle = () => { if ((win.scrollX || win.scrollY) && !isTyping(doc.activeElement)) win.scrollTo(0, 0); };
    win.addEventListener('scroll', settle, { passive: true });
    // Safari scrolls once more after the keyboard has gone or the phone has turned, so look again a little later.
    const settleSoon = () => { settle(); win.setTimeout(settle, 300); };
    for (const type of ['resize', 'orientationchange']) win.addEventListener(type, settleSoon);
    doc.addEventListener('focusout', settleSoon);
}
