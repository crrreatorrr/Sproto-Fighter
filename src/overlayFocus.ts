/** Keyboard and controller focus inside the pause / result overlay (`#overlay`). */
import type { MenuDirection } from './gamepad';

/**
 * Up and down scroll the move list while it has the focus. Returns false when it does not, or once the list's
 * last (or first) line shows, so the same direction then moves on to the next control. Where the list has no
 * scroll bar of its own (short windows) the overlay's panel scrolls instead.
 */
export function scrollMoveList(direction: MenuDirection, list: HTMLElement | null = document.getElementById('overlay-moves')): boolean {
    if (!list || list.hidden || document.activeElement !== list || (direction !== 'up' && direction !== 'down')) return false;
    const sign = direction === 'down' ? 1 : -1, panel = list.parentElement!;
    const scroll = (box: HTMLElement, by: number) => { const before = box.scrollTop; box.scrollTop += sign * Math.ceil(by); return box.scrollTop !== before; };
    if (scroll(list, Math.max(40, list.clientHeight * .4))) return true;
    const inner = list.getBoundingClientRect(), outer = panel.getBoundingClientRect();
    const beyond = direction === 'down' ? inner.bottom - outer.bottom : outer.top - inner.top;
    return beyond > 1 && scroll(panel, Math.min(beyond + 12, Math.max(40, panel.clientHeight * .4)));
}

/** Tab and Shift+Tab go round the overlay's own controls and never reach the page behind it. Returns true when it moved the focus. */
export function keepTabInOverlay(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>, overlay: HTMLElement | null = document.getElementById('overlay')): boolean {
    if (event.key !== 'Tab' || !overlay || overlay.hidden) return false;
    const stops = Array.from(overlay.querySelectorAll<HTMLElement>('button, [tabindex="0"]')).filter(stop => !(stop as HTMLButtonElement).disabled && stop.getClientRects().length > 0);
    if (!stops.length) return false;
    const at = stops.indexOf(document.activeElement as HTMLElement), step = event.shiftKey ? -1 : 1;
    event.preventDefault();
    stops[at < 0 ? (step > 0 ? 0 : stops.length - 1) : (at + step + stops.length) % stops.length].focus();
    return true;
}
